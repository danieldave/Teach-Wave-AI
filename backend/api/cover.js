// api/cover.js — SVG cover generator (no AI cost), still origin-locked and rate-limited.
"use strict";
const { guard, send } = require("./_lib/guard");

const esc = (s = "") => String(s).slice(0, 120).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));

async function handler(req, res, deps = {}) {
  const g = await guard(req, res, { countsTowardCap: false }, deps);
  if (!g.ok) return;
  const { subject = "Topic", topic = "Lesson" } = g.body;
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='1200' height='630'><defs><linearGradient id='g' x1='0' x2='1'><stop offset='0' stop-color='#6c00ff'/><stop offset='1' stop-color='#00d4ff'/></linearGradient></defs><rect width='100%' height='100%' fill='url(#g)'/><text x='50%' y='42%' text-anchor='middle' font-size='48' font-family='Inter, Arial' fill='#fff'>${esc(topic)}</text><text x='50%' y='58%' text-anchor='middle' font-size='24' font-family='Inter, Arial' fill='rgba(255,255,255,0.9)'>${esc(subject)}</text></svg>`;
  return send(res, 200, { dataUrl: "data:image/svg+xml;base64," + Buffer.from(svg).toString("base64") });
}

module.exports = handler;
module.exports.handler = handler;
