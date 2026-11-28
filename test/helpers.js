"use strict";
const fs = require("node:fs");
const path = require("node:path");

const sample = (tool) => JSON.parse(fs.readFileSync(path.join(__dirname, "..", "assets", "samples", tool + ".json"), "utf8"));

function mockRes() {
  return {
    statusCode: 200, headers: {}, body: undefined, chunks: [], ended: false,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    getHeader(k) { return this.headers[k.toLowerCase()]; },
    status(c) { this.statusCode = c; return this; },
    json(o) { this.body = o; this.ended = true; return this; },
    write(s) { this.chunks.push(String(s)); return true; },
    end(s) { if (s) this.body = JSON.parse(s); this.ended = true; return this; },
  };
}

const LESSON_INPUT = { tool: "lesson_note", input: { subject: "Intermediate Science", class_level: "JSS 1", topic: "Separation of mixtures" } };

function mockReq({ method = "POST", origin = "https://danieldave.github.io", ct = "application/json", body = LESSON_INPUT, ip = "1.2.3.4", headers = {} } = {}) {
  const h = { ...headers, "x-real-ip": ip };
  if (origin) h.origin = origin;
  if (ct) h["content-type"] = ct;
  return { method, headers: h, body };
}

/** fetch mock that answers like OpenAI Chat Completions with the given content */
function openAiOk(content = JSON.stringify(sample("lesson_note"))) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init });
    return { ok: true, status: 200, json: async () => ({ model: "m", choices: [{ message: { content }, finish_reason: "stop" }] }) };
  };
  fn.calls = calls;
  return fn;
}

/** fetch mock that streams SSE like OpenAI with stream:true */
function openAiStream(parts) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init });
    const sse = parts.map((p) => `data: ${JSON.stringify({ choices: [{ delta: { content: p } }] })}\n\n`).join("") + "data: [DONE]\n\n";
    return new Response(sse, { status: 200, headers: { "content-type": "text/event-stream" } });
  };
  fn.calls = calls;
  return fn;
}

module.exports = { mockRes, mockReq, openAiOk, openAiStream, sample, LESSON_INPUT };
