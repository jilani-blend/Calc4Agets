-- EPIC-1/EPIC-2 schema (LLD section 2). PostgreSQL.
-- Apply: psql "$DATABASE_URL" -f migrations/001_init.sql -f db/seed.sql
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TYPE user_role AS ENUM ('admin', 'sales_manager', 'support_agent');
CREATE TYPE enquiry_status AS ENUM ('new', 'assigned', 'in_progress', 'resolved', 'closed');
CREATE TYPE enquiry_event_type AS ENUM ('created', 'assigned', 'reassigned', 'unassigned', 'status_changed');

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text UNIQUE NOT NULL,
  role user_role NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Backs the ENQ-000123 reference so concurrent inserts cannot collide.
CREATE SEQUENCE enquiry_ref_seq START 1;

CREATE TABLE enquiries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ref text UNIQUE NOT NULL DEFAULT ('ENQ-' || lpad(nextval('enquiry_ref_seq')::text, 6, '0')),
  product text NOT NULL DEFAULT 'Rezule' CHECK (product = 'Rezule'),
  name text NOT NULL,
  email text NOT NULL,
  phone text,
  company text,
  message text NOT NULL CHECK (char_length(message) <= 2000),
  status enquiry_status NOT NULL DEFAULT 'new',
  assignee_id uuid REFERENCES users (id),
  dedupe_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE enquiry_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  enquiry_id uuid NOT NULL REFERENCES enquiries (id),
  type enquiry_event_type NOT NULL,
  actor_id uuid REFERENCES users (id),
  from_value text,
  to_value text,
  at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users (id),
  enquiry_id uuid NOT NULL REFERENCES enquiries (id),
  text text NOT NULL,
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX enquiries_status_created_idx ON enquiries (status, created_at);
CREATE INDEX enquiries_assignee_status_idx ON enquiries (assignee_id, status);
CREATE INDEX enquiries_dedupe_idx ON enquiries (dedupe_hash, created_at);
CREATE INDEX enquiry_events_enquiry_idx ON enquiry_events (enquiry_id, at);
CREATE INDEX users_role_active_idx ON users (role, active);
