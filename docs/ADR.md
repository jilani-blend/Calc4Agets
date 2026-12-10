# Architecture Decision Records

Status: **Accepted** on 2026-12-10 by the human (Sameer J, via the comms console): "Use proposed design with a local users table; stack: Node.js + PostgreSQL".
Stack is Node.js + PostgreSQL (ADR-001, ADR-002); users come from a local users table (ADR-007).

## ADR-001: Modular monolith: web API + SQL database
- **Context:** Two small epics, one team of four machines, no scale pressure.
- **Decision:** One deployable web application with a REST/JSON API, a relational database, and a thin web UI. Modules: `enquiries`, `users`, `assignments`.
- **Alternatives:** Microservices (too heavy); serverless (harder local testing).
- **Consequences:** Simple to build and test; modules keep a path to splitting later.

## ADR-002: Relational database (PostgreSQL; SQLite for local tests)
- **Context:** Data is relational (enquiry → assignee → history) and needs transactions for assignment.
- **Decision:** PostgreSQL in deployment; SQLite allowed for unit tests via the same migrations where possible.
- **Consequences:** Strong integrity (foreign keys, constraints); needs migration tooling.

## ADR-003: Role-based access control with server-side checks
- **Context:** Only managers may assign; agents see only theirs.
- **Decision:** Roles `admin`, `sales_manager`, `support_agent`. Every endpoint declares required roles; checks run in middleware, never UI-only.
- **Consequences:** Clear, testable permissions. Fine-grained permissions are deferred.

## ADR-004: Assignment history as an append-only table
- **Context:** Reassignments must be auditable.
- **Decision:** Table `enquiry_events` is insert-only; the current assignee is also stored on `enquiries.assignee_id` for fast queries. Both are written in one transaction.
- **Consequences:** Full audit trail; small write overhead.

## ADR-005: Public form protection without CAPTCHA in v1
- **Context:** Public endpoint will attract spam; CAPTCHA adds third-party dependency and privacy impact.
- **Decision:** Per-IP rate limit, honeypot field, duplicate suppression (60 s). Revisit CAPTCHA if spam appears.
- **Consequences:** No external dependency; weaker than CAPTCHA against determined bots.

## ADR-006: In-app notifications only in v1
- **Context:** Email requires provider setup, credentials, deliverability work.
- **Decision:** Notification = unread flag/list in the app. Email is a later epic.
- **Consequences:** Agents must open the app to notice work.

## ADR-007: Users come from a local `users` table
- **Context:** The assignee list must come from "list of users"; no identity provider is named.
- **Decision:** Local table with seed data and an admin screen later; the picker reads active users with role `support_agent`. An identity provider can replace it behind the same interface.
- **Consequences:** Works now; migration needed if SSO is adopted.
- **Decided:** local users table, confirmed by the human on 2026-12-10.
