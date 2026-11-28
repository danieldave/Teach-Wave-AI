"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { mockRes, mockReq, openAiOk } = require("./helpers");
const generate = require("../api/generate");
const cover = require("../api/cover");
const { _resetMemory, config, safeMsg } = require("../api/_lib/guard");

const ENV = { OPENAI_API_KEY: "sk-test-not-real-0000000000", OPENAI_MODEL: "gpt-6-luna" };
let ipSeq = 0;
const freshIp = () => `10.0.0.${++ipSeq}`;
async function run(handler, reqOpts = {}, env = ENV, fetch = openAiOk(), now = Date.now) {
  const res = mockRes();
  await handler(mockReq({ ip: freshIp(), ...reqOpts }), res, { env, fetch, now });
  return { res, fetch };
}

test.beforeEach(() => _resetMemory());

test("allowed origin gets a result and an exact (non-wildcard) CORS header", async () => {
  const { res, fetch } = await run(generate);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.output, "Lesson output");
  assert.equal(res.headers["access-control-allow-origin"], "https://danieldave.github.io");
  assert.equal(fetch.calls.length, 1);
});

test("unknown origin is rejected with 403 and never reaches OpenAI", async () => {
  const { res, fetch } = await run(generate, { origin: "https://evil.example" });
  assert.equal(res.statusCode, 403);
  assert.equal(res.headers["access-control-allow-origin"], undefined);
  assert.equal(fetch.calls.length, 0);
});

test("missing origin is rejected", async () => {
  const { res } = await run(generate, { origin: null });
  assert.equal(res.statusCode, 403);
});

test("wildcard in ALLOWED_ORIGINS is ignored", async () => {
  const cfg = config({ ALLOWED_ORIGINS: "*" });
  assert.ok(!cfg.origins.includes("*"));
  const { res } = await run(generate, { origin: "https://evil.example" }, { ...ENV, ALLOWED_ORIGINS: "*" });
  assert.equal(res.statusCode, 403);
});

test("ALLOWED_ORIGINS env overrides defaults", async () => {
  const env = { ...ENV, ALLOWED_ORIGINS: "https://my.school.ng, http://localhost:5173/" };
  assert.equal((await run(generate, { origin: "http://localhost:5173" }, env)).res.statusCode, 200);
  assert.equal((await run(generate, { origin: "https://danieldave.github.io" }, env)).res.statusCode, 403);
});

test("OPTIONS preflight from allowed origin returns 204", async () => {
  const { res, fetch } = await run(generate, { method: "OPTIONS", body: undefined });
  assert.equal(res.statusCode, 204);
  assert.equal(fetch.calls.length, 0);
});

test("non-POST methods are rejected with 405", async () => {
  for (const method of ["GET", "PUT", "DELETE"]) {
    const { res } = await run(generate, { method });
    assert.equal(res.statusCode, 405, method);
  }
});

test("non-JSON content type is rejected with 415", async () => {
  const { res, fetch } = await run(generate, { ct: "text/plain", body: "prompt=hi" });
  assert.equal(res.statusCode, 415);
  assert.equal(fetch.calls.length, 0);
});

test("oversize body is rejected with 413", async () => {
  const { res, fetch } = await run(generate, { body: { prompt: "x".repeat(20000) } });
  assert.equal(res.statusCode, 413);
  assert.equal(fetch.calls.length, 0);
});

test("oversize declared content-length is rejected with 413", async () => {
  const { res } = await run(generate, { headers: { "content-length": "9999999" } });
  assert.equal(res.statusCode, 413);
});

test("per-IP minute rate limit returns 429", async () => {
  const env = { ...ENV, RATE_LIMIT_PER_MIN: "3" };
  const fetch = openAiOk();
  const codes = [];
  for (let i = 0; i < 5; i++) {
    const res = mockRes();
    await generate(mockReq({ ip: "9.9.9.9" }), res, { env, fetch, now: () => 1_700_000_000_000 });
    codes.push(res.statusCode);
  }
  assert.deepEqual(codes, [200, 200, 200, 429, 429]);
  assert.equal(fetch.calls.length, 3);
});

test("global daily cap returns 429 daily_cap across different IPs", async () => {
  const env = { ...ENV, AI_DAILY_CAP: "2" };
  const now = () => 1_700_000_000_000;
  const results = [];
  for (let i = 0; i < 3; i++) results.push((await run(generate, {}, env, openAiOk(), now)).res);
  assert.equal(results[0].statusCode, 200);
  assert.equal(results[1].statusCode, 200);
  assert.equal(results[2].statusCode, 429);
  assert.equal(results[2].body.code, "daily_cap");
});

test("kill switch AI_DISABLED=1 returns 503 without calling OpenAI", async () => {
  const { res, fetch } = await run(generate, {}, { ...ENV, AI_DISABLED: "1" });
  assert.equal(res.statusCode, 503);
  assert.equal(res.body.code, "disabled");
  assert.equal(fetch.calls.length, 0);
});

test("upstream errors return a generic message and do not leak details or the key", async () => {
  const fetch = async () => ({ ok: false, status: 401, json: async () => ({ error: { message: "Incorrect API key provided: sk-test-not-real-0000000000" } }) });
  const errs = [];
  const orig = console.error;
  console.error = (m) => errs.push(String(m));
  try {
    const { res } = await run(generate, {}, ENV, fetch);
    assert.equal(res.statusCode, 502);
    assert.doesNotMatch(JSON.stringify(res.body), /sk-|API key|401/);
  } finally {
    console.error = orig;
  }
  assert.ok(errs.length >= 1);
  assert.ok(errs.every((l) => !l.includes("sk-test-not-real")));
});

test("max tokens is capped and model comes from env", async () => {
  const { fetch } = await run(generate, {}, { ...ENV, AI_MAX_TOKENS: "999999", OPENAI_MODEL: "gpt-6-luna" });
  const body = JSON.parse(fetch.calls[0].init.body);
  assert.equal(body.model, "gpt-6-luna");
  assert.ok(body.max_completion_tokens <= 8000);
});

test("falls back to OPENAI_FALLBACK_MODEL when the model is rejected", async () => {
  const seen = [];
  const fetch = async (url, init) => {
    const b = JSON.parse(init.body);
    seen.push(b.model);
    if (b.model === "does-not-exist") return { ok: false, status: 404, json: async () => ({ error: { code: "model_not_found" } }) };
    return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: "ok" } }] }) };
  };
  const { res } = await run(generate, {}, { ...ENV, OPENAI_MODEL: "does-not-exist", OPENAI_FALLBACK_MODEL: "gpt-4o-mini" }, fetch);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(seen, ["does-not-exist", "gpt-4o-mini"]);
});

test("Upstash REST is used for counters when configured", async () => {
  const env = { ...ENV, UPSTASH_REDIS_REST_URL: "https://example-redis.upstash.io", UPSTASH_REDIS_REST_TOKEN: "tok" };
  const counts = {};
  const redisCalls = [];
  const fetch = async (url, init) => {
    if (url.startsWith("https://example-redis.upstash.io")) {
      const cmds = JSON.parse(init.body);
      redisCalls.push(cmds);
      const key = cmds[0][1];
      counts[key] = (counts[key] || 0) + 1;
      return { ok: true, status: 200, json: async () => [{ result: counts[key] }, { result: 1 }] };
    }
    return { ok: true, status: 200, json: async () => ({ choices: [{ message: { content: "ok" } }] }) };
  };
  const { res } = await run(generate, {}, env, fetch);
  assert.equal(res.statusCode, 200);
  assert.equal(redisCalls.length, 3); // minute, day, global cap
  assert.equal(redisCalls[0][0][0], "INCR");
});

test("cover route is origin-locked too", async () => {
  assert.equal((await run(cover, { origin: "https://evil.example", body: { topic: "x" } })).res.statusCode, 403);
  const ok = await run(cover, { body: { topic: "<script>", subject: "Science" } });
  assert.equal(ok.res.statusCode, 200);
  assert.doesNotMatch(Buffer.from(ok.res.body.dataUrl.split(",")[1], "base64").toString(), /<script>/);
});

test("safeMsg redacts key-like strings", () => {
  assert.equal(safeMsg(new Error("bad sk-abcdefghijklmnop")), "bad sk-***");
});
