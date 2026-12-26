# Verification results

Executed 26 Dec 2026 against a local instance of this API connected to live public LeetCode GraphQL.

- TypeScript build: passed.
- Automated test suite: 6 tests, 6 passed (mocked upstream and actual local HTTP requests).
- Postman collection via Newman: 18 requests, 22 assertions, 0 failures.
- Collection includes health, profile, progress analytics, comparison, badges, skills, languages, calendar, solved stats, contest history, submissions, accepted submissions, daily challenge, catalog, problem metadata, tags, and rejected invalid inputs.
- Expected statuses: sixteen successful 200 responses; two intentional 400 validation responses.
- Run time: 15.1 seconds; average response time: 714 ms at test time.

The collection is reproducible: run `npm start` in one terminal, then `npm run test:postman` in another. Live availability depends on LeetCode's service.
