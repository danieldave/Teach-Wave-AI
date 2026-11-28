// api/generate.js — guarded proxy to OpenAI (Vercel Node function, CommonJS).
// Request:  POST application/json { prompt: string, language?: string }
// Response: { output: string }  |  { error: string, code: string }
"use strict";
const { guard, send, safeMsg, log } = require("./_lib/guard");
const { chat } = require("./_lib/openai");

const MAX_PROMPT_CHARS = 10000;
const LANG_RE = /^[\p{L} ()'-]{2,40}$/u;

const SYSTEM = (language) =>
  [
    "You are TeachWave, an expert, kind educator helping teachers, students and parents.",
    `Respond only in ${language}. Use clear headings and bullet lists.`,
    "Content must be age-appropriate for school learners: no sexual, violent, hateful or self-harm content,",
    "no medical, legal or financial instructions beyond general education, and no personal data about real students.",
    "If a request is unsafe or not educational, politely decline and suggest an educational alternative.",
  ].join(" ");

async function handler(req, res, deps = {}) {
  const g = await guard(req, res, { countsTowardCap: true }, deps);
  if (!g.ok) return;

  const prompt = typeof g.body.prompt === "string" ? g.body.prompt.trim() : "";
  const language = typeof g.body.language === "string" && LANG_RE.test(g.body.language) ? g.body.language : "English";
  if (!prompt) return send(res, 400, { error: "Please describe what you need.", code: "missing_prompt" });
  if (prompt.length > MAX_PROMPT_CHARS) return send(res, 413, { error: "Request is too large. Shorten your notes and try again.", code: "too_large" });

  try {
    const r = await chat(
      { messages: [{ role: "system", content: SYSTEM(language) }, { role: "user", content: prompt }], maxTokens: g.cfg.maxTokens },
      g.deps.env,
      g.deps.fetch
    );
    return send(res, 200, { output: r.content });
  } catch (e) {
    log("error", "generate", `ip=${g.ip} status=${e.status || "?"} detail=${safeMsg(e.detail || e)}`);
    return send(res, 502, { error: "The AI service is unavailable right now. Please try again shortly.", code: "upstream" });
  }
}

module.exports = handler;
module.exports.handler = handler;
