# Low-Level Design: EPIC-1 Enquiry Capture, EPIC-2 Enquiry Assignment

Follows ADR-001 to ADR-007. Stack-neutral names; implementers map them to the chosen framework.

## 1. Modules
- `users`: user records, roles, active flag.
- `enquiries`: create, list, detail, status changes.
- `assignments`: assign/unassign, history, notifications.
- `auth`: login/session, role middleware.

## 2. Data model

**users**
| column | type | notes |
|---|---|---|
| id | uuid PK | |
| name | text not null | |
| email | text unique not null | |
| role | enum(`admin`,`sales_manager`,`support_agent`) | |
| active | bool default true | |
| created_at | timestamp | |

**enquiries**
| column | type | notes |
|---|---|---|
| id | uuid PK | |
| ref | text unique | `ENQ-` + zero-padded sequence |
| product | text default 'Rezule' | |
| name | text not null | |
| email | text not null | |
| phone | text null | |
| company | text null | |
| message | text not null | max 2000 |
| status | enum(`new`,`assigned`,`in_progress`,`resolved`,`closed`) | default `new` |
| assignee_id | uuid FK users null | |
| dedupe_hash | text | hash(email+message), indexed with created_at |
| created_at / updated_at | timestamp | |

**enquiry_events** (append-only)
| column | type | notes |
|---|---|---|
| id | uuid PK | |
| enquiry_id | FK | indexed |
| type | enum(`created`,`assigned`,`reassigned`,`unassigned`,`status_changed`) | |
| actor_id | FK users null | null for the public prospect |
| from_value / to_value | text null | assignee id or status |
| at | timestamp | |

**notifications**: `id, user_id, enquiry_id, text, read bool, created_at`.

Indexes: `enquiries(status, created_at)`, `enquiries(assignee_id, status)`, `users(role, active)`.

## 3. API

| Method / path | Roles | Purpose |
|---|---|---|
| POST `/api/enquiries` | public | Create enquiry (EPIC-1) |
| GET `/api/enquiries?status=&assignee=&q=&page=` | admin, sales_manager | List |
| GET `/api/enquiries/{id}` | manager/admin; agent only if assignee | Detail + events |
| GET `/api/users?role=support_agent&active=true&q=` | admin, sales_manager | Assignee picker list (EPIC-2) |
| PUT `/api/enquiries/{id}/assignee` body `{assigneeId}` | admin, sales_manager | Assign / reassign |
| DELETE `/api/enquiries/{id}/assignee` | admin, sales_manager | Unassign |
| GET `/api/me/enquiries` | support_agent | My enquiries |
| PATCH `/api/enquiries/{id}/status` body `{status}` | assignee, manager, admin | Change status |
| GET `/api/me/notifications`, POST `/api/me/notifications/{id}/read` | any staff | Notifications |

Errors: 400 validation (field map), 401 not signed in, 403 role, 404 missing, 409 invalid state, 429 rate limit.

## 4. Key flows

**Create enquiry**
1. Reject if honeypot field filled (return 200, store nothing).
2. Rate limit per IP (e.g. 5/min).
3. Validate fields; trim; length checks.
4. If same `dedupe_hash` exists within 60 s, return existing ref.
5. In one transaction: insert enquiry (`new`), insert `created` event. Return `{ref}`.

**Assign**
1. Check role. Load enquiry; 404 if missing; 409 if status is `closed`.
2. Load assignee; require `role = support_agent` and `active = true`, else 400.
3. Transaction: update `assignee_id`, set status `assigned` if it was `new`; insert event (`assigned` or `reassigned` with from/to); insert notification for the assignee.
4. Return the updated enquiry.

**Unassign:** transaction sets `assignee_id = null`, status `new`, writes `unassigned` event.

**Status change:** allowed transitions: `assigned→in_progress→resolved→closed`; `resolved→in_progress` (reopen). Others return 409. Agents only on their own enquiries.

**Deactivate user:** set `active = false`; list of that user's open enquiries is flagged (query `assignee_id = user and status in (assigned,in_progress)`) for manager reassignment.

## 5. UI screens
1. Public enquiry form → confirmation page with reference.
2. Staff enquiry list with filters and status chips.
3. Enquiry detail: fields, history timeline, "Assign" button opening a searchable picker of support agents.
4. "My enquiries" for agents with status buttons.
5. Notification bell with unread count.

## 6. Concurrency and integrity
- Assign uses a transaction with row lock (`SELECT … FOR UPDATE` or equivalent); last write wins, both events are recorded.
- `assignee_id` is a foreign key; a single column guarantees one assignee.

## 7. Security
- Passwords hashed (argon2/bcrypt); sessions via secure cookie or token.
- Role middleware on every route; public route is only POST `/api/enquiries`.
- Output encoding on all user text; parameterised queries only.
- Logs carry enquiry ref, never name/email/phone.

## 8. Test plan
- **Unit:** validation rules, dedupe, status transition table, role checks.
- **Integration:** create → list → assign → agent sees it → status change; each failure code above.
- **Functional (UI):** form submit, picker search, assign in ≤3 clicks, agent cannot see assign control.
- **Concurrency:** two simultaneous assigns leave one assignee and two events.

## 9. Work breakdown and ownership proposal
| Step | Item | Suggested machine |
|---|---|---|
| 1 | Schema, migrations, seed users | VM2 |
| 2 | EPIC-1 API + form + list | VM2 |
| 3 | EPIC-2 API + picker + My enquiries | VM3 |
| 4 | Build, test gates, CI | VM-Build-Gates |
| 5 | Status report, integration, merges to main | VM1-Orch |
