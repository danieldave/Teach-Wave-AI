// api/_lib/openai.js — minimal, dependency-free OpenAI Chat Completions call.
// The key is read server-side only and never logged or returned.
"use strict";
const { safeMsg, log } = require("./guard");

const DEFAULT_MODEL = "gpt-6-luna"; // cheap, current (late 2026), supports structured outputs
const FALLBACK_MODEL = "gpt-4o-mini"; // long-lived budget model, used only if the default is rejected

const isReasoningModel = (m) => /^(gpt-5|gpt-6|o\d)/i.test(m);

class UpstreamError extends Error {
  constructor(status, detail) {
    super("upstream " + status);
    this.status = status;
    this.detail = detail;
  }
}

function buildBody(model, { messages, maxTokens, schema, schemaName }) {
  const body = { model, messages, max_completion_tokens: maxTokens };
  if (isReasoningModel(model)) body.reasoning_effort = "low";
  else body.temperature = 0.6;
  if (schema) {
    body.response_format = {
      type: "json_schema",
      json_schema: { name: schemaName || "document", strict: true, schema },
    };
  }
  return body;
}

async function once(model, args, env, fetchImpl, timeoutMs) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetchImpl("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: "Bearer " + env.OPENAI_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify(buildBody(model, args)),
      signal: ctrl.signal,
    });
    if (!r.ok) {
      let detail = "";
      try {
        const j = await r.json();
        detail = (j && j.error && (j.error.code || j.error.type || j.error.message)) || "";
      } catch {}
      throw new UpstreamError(r.status, safeMsg(detail));
    }
    const data = await r.json();
    const choice = data && data.choices && data.choices[0];
    const msg = choice && choice.message;
    if (msg && msg.refusal) throw new UpstreamError(422, "refusal");
    const content = (msg && msg.content) || "";
    if (!content) throw new UpstreamError(502, "empty");
    return { content, model: data.model || model, usage: data.usage || null };
  } finally {
    clearTimeout(t);
  }
}

/** Call OpenAI. Retries once on a different model if the configured model is rejected. */
async function chat(args, env = process.env, fetchImpl = globalThis.fetch) {
  if (!env.OPENAI_API_KEY) throw new UpstreamError(500, "missing OPENAI_API_KEY");
  const model = (env.OPENAI_MODEL || DEFAULT_MODEL).trim();
  const fallback = (env.OPENAI_FALLBACK_MODEL || FALLBACK_MODEL).trim();
  const timeoutMs = Number(env.AI_TIMEOUT_MS) || 55000;
  try {
    return await once(model, args, env, fetchImpl, timeoutMs);
  } catch (e) {
    const modelProblem = e instanceof UpstreamError && (e.status === 404 || (e.status === 400 && /model|unsupported|param/i.test(e.detail || "")));
    if (modelProblem && fallback && fallback !== model) {
      log("warn", "openai", `model "${model}" rejected (${e.status} ${e.detail}); retrying with fallback`);
      return await once(fallback, args, env, fetchImpl, timeoutMs);
    }
    throw e;
  }
}

module.exports = { chat, buildBody, UpstreamError, DEFAULT_MODEL, FALLBACK_MODEL };
