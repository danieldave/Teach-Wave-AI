// Runtime configuration. API_BASE decides where /api/* lives:
//  - "" (default)        → same origin, e.g. https://teach-wave-ai.vercel.app
//  - on *.github.io      → the Vercel deployment (GitHub Pages can't run functions)
//  - <meta name="tw-api-base" content="https://..."> overrides both.
const meta = typeof document !== "undefined" ? document.querySelector('meta[name="tw-api-base"]') : null;
const fromMeta = meta && meta.content ? meta.content.trim().replace(/\/+$/, "") : "";
const onPages = typeof location !== "undefined" && location.hostname.endsWith("github.io");

export const API_BASE = fromMeta || (onPages ? "https://teach-wave-ai.vercel.app" : "");
export const VERSION = "2.0.0";

// Public Firebase web config (not a secret; protected by Firestore rules + API key restrictions, see SECURITY.md).
export const FIREBASE = {
  apiKey: "AIzaSyAxABor93rgmjMYeBSzdYMrfu_2C440bwg", // secret-scan: allow (public Firebase web key, restricted by domain)
  authDomain: "lessonly-ai.firebaseapp.com",
  projectId: "lessonly-ai",
  appId: "1:934996355950:web:532faaf9442b1bbae4af7f",
};
export const FIREBASE_SDK = "https://www.gstatic.com/firebasejs/13.4.0";
