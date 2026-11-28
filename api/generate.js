// api/generate.js — the single, guarded AI endpoint (Vercel Node function, CommonJS).
//
// Request:  POST application/json  { tool, input, stream? }
//   tool ∈ lesson_note | scheme | exam | differentiate | parent | tutor
// Response: { tool, doc, meta: { model, remaining } }            (document tools)
//           text/plain stream of the tutor's reply                (tutor + stream:true)
//           { tool:"tutor", reply, meta }                         (tutor without streaming)
//           { error, code }                                       (any failure; generic wording)
"use strict";
const { guard, send, safeMsg, log } = require("./_lib/guard");
const { chat, chatStream } = require("./_lib/openai");
const { SCHEMAS, INPUTS, PROMPTS, TOOLS, InputError } = require("./_lib/tools");

const GENERIC = { error: "The AI service is unavailable right now. Please try again shortly.", code: "upstream" };

async function handler(req, res, deps = {}) {
  const g = await guard(req, res, { countsTowardCap: true }, deps);
  if (!g.ok) return;
  const { env, fetch } = g.deps;

  const tool = g.body.tool;
  if (!TOOLS.includes(tool)) return send(res, 400, { error: "Unknown tool.", code: "bad_tool" });

  let fields;
  try {
    fields = INPUTS[tool](g.body.input && typeof g.body.input === "object" ? g.body.input : {});
  } catch (e) {
    if (e instanceof InputError) return send(res, 400, { error: e.message, code: "bad_input" });
    throw e;
  }

  const p = PROMPTS[tool](fields);
  const maxTokens = Math.min(p.maxTokens, g.cfg.maxTokens);
  const remaining = res.getHeader ? res.getHeader("X-TeachWave-Remaining-Today") : undefined;

  // ----- tutor: conversational, optionally streamed -----
  if (tool === "tutor") {
    const messages = [{ role: "system", content: p.system }, ...p.messages];
    if (g.body.stream === true) {
      let started = false;
      try {
        await chatStream({ messages, maxTokens }, async (delta) => {
          if (!started) {
            started = true;
            res.statusCode = 200;
            res.setHeader("Content-Type", "text/plain; charset=utf-8");
            res.setHeader("X-Accel-Buffering", "no");
          }
          res.write(delta);
        }, env, fetch);
        return res.end();
      } catch (e) {
        log("error", "tutor", `ip=${g.ip} status=${e.status || "?"} detail=${safeMsg(e.detail || e)}`);
        if (!started) return send(res, 502, GENERIC);
        res.write("\n\n(Connection interrupted. Please ask again.)");
        return res.end();
      }
    }
    try {
      const r = await chat({ messages, maxTokens }, env, fetch);
      return send(res, 200, { tool, reply: r.content, meta: { model: r.model, remaining: remaining != null ? Number(remaining) : null } });
    } catch (e) {
      log("error", "tutor", `ip=${g.ip} status=${e.status || "?"} detail=${safeMsg(e.detail || e)}`);
      return send(res, 502, GENERIC);
    }
  }

  // ----- document tools: Structured Outputs -----
  try {
    const r = await chat(
      { messages: [{ role: "system", content: p.system }, { role: "user", content: p.user }], maxTokens, schema: SCHEMAS[tool], schemaName: tool },
      env,
      fetch
    );
    let doc;
    try {
      doc = JSON.parse(r.content);
    } catch {
      throw Object.assign(new Error("bad json"), { status: 502, detail: "invalid json from model" });
    }
    const missing = SCHEMAS[tool].required.filter((k) => !(k in doc));
    if (missing.length) throw Object.assign(new Error("schema"), { status: 502, detail: "missing " + missing.join(",") });
    return send(res, 200, { tool, doc, meta: { model: r.model, remaining: remaining != null ? Number(remaining) : null } });
  } catch (e) {
    log("error", "generate", `tool=${tool} ip=${g.ip} status=${e.status || "?"} detail=${safeMsg(e.detail || e)}`);
    if (e.status === 422) return send(res, 422, { error: "TeachWave can't help with that request. Try an age-appropriate school topic.", code: "refused" });
    return send(res, 502, GENERIC);
  }
}

module.exports = handler;
module.exports.handler = handler;
