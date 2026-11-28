# Security

TeachWave AI pays for every AI request through a server-side OpenAI key. This
document describes how that key, and the teachers' saved documents, are protected,
and the steps the owner must take outside the code.

## Reporting a problem

Please do not open a public issue for security problems. Contact the maintainer
privately through the GitHub profile [@danieldave](https://github.com/danieldave).

## What the API enforces (`api/_lib/guard.js`)

Every `/api/*` route runs the same checks, in this order:

| # | Check | Default | Env var |
|---|-------|---------|---------|
| 1 | **Origin allow-list**, with an exact `Access-Control-Allow-Origin` (never `*`). Requests with no `Origin` header, or an unknown one, get `403`. | `https://danieldave.github.io`, `https://teach-wave-ai.vercel.app` | `ALLOWED_ORIGINS` (comma-separated, `*` is ignored) |
| 2 | **POST only.** `OPTIONS` preflight is answered for allowed origins. | | |
| 3 | **Kill switch.** Returns `503` without calling OpenAI. | off | `AI_DISABLED=1` |
| 4 | **JSON only.** Any other `Content-Type` gets `415`. | | |
| 5 | **Body size cap.** Larger requests get `413`. | 12,000 chars | `MAX_BODY_CHARS` |
| 6 | **Per-IP rate limit**, per minute and per day. Returns `429` with `Retry-After`. | 8/min, 60/day | `RATE_LIMIT_PER_MIN`, `RATE_LIMIT_PER_DAY` |
| 7 | **Global daily cap** on paid AI calls, which bounds the worst-case daily bill. | 300/day | `AI_DAILY_CAP` |
| 8 | **Output cap.** `max_completion_tokens` is clamped to 256–8000, and each tool has a lower budget of its own (the tutor gets 600). | 6000 | `AI_MAX_TOKENS` |

Rate limits and the cap are stored in **Upstash Redis** (REST) when
`UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are set. Without Upstash,
the code falls back to in-memory counters. Those are best-effort only: each
serverless instance keeps its own count. **Set up Upstash in production.** The free
tier is enough.

Other protections:

- The **OpenAI key** is read only on the server and is never sent to the browser.
  Log lines pass through `safeMsg()`, which strips anything that looks like `sk-…`
  or a `Bearer` token.
- **Errors** sent to clients are generic, for example "The AI service is unavailable
  right now". The details go to the server log only.
- The **model** comes from `OPENAI_MODEL`. If the provider rejects that model, the
  code retries once with `OPENAI_FALLBACK_MODEL`.
- **No free-form prompts.** The client sends typed fields (`tool` plus `input`). The
  server validates each field's type, length and allowed values, strips control
  characters, and builds the prompt itself. Teacher notes are fenced in the prompt
  as data, not instructions.
- **Structured Outputs** (strict JSON schema) for every document tool. The server
  rejects truncated or incomplete JSON with a generic 502.
- The **system prompt** keeps content age-appropriate and tells the model to refuse
  unsafe or non-educational requests. The tutor's prompt forbids final answers.
- **Client privacy guard.** The UI blocks sending text that looks like a phone
  number or email address until the teacher confirms. All AI text is HTML-escaped
  before rendering, and edits are plain text, so model output cannot inject markup.
- **Content-Security-Policy** (meta tag, so it also applies on GitHub Pages)
  allows scripts only from this site and the Firebase SDK host. `vercel.json` adds
  HSTS, `X-Frame-Options: DENY`, `nosniff` and a strict Permissions-Policy.
- Responses carry `Cache-Control: no-store`, `X-Content-Type-Options: nosniff` and
  `Vary: Origin`.

The tests in `npm test` cover each check: origin, method, content type, size, rate
limit, daily cap, kill switch, error redaction, the model fallback, the Upstash
path, input validation, malformed or truncated model output, and XSS escaping.

> CORS stops *browsers* on other websites. A determined attacker can still script
> requests and fake an `Origin` header. That is why the per-IP limits and the global
> daily cap exist. They put a hard ceiling on spend whatever the origin says. Also
> set a **monthly budget limit** in the OpenAI dashboard (Settings → Limits).

## Firebase (project `lessonly-ai`)

The Firebase **web** config in `firebase.js`, including `apiKey`, is public by
design. Every web app ships it to the browser, so it is not a secret and it stays
in git history. Firestore **rules** and **API key restrictions** are what protect
the data. Both need action from the owner:

### 1. Deploy the Firestore rules (required)

`firestore.rules` allows a signed-in user (anonymous auth counts) to read and write
**only their own documents**:

- `users/{uid}/docs/{docId}` for the current app, with field and size validation
  (max ~200 KB per document).
- `saved_lessons/{id}` for v1 data, restricted to the owner's `uid`.
- Everything else is denied, and there are no public reads.

```bash
npm i -g firebase-tools
firebase login
firebase deploy --only firestore:rules --project lessonly-ai
```

Then check in the Firebase console (Firestore → Rules) that the published rules
match this file. If the project was created in "test mode", the old rules allowed
anyone to read and write until a set date. Replacing them is the most important
step.

### 2. Restrict the web API key (required)

In [Google Cloud Console → APIs & Services → Credentials](https://console.cloud.google.com/apis/credentials?project=lessonly-ai),
open the key named "Browser key (auto created by Firebase)":

1. **Application restrictions → Websites**. Add:
   - `https://danieldave.github.io/*`
   - `https://teach-wave-ai.vercel.app/*`
   - `http://localhost:*/*` (optional, for local development)
2. **API restrictions → Restrict key**. Allow only the APIs the app uses:
   - Identity Toolkit API
   - Token Service API
   - Cloud Firestore API
   - Firebase Installations API (only if Analytics is used)
3. Save. Changes can take up to five minutes to apply.

### 3. Enable Google sign-in (only if you want cloud sync)

In Firebase console, go to Authentication → Sign-in method and enable **Google**.
Then check **Authorized domains** lists `danieldave.github.io` and
`teach-wave-ai.vercel.app`. Without this step, cloud sync shows a friendly
"not available" message and everything keeps working locally.

### 4. Recommended

- Firebase console → Authentication → Settings → **Authorized domains**: remove any
  domains you don't use.
- Turn on **App Check** (reCAPTCHA Enterprise) for Firestore once the app is stable.
- Set a **budget alert** in Google Cloud Billing.

## Secrets hygiene

- `.env` files are git-ignored. Only `.env.example`, which holds placeholders, is
  committed.
- Set real values in Vercel → Project → Settings → Environment Variables.
  See [DEPLOY.md](DEPLOY.md).
- If the OpenAI key was ever pasted anywhere public, **rotate it** at
  platform.openai.com → API keys.
