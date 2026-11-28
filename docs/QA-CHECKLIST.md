# TeachWave AI v2: QA checklist

Self-review on 28 Nov 2026 against the owner's standard. Each item says how it was
verified:

- **auto** means `npm test` or `scripts/smoke.py` checks it on every run (in CI too).
- **manual** means a screenshot or code review.

Final run: **52/52 unit/API tests** and **212/212 browser checks** passed.

## Security
| # | Item | Result | How |
|---|------|--------|-----|
| S1 | No wildcard CORS; unknown or missing Origin gets 403 | PASS | auto (guard tests) |
| S2 | POST only, JSON only (405 / 415) | PASS | auto |
| S3 | Body size cap (413), max-token clamp | PASS | auto |
| S4 | Per-IP minute/day limits and global daily cap (429) | PASS | auto (memory and Upstash paths) |
| S5 | Kill switch `AI_DISABLED=1` gives 503 with no OpenAI call | PASS | auto |
| S6 | Generic client errors; logs redact `sk-…`/Bearer | PASS | auto |
| S7 | Typed inputs only; enums and lengths validated server-side; control chars stripped | PASS | auto |
| S8 | Model output HTML-escaped (XSS) | PASS | auto (frontend.test.mjs) |
| S9 | Firestore rules: owner-only, size limits, default deny | PASS (written) | manual. **Not deployed or emulator-tested from this sandbox**; deploy steps in SECURITY.md |
| S10 | No `.env` tracked; `.env.example` placeholders only | PASS | manual (`git ls-files`) |
| S11 | CSP (meta) plus security headers (vercel.json) | PASS | auto (no CSP violations in the console across all views) |

## Flows
| # | Item | Result | How |
|---|------|--------|-----|
| F1 | Generate, render structured note, auto-save | PASS | auto |
| F2 | Inline edit persists to IndexedDB | PASS | auto |
| F3 | Mark reviewed updates the footer | PASS | auto |
| F4 | Word export: valid zip, opens in python-docx, contains edits | PASS | auto |
| F5 | Copy as text; print view hides app chrome | PASS | auto |
| F6 | Library list, search, no-results state, reopen | PASS | auto |
| F7 | Scheme week fills the lesson-note brief | PASS | auto |
| F8 | Exam answer key toggle and support/core/stretch versions | PASS | auto |
| F9 | Marking-scheme arithmetic audit adds Check-this items | PASS | auto |
| F10 | CBT practice by keyboard, scoring, Esc returns focus | PASS | auto |
| F11 | Tutor streams a Socratic reply; JSON fallback | PASS | auto (stream) + unit (fallback) |
| F12 | Parent note WhatsApp button | PASS | manual (opens `wa.me` with message) |
| F13 | Cloud sync (Google sign-in, Firestore merge) | NOT VERIFIED | Needs the live Firebase project and the Google provider enabled; gstatic and Google are blocked in the sandbox. Fails gracefully with a message. |
| F14 | Real OpenAI call with `gpt-6-luna` | NOT VERIFIED | No key in the sandbox. Request shape is unit-tested; a fallback model is configured. |

## States (every view)
| # | Item | Result | How |
|---|------|--------|-----|
| E1 | Empty states: document canvas, library, tutor | PASS | manual + auto (visible in matrix) |
| E2 | Loading: skeleton with rotating progress text; button `aria-busy` | PASS | manual |
| E3 | API failure: error state with Retry | PASS | auto |
| E4 | Malformed JSON from API: friendly error | PASS | auto (browser) + unit (server-side bad / truncated / incomplete JSON) |
| E5 | Quota hit (429 `daily_cap`): limit state, no Retry, meter shows 0 | PASS | auto |
| E6 | Offline: offline chip, offline error state; library, edit, print and CBT work | PASS | auto (offline generate) + manual (SW caches shell and samples) |
| E7 | Very long input: maxlength, counter warning, server 413 | PASS | auto |
| E8 | Personal data (phone/email) blocked with "Send anyway" | PASS | auto |
| E9 | Sample fails to load: error state | PASS | manual (code path) |

## Forms
| # | Item | Result | How |
|---|------|--------|-----|
| V1 | Required fields validated inline with specific messages | PASS | auto |
| V2 | `aria-invalid` plus message tied by `aria-describedby` | PASS | auto |
| V3 | Focus moves to the first invalid field; summary in `role=alert` | PASS | auto |
| V4 | Errors clear while typing; validate on blur | PASS | auto |
| V5 | Number ranges enforced (weeks 6–14, objectives 0–40) | PASS | auto (server clamp) + manual (client message) |

## Accessibility
| # | Item | Result | How |
|---|------|--------|-----|
| A1 | Skip link is the first focusable item | PASS | auto |
| A2 | Every control labelled; every button and link has a name; no duplicate ids | PASS | auto (375 and 1366, all views) |
| A3 | Whole generate flow by keyboard; focus to the document afterwards | PASS | auto |
| A4 | Dialogs (settings, more, CBT) modal, Esc closes, focus returns | PASS | auto (settings, CBT) + manual (more) |
| A5 | Route change moves focus to the view `<h1>`; `aria-current` on nav | PASS | manual |
| A6 | Live regions: toast, save status, meter, chat | PASS | manual |
| A7 | Colour contrast AA, light and dark | PASS | manual (token check: body ≥ 4.5:1, muted ≈ 4.9:1 light / 6:1 dark) |
| A8 | Reduced motion (OS and toggle), text size, dyslexia-friendly mode | PASS | manual |
| A9 | Read aloud (speechSynthesis), hidden when unsupported | PASS | manual |
| A10 | Screen-reader pass with NVDA/VoiceOver | NOT DONE | No screen reader in the sandbox. Semantics were reviewed in code; recommend a 10-minute VoiceOver pass on a phone. |

## Layout and visual
| # | Item | Result | How |
|---|------|--------|-----|
| L1 | No horizontal overflow at 320 / 375 / 768 / 1366, light and dark, all 9 views | PASS | auto (72 combinations) |
| L2 | Layout shift CLS < 0.02 on every view and width | PASS | auto (toolbar space reserved, fixed icon boxes, theme set before paint) |
| L3 | No console errors (external CDNs blocked, handled) | PASS | auto |
| L4 | Print: A4, chrome hidden, page break before answer key | PASS | auto (print media) + manual |
| L5 | Screenshots reviewed for polish (landing, workspace, exam dark, mobile, CBT) | PASS | manual (docs/shots) |

## Performance and low data
| # | Item | Result | How |
|---|------|--------|-----|
| P1 | App shell ≈ 46 KB gzipped, zero runtime dependencies, no fonts/images/CDN | PASS | manual (`gzip` measurement) |
| P2 | Lesson note ≈ 6 KB JSON on the wire; data counter in the UI | PASS | manual |
| P3 | Firebase SDK lazy-loaded only when sync is turned on | PASS | manual (dynamic import) |
