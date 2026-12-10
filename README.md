# Sales Application

EPIC-1 (VM2, branch `epic-1-enquiry-capture`): Rezule enquiry capture.
Design: `docs/PRD.md`, `docs/ADR.md`, `docs/LLD.md`.

## Run locally

```powershell
npm start          # http://localhost:3000  (public form at /, staff list at /staff)
npm test           # unit/integration tests (Node test runner, SQLite in memory)
```

No packages to install: Node 22 or newer only.

## What is here

- `migrations/001_init.sql` - PostgreSQL schema (LLD section 2): `users`,
  `enquiries`, `enquiry_events`, `notifications`, plus `enquiry_ref_seq`
  behind the `ENQ-000123` reference.
- `db/seed.sql` / `src/seedUsers.js` - seed users: 1 admin, 1 sales_manager,
  2 support_agent (dev data only, `@example.test`).
- `src/app.js` - `POST /api/enquiries` (public; honeypot, 5/min/IP rate limit,
  server validation, 60 s dedupe returning the existing ref),
  `GET /api/enquiries` (admin/sales_manager; `status`, `assignee`, `from`,
  `to`, `q`, `page`, `pageSize` filters; newest first),
  `GET /api/enquiries/{id}` (manager/admin, or the assigned agent).
  Errors: 400 `{errors:{field:message}}`, 401, 403, 404, 429.
- Local dev/tests use SQLite via Node's built-in `node:sqlite` with the same
  table/column names (ADR-002). PostgreSQL is the deployment database.

## Known gap (flagged to VM1-Orch)

Staff auth is a dev header (`x-user-id` of a seed user) because the LLD
requires staff auth but specifies no login endpoint, password column or
session mechanism. Role checks are server-side and are the contract EPIC-2
builds on; production login must replace the header before release.
