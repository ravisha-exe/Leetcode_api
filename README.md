# LeetCode Insights API

An independent TypeScript + Express REST API for public LeetCode data, with a responsive analytics dashboard and interactive API documentation. Unofficial and not affiliated with LeetCode.


## Cloudflare deployment

- [Live dashboard](https://leet-insights-api.ravisha3110.workers.dev/dashboard/)
- [Swagger API documentation](https://leet-insights-api.ravisha3110.workers.dev/api-docs/)
- API base URL: https://leet-insights-api.ravisha3110.workers.dev/api/v1

The Cloudflare Worker entry point is src/worker.ts and shares the existing validated public LeetCode data and insights modules. 
Run npm ci, npm run build:cloudflare and npm test. Deploy the JavaScript modules in dist/worker (worker.js, insights.js, client.js, data.js and openapi.js) using the Cloudflare Workers direct upload API with worker.js as the main module, compatibility date 2026-12-26, a static assets binding ASSETS for public/ (retain the Google Search Console verification file authorized for this hostname), and the API_RATE_LIMIT binding (namespace 3110, 60 requests per 60 seconds).
Successful public GET API responses are cached at the Cloudflare edge for 60 seconds. Raw API responses are marked noindex; the canonical dashboard and sitemap use the Cloudflare hostname. Static asset handling is configured auto-trailing-slash. The Vercel/Render deployments are separate backups and are not required by the Worker.

## Architecture

Browser / Postman → REST routes (Express) → validated query + short-lived cache → public LeetCode GraphQL endpoint → JSON response.

## Run

Requires Node.js 24+.
```bash
npm ci
npm run build
npm test
npm start
```

- Dashboard: http://localhost:3000/dashboard/
- Swagger: http://localhost:3000/api-docs
- Base URL: http://localhost:3000/api/v1

## Endpoints

| GET endpoint | Purpose |
|---|---|
| /health | Local process health |
| /users/:username | Public profile |
| /users/:username/badges | Badges |
| /users/:username/skills | Solved problems by topic |
| /users/:username/languages | Programming languages |
| /users/:username/calendar | Submission calendar |
| /users/:username/solved | Solved counts and analytics |
| /users/:username/contests | Contest rankings and history |
| /users/:username/submissions?limit=20 | Public recent submissions |
| /users/:username/accepted?limit=20 | Public accepted submissions |
| /insights/:username | Difficulty, completion, acceptance and UTC activity analysis |
| /compare?users=alice,bob | Compare 2–3 distinct usernames |
| /daily | Daily challenge metadata |
| /problems?limit=20&skip=0&difficulty=EASY&tags=array | Paginated metadata |
| /problems/:slug | Problem metadata |
| /tags | Problem topic tags |

All paths are relative to /api/v1. No credentials, private submissions or paid-only problem content are accepted or exposed. Analytics include distinct solved counts, acceptance rate (accepted submissions/all submissions), complete public UTC submission history for all years listed by LeetCode, current and longest streak, lifetime active days and submissions, and backwards-compatible 30-day activity. Each calendar year is validated against its official active-day count; missing years produce an upstream-data error rather than false zeros. Current streak is consecutive days through today or yesterday (UTC); the LeetCode calendar streak is separately reported. For a private calendar, profile metrics remain available and activity metrics are null, not zero. Zero denominators return null.

## Postman
Import `postman/LeetCode-Insights.postman_collection.json` into Postman. Set collection variable `baseUrl` (default local server), `username`, `otherUsername`, and run. Some remote requests can fail if LeetCode changes or limits its unofficial GraphQL endpoint. The automated HTTP tests use explicitly mocked upstream responses.

## Configuration and deployment
Set PORT (default 3000), TRUST_PROXY (default 0; only set to the real trusted proxy hop count), and optionally CORS_ORIGIN for an external web frontend. The dashboard is same-origin. Input validation, 60 requests/minute/IP, an 8s upstream timeout, and bounded short-lived per-process caches protect the new endpoints. Use HTTPS and proper access policies for real deployment. Do not scrape or use the API in violation of LeetCode's terms; its availability is outside this project's control. Live Render demo: https://leetcode-insights-api.onrender.com/dashboard/ (free instances may spin down).

Run the collection using the bundled Postman CLI runner: `npm run test:postman` (start the server first).
