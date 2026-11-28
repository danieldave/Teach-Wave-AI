// api/_lib/openai.js — minimal, dependency-free OpenAI Chat Completions client.
// The key is read server-side only and is never logged or returned.
"use strict";
const { safeMsg, log } = require("./guard");

const DEFAULT_MODEL = "gpt-6-luna"; // cheap, current (late 2026), supports Structured Outputs + streaming
const FALLBACK_MODEL = "gpt-4o-mini"; // long-lived budget model, used only if the default is rejected

const isReasoningModel = (m) => /^(gpt-5|gpt-6|o\d)/i.test(m);

class UpstreamError extends Error {
  constructor(status, detail) {
    super("upstream " + status);
    this.status = status;
    this.detail = detail;
  }
}

function buildBody(model, { messages, maxTokens, schema, schemaName, stream }) {
  const body = { model, messages, max_completion_tokens: maxTokens };
  if (isReasoningModel(model)) body.reasoning_effort = "low";
  else body.temperature = 0.6;
  if (schema) {
    body.response_format = { type: "json_schema", json_schema: { name: schemaName || "document", strict: true, schema } };
  }
  if (stream) body.stream = true;
  return body;
}

async function post(model, args, env, fetchImpl, signal) {
  const r = await fetchImpl("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: "Bearer " + env.OPENAI_API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify(buildBody(model, args)),
    signal,
  });
  if (!r.ok) {
    let detail = "";
    try {
      const j = await r.json();
      detail = (j && j.error && (j.error.code || j.error.type || j.error.message)) || "";
    } catch {}
    throw new UpstreamError(r.status, safeMsg(detail));
  }
  return r;
}

async function once(model, args, env, fetchImpl, timeoutMs) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await post(model, args, env, fetchImpl, ctrl.signal);
    const data = await r.json();
    const choice = data && data.choices && data.choices[0];
    const msg = choice && choice.message;
    if (msg && msg.refusal) throw new UpstreamError(422, "refusal");
    if (choice && choice.finish_reason === "length" && args.schema) throw new UpstreamError(502, "truncated");
    const content = (msg && msg.content) || "";
    if (!content) throw new UpstreamError(502, "empty");
    return { content, model: data.model || model, usage: data.usage || null };
  } finally {
    clearTimeout(t);
  }
}

async function onceStream(model, args, env, fetchImpl, timeoutMs, onDelta) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await post(model, { ...args, stream: true }, env, fetchImpl, ctrl.signal);
    if (!r.body || typeof r.body.getReader !== "function") throw new UpstreamError(502, "no stream");
    const reader = r.body.getReader();
    const dec = new TextDecoder();
    let buf = "";
    let total = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let nl;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (payload === "[DONE]") continue;
        try {
          const j = JSON.parse(payload);
          const d = j.choices && j.choices[0] && j.choices[0].delta && j.choices[0].delta.content;
          if (d) {
            total += d;
            await onDelta(d);
          }
        } catch {}
      }
    }
    if (!total) throw new UpstreamError(502, "empty");
    return { content: total, model };
  } finally {
    clearTimeout(t);
  }
}

function isModelProblem(e) {
  return e instanceof UpstreamError && (e.status === 404 || (e.status === 400 && /model|unsupported|param/i.test(e.detail || "")));
}

function models(env) {
  return {
    model: (env.OPENAI_MODEL || DEFAULT_MODEL).trim(),
    fallback: (env.OPENAI_FALLBACK_MODEL || FALLBACK_MODEL).trim(),
    timeoutMs: Number(env.AI_TIMEOUT_MS) || 55000,
  };
}

/** Call OpenAI. Retries once on the fallback model if the configured model is rejected. */
async function chat(args, env = process.env, fetchImpl = globalThis.fetch) {
  if (!env.OPENAI_API_KEY) throw new UpstreamError(500, "missing OPENAI_API_KEY");
  const { model, fallback, timeoutMs } = models(env);
  try {
    return await once(model, args, env, fetchImpl, timeoutMs);
  } catch (e) {
    if (isModelProblem(e) && fallback && fallback !== model) {
      log("warn", "openai", `model "${model}" rejected (${e.status} ${e.detail}); retrying with fallback`);
      return await once(fallback, args, env, fetchImpl, timeoutMs);
    }
    throw e;
  }
}

/** Streaming variant: onDelta(text) is called for each chunk. The fallback only applies before any text was sent. */
async function chatStream(args, onDelta, env = process.env, fetchImpl = globalThis.fetch) {
  if (!env.OPENAI_API_KEY) throw new UpstreamError(500, "missing OPENAI_API_KEY");
  const { model, fallback, timeoutMs } = models(env);
  try {
    return await onceStream(model, args, env, fetchImpl, timeoutMs, onDelta);
  } catch (e) {
    if (isModelProblem(e) && fallback && fallback !== model) {
      log("warn", "openai", `model "${model}" rejected (${e.status} ${e.detail}); retrying with fallback`);
      return await onceStream(fallback, args, env, fetchImpl, timeoutMs, onDelta);
    }
    throw e;
  }
}

module.exports = { chat, chatStream, buildBody, UpstreamError, DEFAULT_MODEL, FALLBACK_MODEL };
