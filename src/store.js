import { createHash, randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { SEED_USERS } from './seedUsers.js';

// SQLite store for local dev/tests (ADR-002). PostgreSQL deployments use
// migrations/001_init.sql + db/seed.sql; table and column names are identical.
const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin','sales_manager','support_agent')),
  active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS counters (name TEXT PRIMARY KEY, value INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS enquiries (
  id TEXT PRIMARY KEY, ref TEXT UNIQUE NOT NULL, product TEXT NOT NULL DEFAULT 'Rezule',
  name TEXT NOT NULL, email TEXT NOT NULL, phone TEXT, company TEXT,
  message TEXT NOT NULL CHECK (length(message) <= 2000),
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','assigned','in_progress','resolved','closed')),
  assignee_id TEXT REFERENCES users(id), dedupe_hash TEXT NOT NULL,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS enquiry_events (
  id TEXT PRIMARY KEY, enquiry_id TEXT NOT NULL REFERENCES enquiries(id),
  type TEXT NOT NULL CHECK (type IN ('created','assigned','reassigned','unassigned','status_changed')),
  actor_id TEXT REFERENCES users(id), from_value TEXT, to_value TEXT, at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
  enquiry_id TEXT NOT NULL REFERENCES enquiries(id), text TEXT NOT NULL,
  read INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS enquiries_dedupe_idx ON enquiries (dedupe_hash, created_at);
`;

export function dedupeHash(email, message) {
  return createHash('sha256').update(`${email.trim().toLowerCase()}\n${message.trim()}`).digest('hex');
}

export class Store {
  constructor(path = ':memory:') {
    this.db = new DatabaseSync(path);
    this.db.exec(SCHEMA);
    const insert = this.db.prepare(
      'INSERT OR IGNORE INTO users (id, name, email, role, active) VALUES (?, ?, ?, ?, ?)',
    );
    for (const u of SEED_USERS) insert.run(u.id, u.name, u.email, u.role, u.active);
  }

  getUser(id) {
    return this.db.prepare('SELECT * FROM users WHERE id = ?').get(id) ?? null;
  }

  findByDedupe(hash, sinceIso) {
    return (
      this.db
        .prepare('SELECT * FROM enquiries WHERE dedupe_hash = ? AND created_at >= ? ORDER BY created_at DESC LIMIT 1')
        .get(hash, sinceIso) ?? null
    );
  }

  createEnquiry({ name, email, phone, company, message }, now = new Date()) {
    const iso = now.toISOString();
    const hash = dedupeHash(email, message);
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db.prepare("INSERT INTO counters (name, value) VALUES ('enquiry_ref', 1) ON CONFLICT(name) DO UPDATE SET value = value + 1").run();
      const { value } = this.db.prepare("SELECT value FROM counters WHERE name = 'enquiry_ref'").get();
      const enquiry = {
        id: randomUUID(),
        ref: `ENQ-${String(value).padStart(6, '0')}`,
        product: 'Rezule',
        name, email, phone: phone || null, company: company || null, message,
        status: 'new', assignee_id: null, dedupe_hash: hash, created_at: iso, updated_at: iso,
      };
      this.db
        .prepare('INSERT INTO enquiries (id, ref, product, name, email, phone, company, message, status, assignee_id, dedupe_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(enquiry.id, enquiry.ref, enquiry.product, enquiry.name, enquiry.email, enquiry.phone, enquiry.company, enquiry.message, enquiry.status, enquiry.assignee_id, enquiry.dedupe_hash, enquiry.created_at, enquiry.updated_at);
      this.db
        .prepare('INSERT INTO enquiry_events (id, enquiry_id, type, actor_id, from_value, to_value, at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(randomUUID(), enquiry.id, 'created', null, null, 'new', iso);
      this.db.exec('COMMIT');
      return enquiry;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  listEnquiries({ status, assignee, from, to, q, page = 1, pageSize = 20 }) {
    const where = [];
    const params = [];
    if (status) { where.push('status = ?'); params.push(status); }
    if (assignee) { where.push('assignee_id = ?'); params.push(assignee); }
    if (from) { where.push('created_at >= ?'); params.push(from); }
    if (to) { where.push('created_at <= ?'); params.push(to); }
    if (q) { where.push('(lower(name) LIKE ? OR lower(email) LIKE ?)'); params.push(`%${q.toLowerCase()}%`, `%${q.toLowerCase()}%`); }
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const total = this.db.prepare(`SELECT COUNT(*) AS n FROM enquiries ${clause}`).get(...params).n;
    const items = this.db
      .prepare(`SELECT * FROM enquiries ${clause} ORDER BY created_at DESC, ref DESC LIMIT ? OFFSET ?`)
      .all(...params, pageSize, (page - 1) * pageSize);
    return { items, page, pageSize, total };
  }

  getEnquiry(id) {
    const enquiry = this.db.prepare('SELECT * FROM enquiries WHERE id = ? OR ref = ?').get(id, id) ?? null;
    if (!enquiry) return null;
    const events = this.db.prepare('SELECT * FROM enquiry_events WHERE enquiry_id = ? ORDER BY at, rowid').all(enquiry.id);
    return { ...enquiry, events };
  }
}
