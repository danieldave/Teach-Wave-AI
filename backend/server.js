// server.js — local/dev Express server that reuses the exact same guarded handlers
// as the Vercel functions, so there is only one security code path.
"use strict";
try { require("dotenv").config(); } catch {}
const express = require("express");
const generate = require("./api/generate");
const cover = require("./api/cover");

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "48kb" }));
app.all("/api/generate", (req, res) => generate(req, res));
app.all("/api/cover", (req, res) => cover(req, res));
app.use((err, req, res, next) => {
  // body-parser errors (oversize / bad JSON) — never echo details
  res.status(err && err.status === 413 ? 413 : 400).json({ error: "Invalid request.", code: "bad_body" });
});

if (!process.env.OPENAI_API_KEY) console.warn("OPENAI_API_KEY is not set (see .env.example)");
const PORT = process.env.PORT || 3000;
if (require.main === module) app.listen(PORT, () => console.log(`TeachWave backend listening on ${PORT}`));
module.exports = app;
