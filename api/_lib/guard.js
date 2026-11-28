// api/_lib/guard.js — shared protection for every TeachWave API route.
// Files under api/_lib are NOT deployed as Vercel functions (underscore prefix).
//
// What it enforces, in order:
//   1. Origin allow-list (ALLOWED_ORIGINS). No wildcard CORS, ever.
//   2. POST only (OPTIONS preflight answered for allowed origins).
//   3. Kill switch (AI_DISABLED=1).
//   4. application/json only.
//   5. Body size cap (MAX_BODY_CHARS).
//   6. Per-IP rate limits (per minute + per day) — Upstash Redis when configured,
//      otherwise best-effort in-memory (per serverless instance).
//   7. Global daily cap on paid AI calls (AI_DAILY_CAP).
"use strict";

const DEFAULT_ORIGINS = ["https://danieldave.github.io", "https://teach-wave-ai.vercel.app"];

function int(v, d, min = 0, max = Number.MAX_SAFE_INTEGER) {
  const n = Number.parseInt(v, 10);
  if (!Number.isFinite(n)) return d;
  return Math.min(max, Math.max(min, n));
}

function config(env = process.env) {
  const listed = String(env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((s) => s.trim().replace(/\/+$/, ""))
    .filter((s) => s && s !== "*");
  return {
    origins: listed.length ? listed : DEFAULT_ORIGINS,
    perMinute: int(env.RATE_LIMIT_PER_MIN, 8, 1, 120),
    perDayIp: int(env.RATE_LIMIT_PER_DAY, 60, 1, 5000),
    dailyCap: int(env.AI_DAILY_CAP, 300, 0, 1000000),
    maxBodyChars: int(env.MAX_BODY_CHARS, 12000, 500, 50000),
    maxTokens: int(env.AI_MAX_TOKENS, 6000, 256, 8000),
    disabled: /^(1|true|yes|on)$/i.test(String(env.AI_DISABLED || "")),
    upstashUrl: (env.UPSTASH_REDIS_REST_URL || "").replace(/\/+$/, ""),
    upstashToken: env.UPSTASH_REDIS_REST_TOKEN || "",
  };
}

// ---------- counters ----------
const mem = new Map();
function memIncr(key, ttlSec, now) {
  const e = mem.get(key);
  if (!e || e.exp <= now) {
    mem.set(key, { n: 1, exp: now + ttlSec * 1000 });
    if (mem.size > 5000) for (const [k, v] of mem) if (v.exp <= now) mem.delete(k);
    return 1;
  }
  e.n += 1;
  return e.n;
}

async function incr(cfg, key, ttlSec, deps) {
  const now = deps.now();
  if (cfg.upstashUrl && cfg.upstashToken) {
    try {
      // Keys already contain their window id, so EXPIRE on every hit is safe.
      const r = await deps.fetch(cfg.upstashUrl + "/pipeline", {
        method: "POST",
        headers: { Authorization: "Bearer " + cfg.upstashToken, "Content-Type": "application/json" },
        body: JSON.stringify([["INCR", key], ["EXPIRE", key, String(ttlSec)]]),
      });
      if (!r.ok) throw new Error("upstash status " + r.status);
      const data = await r.json();
      const n = Number(data && data[0] && data[0].result);
      if (Number.isFinite(n)) return n;
      throw new Error("upstash bad response");
    } catch (e) {
      log("warn", "rate-store", "Upstash unavailable, using in-memory limits: " + safeMsg(e));
    }
  }
  return memIncr(key, ttlSec, now);
}

// ---------- helpers ----------
function clientIp(req) {
  const h = req.headers || {};
  const first = (v) => String(v || "").split(",")[0].trim();
  return (
    first(h["x-vercel-forwarded-for"]) ||
    first(h["x-real-ip"]) ||
    first(h["x-forwarded-for"]) ||
    (req.socket && req.socket.remoteAddress) ||
    "unknown"
  ).slice(0, 64);
}

function safeMsg(e) {
  // Never let a key-like string reach logs or clients.
  return String((e && e.message) || e || "")
    .replace(/sk-[A-Za-z0-9_\-]{8,}/g, "sk-***")
    .replace(/Bearer\s+[A-Za-z0-9._\-]+/gi, "Bearer ***")
    .slice(0, 300);
}

function log(level, scope, msg) {
  const line = `[teachwave:${scope}] ${msg}`;
  if (level === "error") console.error(line);
  else console.warn(line);
}

function send(res, status, obj, extra = {}) {
  for (const [k, v] of Object.entries(extra)) res.setHeader(k, v);
  res.statusCode = status;
  if (typeof res.status === "function") res.status(status);
  if (obj === null) return res.end();
  if (typeof res.json === "function") return res.json(obj);
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  return res.end(JSON.stringify(obj));
}

function readBody(req) {
  const b = req.body;
  if (b == null || b === "") return { raw: "", obj: null };
  if (typeof b === "string" || Buffer.isBuffer(b)) {
    const raw = String(b);
    try {
      return { raw, obj: JSON.parse(raw) };
    } catch {
      return { raw, obj: undefined };
    }
  }
  return { raw: JSON.stringify(b), obj: b };
}

const today = (now) => new Date(now).toISOString().slice(0, 10);

/**
 * Run every check. Returns { ok:true, body, cfg, ip } or { ok:false } after
 * having already written the response.
 * opts.countsTowardCap — true for routes that spend OpenAI credit.
 */
async function guard(req, res, opts = {}, deps = {}) {
  const d = { env: process.env, fetch: globalThis.fetch, now: Date.now, ...deps };
  const cfg = config(d.env);
  const origin = String((req.headers && req.headers.origin) || "").replace(/\/+$/, "");

  res.setHeader("Vary", "Origin");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");

  // 1. Origin allow-list. Browsers always send Origin on POST, so a missing
  //    Origin is treated as "not allowed" too (blocks lazy hot-linking/scripts).
  if (!origin || !cfg.origins.includes(origin)) {
    return { ok: false, sent: send(res, 403, { error: "This origin is not allowed to use TeachWave AI.", code: "origin" }) };
  }
  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Max-Age", "600");
  res.setHeader("Access-Control-Expose-Headers", "X-TeachWave-Remaining-Today, Retry-After");

  if (req.method === "OPTIONS") return { ok: false, sent: send(res, 204, null) };

  // 2. Method
  if (req.method !== "POST") {
    return { ok: false, sent: send(res, 405, { error: "Method not allowed.", code: "method" }, { Allow: "POST, OPTIONS" }) };
  }

  // 3. Kill switch
  if (cfg.disabled) {
    return { ok: false, sent: send(res, 503, { error: "AI generation is paused right now. Please try again later.", code: "disabled" }) };
  }

  // 4. Content type
  const ct = String((req.headers && req.headers["content-type"]) || "").toLowerCase();
  if (!ct.startsWith("application/json")) {
    return { ok: false, sent: send(res, 415, { error: "Send JSON (Content-Type: application/json).", code: "content_type" }) };
  }

  // 5. Size
  const declared = int(req.headers && req.headers["content-length"], 0);
  const { raw, obj } = readBody(req);
  if (declared > cfg.maxBodyChars * 4 || raw.length > cfg.maxBodyChars) {
    return { ok: false, sent: send(res, 413, { error: "Request is too large. Shorten your notes and try again.", code: "too_large" }) };
  }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
    return { ok: false, sent: send(res, 400, { error: "Invalid request body.", code: "bad_body" }) };
  }

  // 6. Per-IP limits
  const ip = clientIp(req);
  const now = d.now();
  const minuteKey = `tw:rl:m:${ip}:${Math.floor(now / 60000)}`;
  const dayKey = `tw:rl:d:${ip}:${today(now)}`;
  const nMin = await incr(cfg, minuteKey, 120, d);
  if (nMin > cfg.perMinute) {
    return { ok: false, sent: send(res, 429, { error: "Too many requests. Please wait a minute and try again.", code: "rate_minute" }, { "Retry-After": "60" }) };
  }
  const nDay = await incr(cfg, dayKey, 172800, d);
  if (nDay > cfg.perDayIp) {
    return { ok: false, sent: send(res, 429, { error: "You've reached today's limit on this device. It resets tomorrow.", code: "rate_day" }, { "Retry-After": "3600" }) };
  }

  // 7. Global daily cap (only for routes that spend credit)
  if (opts.countsTowardCap) {
    const nAll = await incr(cfg, `tw:cap:${today(now)}`, 172800, d);
    if (nAll > cfg.dailyCap) {
      return { ok: false, sent: send(res, 429, { error: "TeachWave has reached its free daily limit. It resets at midnight (UTC).", code: "daily_cap" }, { "Retry-After": "3600" }) };
    }
    res.setHeader("X-TeachWave-Remaining-Today", String(Math.max(0, cfg.dailyCap - nAll)));
  }

  return { ok: true, body: obj, cfg, ip, deps: d };
}

function _resetMemory() {
  mem.clear();
}

module.exports = { guard, config, send, safeMsg, log, clientIp, DEFAULT_ORIGINS, _resetMemory };
