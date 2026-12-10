// Seed users, matching db/seed.sql. Dev data only; replace before production.
export const SEED_USERS = [
  { id: '11111111-1111-4111-8111-111111111111', name: 'Ada Admin', email: 'admin@example.test', role: 'admin', active: 1 },
  { id: '22222222-2222-4222-8222-222222222222', name: 'Mina Manager', email: 'manager@example.test', role: 'sales_manager', active: 1 },
  { id: '33333333-3333-4333-8333-333333333333', name: 'Sam Support', email: 'sam.support@example.test', role: 'support_agent', active: 1 },
  { id: '44444444-4444-4444-8444-444444444444', name: 'Sue Support', email: 'sue.support@example.test', role: 'support_agent', active: 1 },
];
