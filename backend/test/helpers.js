"use strict";
function mockRes() {
  const res = {
    statusCode: 200, headers: {}, body: undefined, ended: false,
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    getHeader(k) { return this.headers[k.toLowerCase()]; },
    status(c) { this.statusCode = c; return this; },
    json(o) { this.body = o; this.ended = true; return this; },
    end(s) { if (s) this.body = JSON.parse(s); this.ended = true; return this; },
  };
  return res;
}
function mockReq({ method = "POST", origin = "https://danieldave.github.io", ct = "application/json", body = { prompt: "Photosynthesis for JSS1" }, ip = "1.2.3.4", headers = {} } = {}) {
  const h = { ...headers, "x-real-ip": ip };
  if (origin) h.origin = origin;
  if (ct) h["content-type"] = ct;
  return { method, headers: h, body };
}
function openAiOk(content = "Lesson output") {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init });
    return { ok: true, status: 200, json: async () => ({ model: "m", choices: [{ message: { content } }] }) };
  };
  fn.calls = calls;
  return fn;
}
module.exports = { mockRes, mockReq, openAiOk };
