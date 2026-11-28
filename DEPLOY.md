# Deploying TeachWave AI

TeachWave is **one Vercel project**: the static app (`index.html`, `assets/`) and
one serverless function (`api/generate.js`) live in this repo, so the browser
calls `/api/generate` on the same origin. GitHub Pages can also host the app; it
then calls the Vercel API automatically (see `assets/js/config.js`).

> **Which repo do I deploy?** Deploy **this repo (Teach-Wave-AI)**.
> `teach-wave-ai-backend` is the old v1 API. It is security-locked but legacy:
> it only understands the v1 `{ prompt }` request, and the v2 app does not use it.

## 1. Point Vercel at this repo

If the `teach-wave-ai` Vercel project is currently connected to
`teach-wave-ai-backend`:

1. Vercel → Project **teach-wave-ai** → Settings → Git → **Disconnect**, then
   **Connect Git Repository** → `danieldave/Teach-Wave-AI`, branch `main`.
2. Settings → Build & Development:
   - Framework Preset: **Other**
   - Build Command: *(empty)*
   - Output Directory: *(empty, the repo root)*
   - Install Command: *(empty, there are no dependencies)*
3. Settings → General → Node.js Version: **22.x**.

This keeps the `teach-wave-ai.vercel.app` domain, so the GitHub Pages build keeps
working.

## 2. Environment variables

Vercel → Project → Settings → **Environment Variables** (Production, and Preview
if you use it). Placeholder values are shown; never commit real ones.

| Variable | Required | Example (placeholder) | Where to get it / what it does |
|---|---|---|---|
| `OPENAI_API_KEY` | **Yes** | `sk-proj-xxxxxxxx` | platform.openai.com → API keys → *Create new secret key*. Use a project key and set a **monthly budget** under Settings → Limits. |
| `OPENAI_MODEL` | No | `gpt-6-luna` | Model ID. The default is `gpt-6-luna`, a low-cost model that supports Structured Outputs (Nov 2026). Any chat model with Structured Outputs works. |
| `OPENAI_FALLBACK_MODEL` | No | `gpt-4o-mini` | Tried once if the provider rejects `OPENAI_MODEL`. |
| `ALLOWED_ORIGINS` | Recommended | `https://danieldave.github.io,https://teach-wave-ai.vercel.app` | Exact origins allowed to call the API: scheme and host, no path, comma-separated. `*` is ignored. The default is the two shown. |
| `AI_DAILY_CAP` | Recommended | `300` | Global number of AI calls per UTC day. This is your worst-case daily spend ceiling. |
| `AI_DISABLED` | No | `0` | Set to `1` to stop all AI calls (kill switch). On Vercel, env changes apply after a redeploy (Deployments → ⋯ → Redeploy), which takes about a minute. |
| `UPSTASH_REDIS_REST_URL` | Recommended | `https://eu1-xxxx.upstash.io` | upstash.com → Create Redis database (free) → **REST API** → `UPSTASH_REDIS_REST_URL`. Makes rate limits and the daily cap shared across all serverless instances. |
| `UPSTASH_REDIS_REST_TOKEN` | Recommended | `AXXXxxxx` | Same page: `UPSTASH_REDIS_REST_TOKEN`. |
| `RATE_LIMIT_PER_MIN` | No | `8` | Requests per IP per minute. |
| `RATE_LIMIT_PER_DAY` | No | `60` | Requests per IP per day. |
| `AI_MAX_TOKENS` | No | `6000` | Upper bound on output tokens per call (clamped to 256–8000). |
| `MAX_BODY_CHARS` | No | `12000` | Maximum request body size. |

Without Upstash, limits fall back to per-instance memory, which is best-effort only.

## 3. Firebase (cloud sync and data protection)

Follow [SECURITY.md → Firebase](SECURITY.md#firebase-project-lessonly-ai):

1. `firebase deploy --only firestore:rules --project lessonly-ai`
2. Restrict the browser API key to your domains and the APIs it needs in Google
   Cloud Console.
3. Optional: enable the Google sign-in provider for cloud sync.

## 4. GitHub Pages (optional mirror)

Settings → Pages → Deploy from branch → `main` / root. The app detects
`*.github.io` and calls `https://teach-wave-ai.vercel.app/api/generate`. That
origin is in the default `ALLOWED_ORIGINS`. To use another API host, set
`<meta name="tw-api-base" content="https://your-api.example">` in `index.html`.

## 5. Check the deployment

```bash
# Should be 403 (no/unknown Origin): proves the API isn't open to other sites
curl -s -o /dev/null -w "%{http_code}\n" -X POST https://teach-wave-ai.vercel.app/api/generate \
  -H "Content-Type: application/json" -d '{"tool":"parent","input":{"homework":"test"}}'

# Should be 200 with a JSON document
curl -s -X POST https://teach-wave-ai.vercel.app/api/generate \
  -H "Origin: https://teach-wave-ai.vercel.app" -H "Content-Type: application/json" \
  -d '{"tool":"parent","input":{"homework":"List five mixtures at home","language":"Yoruba"}}' | head -c 300
```

## Local development

```bash
npm run dev:mock          # http://localhost:8787 with a fake OpenAI (no key, no cost)
OPENAI_API_KEY=sk-... npm run dev   # real model
npm test                  # unit + API tests (node:test)
pip install playwright && python3 scripts/smoke.py   # browser smoke/QA suite
```
