// Client for /api/generate. Tracks bytes on the wire so teachers can see data use.
import { API_BASE } from "./config.js";

export const usage = { bytes: 0, remaining: null, listeners: new Set() };
const emit = () => usage.listeners.forEach((f) => f(usage));
const enc = new TextEncoder();

export class ApiError extends Error {
  constructor(message, code, status) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

const FRIENDLY = {
  0: "You're offline. Your library, editing, printing and CBT practice still work. Generating needs a connection.",
  429: "You've hit the free limit for now. Please try again later.",
  503: "AI generation is paused right now. Please try again later.",
};

async function post(body, signal) {
  const payload = JSON.stringify(body);
  usage.bytes += enc.encode(payload).length + 400; // + approx. headers
  let r;
  try {
    r = await fetch(API_BASE + "/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      signal,
      credentials: "omit",
    });
  } catch (e) {
    if (e.name === "AbortError") throw e;
    throw new ApiError(FRIENDLY[0], "offline", 0);
  }
  const left = r.headers.get("X-TeachWave-Remaining-Today");
  if (left != null && left !== "") usage.remaining = Number(left);
  return r;
}

async function readJson(r) {
  const text = await r.text();
  usage.bytes += enc.encode(text).length + 300;
  emit();
  let data = null;
  try { data = JSON.parse(text); } catch {}
  if (!r.ok) {
    const msg = (data && data.error) || FRIENDLY[r.status] || "Something went wrong. Please try again.";
    if (data && data.code === "daily_cap") usage.remaining = 0;
    emit();
    throw new ApiError(msg, (data && data.code) || "http_" + r.status, r.status);
  }
  if (!data) throw new ApiError("The response was incomplete. Please try again.", "bad_response", r.status);
  return data;
}

export async function generate(tool, input, signal) {
  const r = await post({ tool, input }, signal);
  const data = await readJson(r);
  if (data.meta && data.meta.remaining != null) usage.remaining = data.meta.remaining;
  emit();
  return data;
}

/** Tutor: streams text when the server streams, otherwise falls back to JSON. */
export async function tutor(input, onText, signal) {
  const r = await post({ tool: "tutor", input, stream: true }, signal);
  const ct = r.headers.get("content-type") || "";
  if (r.ok && ct.startsWith("text/plain") && r.body && r.body.getReader) {
    const reader = r.body.getReader();
    const dec = new TextDecoder();
    let all = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      usage.bytes += value.byteLength;
      const t = dec.decode(value, { stream: true });
      all += t;
      onText(all);
    }
    emit();
    return all;
  }
  const data = await readJson(r);
  onText(data.reply || "");
  return data.reply || "";
}

/** Warn before sending anything that looks like personal data. */
export function findPersonalData(text) {
  const s = String(text || "");
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(s)) return "an email address";
  if (/(\+?234|\b0)[789][01]\d[\s-]?\d{3}[\s-]?\d{4}\b/.test(s) || /\b\d{11}\b/.test(s)) return "a phone number";
  return null;
}
