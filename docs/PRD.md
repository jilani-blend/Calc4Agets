# PRD: Sales Application – Enquiry Capture and Assignment

Status: Draft v0.1 · Owner: VM1-Orch · Date: 2026-12-10

## 1. Purpose
Customers who are interested in the **Rezule** product need a way to send an enquiry. Sales leads need to see those enquiries and assign each one to a customer support user, so every enquiry has one named owner.

## 2. Scope
Two epics:

| Epic | Name | Summary |
|---|---|---|
| EPIC-1 | Rezule Enquiry Capture | A public enquiry form stores each enquiry and lists them for staff. |
| EPIC-2 | Enquiry Assignment | A human picks a customer support user from the user list and assigns the enquiry. |

Out of scope (v1): payments, quotes, email/SMS sending, CRM sync, reporting dashboards, SSO.

## 3. Users
- **Prospect**: anonymous visitor who submits an enquiry.
- **Sales Manager** (human assigner): views enquiries and assigns them.
- **Customer Support Agent**: receives assigned enquiries, updates status.
- **Admin**: manages users and roles.

## 4. EPIC-1: Rezule Enquiry Capture
**Goal:** every enquiry about Rezule is captured, validated and visible to staff.

Requirements
- R1.1 Public form fields: name (required), email (required), phone (optional), company (optional), message (required, max 2000 chars), product = "Rezule" (fixed in v1).
- R1.2 Server-side validation; reject invalid email, empty required fields, oversize text.
- R1.3 Each enquiry gets a unique reference (e.g. `ENQ-000123`), status `New`, and a created timestamp.
- R1.4 The prospect sees a confirmation with the reference.
- R1.5 Staff list view: filter by status, assignee, date; search by name/email; paginated.
- R1.6 Staff detail view shows all fields and history.
- R1.7 Basic spam control: rate limit per IP and a hidden honeypot field.
- R1.8 Enquiry data is stored once; duplicate submissions within 60 s from the same email and message are ignored.

Acceptance criteria
- A valid submission creates exactly one `New` enquiry and returns a reference.
- An invalid submission returns field-level errors and stores nothing.
- Staff see the new enquiry in the list within 5 s.

## 5. EPIC-2: Enquiry Assignment
**Goal:** a human assigns each enquiry to one customer support user chosen from a list.

Requirements
- R2.1 Only users with role Sales Manager or Admin can assign.
- R2.2 The assignee picker lists active users with role Customer Support Agent (name, email); searchable.
- R2.3 Assigning sets status `Assigned`, records assignee, assigner and time.
- R2.4 Reassigning is allowed; each change is kept in history.
- R2.5 Unassigning returns status to `New`.
- R2.6 The assignee sees "My enquiries" (their assigned items only).
- R2.7 Assignee can set status: `In progress`, `Resolved`, `Closed`.
- R2.8 Deactivated users cannot be assigned; their open enquiries are flagged for reassignment.
- R2.9 The assignee gets an in-app notification (email is a later option).

Acceptance criteria
- A Sales Manager can assign an enquiry to an active support agent in at most 3 clicks.
- A Support Agent cannot see or call the assign action.
- Every assignment change appears in the enquiry history with who and when.
- Two people assigning at the same moment: last write wins and both appear in history; no enquiry has two assignees.

## 6. Non-functional
- Authentication on all staff screens; public form only for submission.
- Roles enforced on the server, not just the UI.
- P95 API response under 500 ms at 50 concurrent users.
- Personal data (name, email, phone) is not logged in plain text.
- Audit trail on assignment changes.

## 7. Assumptions to confirm
1. "Rezule" is a single product; the product field is fixed for v1.
2. A user list with roles already exists or is created in EPIC-2 (simple user table, seeded).
3. Technology stack is not yet chosen; the LLD assumes a web API plus SQL database (see ADR-001).

## 8. Risks
- Spam on the public form (mitigation R1.7).
- Unclear source of the user list (see assumption 2).
