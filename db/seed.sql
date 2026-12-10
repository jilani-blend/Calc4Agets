-- Seed users (LLD step 1). Dev data only; replace before production.
-- Ids are fixed so local tests and the dev auth header (x-user-id) can use them.
INSERT INTO users (id, name, email, role, active) VALUES
  ('11111111-1111-4111-8111-111111111111', 'Ada Admin', 'admin@example.test', 'admin', true),
  ('22222222-2222-4222-8222-222222222222', 'Mina Manager', 'manager@example.test', 'sales_manager', true),
  ('33333333-3333-4333-8333-333333333333', 'Sam Support', 'sam.support@example.test', 'support_agent', true),
  ('44444444-4444-4444-8444-444444444444', 'Sue Support', 'sue.support@example.test', 'support_agent', true)
ON CONFLICT (email) DO NOTHING;
