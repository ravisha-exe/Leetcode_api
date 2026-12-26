# LeetCode Insights API

An independent TypeScript + Express REST API for public LeetCode data, with a responsive analytics dashboard and interactive API documentation. Unofficial and not affiliated with LeetCode.

## Live demo

- [Dashboard](https://leet-insights-api.ravisha3110.workers.dev/dashboard/)
- [Swagger API documentation](https://leet-insights-api.ravisha3110.workers.dev/api-docs/)
- API base URL: `https://leet-insights-api.ravisha3110.workers.dev/api/v1`
- [Health check](https://leet-insights-api.ravisha3110.workers.dev/api/v1/health)
- [OpenAPI specification](https://leet-insights-api.ravisha3110.workers.dev/openapi.json)

The primary deployment runs on Cloudflare Workers (`cloudflare-ready` branch). The Vercel and Render deployments are retained as backups.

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

All paths are relative to /api/v1. No credentials, private submissions or paid-only problem content are accepted or exposed. Analytics include distinct solved counts, acceptance rate (accepted submissions/all submissions), 30-day UTC activity, and longest streak in the returned calendar. Zero denominators return null.

## Postman
Import `postman/LeetCode-Insights.postman_collection.json` into Postman. Set collection variable `baseUrl` (default local server), `username`, `otherUsername`, and run. Some remote requests can fail if LeetCode changes or limits its unofficial GraphQL endpoint. The automated HTTP tests use explicitly mocked upstream responses.

## Configuration and deployment
Set PORT (default 3000), TRUST_PROXY (default 0; only set to the real trusted proxy hop count), and optionally CORS_ORIGIN for an external web frontend. The dashboard is same-origin. Input validation, 60 requests/minute/IP, an 8s upstream timeout, and bounded short-lived per-process caches protect the new endpoints. Use HTTPS and proper access policies for real deployment. Do not scrape or use the API in violation of LeetCode's terms; its availability is outside this project's control. Production links are provided above.

Run the collection using the bundled Postman CLI runner: `npm run test:postman` (start the server first).
