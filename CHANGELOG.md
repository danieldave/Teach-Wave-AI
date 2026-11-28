# Changelog

## 2.0.0 — 2026-11-28

### Security (shipped first, commit `7d12bd7`)
- The API no longer answers any website. It has an exact-origin allow-list
  (`ALLOWED_ORIGINS`), POST and JSON only, a body size cap, per-IP minute and day
  limits (Upstash Redis or in-memory), a global `AI_DAILY_CAP`, an `AI_DISABLED`
  kill switch and a max-token clamp.
- Generic client errors; server logs redact key-like strings.
- Firestore rules (owner-only, size-validated, default deny), `firebase.json`,
  `SECURITY.md`, `.env.example`.

### Rebuilt product
- New single endpoint `POST /api/generate {tool, input}`, with server-built prompts
  and **OpenAI Structured Outputs** (strict JSON schema). The default model is
  `gpt-6-luna`, with a fallback model. The tutor streams.
- Six tools:
  - Nigerian-format lesson notes, with British, US and IB options
  - termly schemes of work, where any week becomes a lesson note
  - WAEC, NECO and BECE-style exams with levelled versions, an answer key, a
    marking-scheme audit and **offline CBT practice**
  - differentiation with special-needs and dyslexia support
  - multilingual parent notes with WhatsApp sharing
  - a Socratic student tutor
- Inline editing with auto-save, a "Check this" verification panel, and an
  "AI-assisted, reviewed by teacher" footer.
- Offline-first library (IndexedDB) with search, filters and tags; optional
  Firestore sync with Google sign-in.
- Exports: print-perfect A4 PDF, self-hosted `.docx` writer, copy, WhatsApp,
  share sheet, read-aloud.
- New premium UI with light and dark themes, a landing page and a workspace with
  a sidebar on desktop and a bottom tab bar on phones.
- PWA: offline shell, maskable icons, shortcuts, low-data mode.
- Accessibility:
  - skip link and focus management
  - inline validation
  - keyboard-only CBT
  - text size and dyslexia-friendly settings
  - reduced motion
  - strict CSP

### Removed
- `index1.html` (duplicate), the cover-image endpoint (replaced by CSS covers at
  zero cost), Font Awesome and Google Fonts CDNs, html2pdf, and the separate
  `backend/` folder (the API now lives at `api/` in the same Vercel project).

### Quality
- 52 `node:test` unit and API tests, plus a 212-check Playwright smoke and UX suite
  across 320–1366 px in light and dark, both run in GitHub Actions.
- See `docs/QA-CHECKLIST.md`.

## 1.0.0 — 2025-11
- First version: persona-based lesson plan generator (GitHub Pages and a Vercel
  proxy).
