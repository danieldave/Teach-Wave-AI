// Local dev server: static files + the real /api handlers (same guard as Vercel).
//   node scripts/dev-server.js            → real OpenAI (needs OPENAI_API_KEY in env)
//   node scripts/dev-server.js --mock     → mock OpenAI, answers with assets/samples/*.json
// Options: PORT (default 8787), MOCK_FAIL=1 (simulate upstream failure), MOCK_DELAY ms.
"use strict";
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const PORT = Number(process.env.PORT) || 8787;
const MOCK = process.argv.includes("--mock") || process.env.MOCK_AI === "1";
const ORIGINS = [`http://localhost:${PORT}`, `http://127.0.0.1:${PORT}`];
process.env.ALLOWED_ORIGINS = process.env.ALLOWED_ORIGINS || ORIGINS.join(",");
if (MOCK) {
  process.env.OPENAI_API_KEY = process.env.OPENAI_API_KEY || "sk-mock-local-only";
  process.env.RATE_LIMIT_PER_MIN = process.env.RATE_LIMIT_PER_MIN || "200";
  process.env.RATE_LIMIT_PER_DAY = process.env.RATE_LIMIT_PER_DAY || "5000";
  process.env.AI_DAILY_CAP = process.env.AI_DAILY_CAP || "5000";
}
const generate = require("../api/generate");

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".ico": "image/x-icon", ".webmanifest": "application/manifest+json" };
const PUBLIC = /^\/(index\.html|manifest\.json|service-worker\.js|assets\/.+|icons\/.+|docs\/shots\/.+)$/;

const sample = (tool) => fs.readFileSync(path.join(ROOT, "assets", "samples", tool + ".json"), "utf8");
async function mockFetch(url, init) {
  const delay = Number(process.env.MOCK_DELAY || 700);
  await new Promise((r) => setTimeout(r, delay));
  if (process.env.MOCK_FAIL === "1") return { ok: false, status: 500, json: async () => ({ error: { message: "mock failure" } }) };
  const body = JSON.parse(init.body);
  if (body.stream) {
    const words = "Good question! Before I give any hints, what do you already know about this? Tell me the first step you would try.".split(" ");
    const stream = new ReadableStream({
      async start(c) {
        for (const w of words) { c.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({ choices: [{ delta: { content: w + " " } }] })}\n\n`)); await new Promise((r) => setTimeout(r, 25)); }
        c.enqueue(new TextEncoder().encode("data: [DONE]\n\n"));
        c.close();
      },
    });
    return new Response(stream, { status: 200 });
  }
  const tool = body.response_format && body.response_format.json_schema && body.response_format.json_schema.name;
  const content = process.env.MOCK_BAD_JSON === "1" ? "{not json" : tool ? sample(tool) : "What have you tried so far?";
  return { ok: true, status: 200, json: async () => ({ model: "mock", choices: [{ message: { content }, finish_reason: "stop" }] }) };
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  if (url.pathname === "/api/generate") {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => { size += c.length; if (size < 100000) chunks.push(c); });
    req.on("end", async () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      try { req.body = raw ? JSON.parse(raw) : undefined; } catch { req.body = raw; }
      try {
        await generate(req, res, MOCK ? { fetch: mockFetch } : {});
      } catch (e) {
        console.error("[dev] handler crashed:", e.message);
        if (!res.headersSent) { res.statusCode = 500; res.end('{"error":"Server error","code":"server"}'); }
      }
    });
    return;
  }
  let p = url.pathname === "/" ? "/index.html" : url.pathname;
  if (!PUBLIC.test(p)) { res.statusCode = 404; return res.end("Not found"); }
  const file = path.join(ROOT, path.normalize(p));
  if (!file.startsWith(ROOT)) { res.statusCode = 403; return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.statusCode = 404; return res.end("Not found"); }
    res.setHeader("Content-Type", TYPES[path.extname(file)] || "application/octet-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.end(data);
  });
});
server.listen(PORT, () => console.log(`TeachWave dev server on http://localhost:${PORT}${MOCK ? " (mock AI)" : ""}`));
