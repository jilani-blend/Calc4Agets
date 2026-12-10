import { createServer } from 'node:http';
import { dedupeHash, Store } from './store.js';
import { validateEnquiry } from './validation.js';

const json = (res, status, body) => {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
};

async function readJson(req) {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 100_000) throw new Error('too large');
  }
  return raw ? JSON.parse(raw) : {};
}

const FORM_PAGE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Rezule enquiry</title></head>
<body>
<h1>Ask about Rezule</h1>
<form id="f">
  <label>Name * <input name="name" required></label><br>
  <label>Email * <input name="email" type="email" required></label><br>
  <label>Phone <input name="phone"></label><br>
  <label>Company <input name="company"></label><br>
  <label>Message * <textarea name="message" maxlength="2000" required></textarea></label><br>
  <input name="website" type="text" tabindex="-1" autocomplete="off" style="display:none" aria-hidden="true">
  <p>Product: Rezule</p>
  <button type="submit">Send enquiry</button>
</form>
<p id="out" role="status"></p>
<p><a href="/staff">Staff list</a></p>
<script>
document.getElementById('f').addEventListener('submit', async (e) => {
  e.preventDefault();
  const body = Object.fromEntries(new FormData(e.target).entries());
  const res = await fetch('/api/enquiries', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  document.getElementById('out').textContent = res.ok
    ? (data.ref ? 'Thank you. Your reference is ' + data.ref : 'Thank you.')
    : 'Please check: ' + Object.values(data.errors || {}).join(' ');
});
</script>
</body></html>`;

const STAFF_PAGE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Staff enquiries</title></head>
<body>
<h1>Enquiries</h1>
<label>Your user id <input id="uid" size="40" placeholder="seed user id"></label>
<label>Status <input id="status" size="12" placeholder="new"></label>
<label>Search <input id="q" placeholder="name or email"></label>
<button id="load">Load</button>
<ul id="list"></ul>
<script>
document.getElementById('load').addEventListener('click', async () => {
  const params = new URLSearchParams();
  if (status.value) params.set('status', status.value);
  if (q.value) params.set('q', q.value);
  const res = await fetch('/api/enquiries?' + params, { headers: { 'x-user-id': uid.value } });
  const data = await res.json().catch(() => ({}));
  list.innerHTML = res.ok
    ? data.items.map((i) => '<li>' + i.ref + ' - ' + i.name + ' (' + i.status + ')</li>').join('')
    : '<li>Error ' + res.status + '</li>';
});
</script>
</body></html>`;

// Dev auth only: staff calls carry x-user-id of a seeded user. Production
// login/session is not specified in the LLD yet (flagged to VM1-Orch);
// role checks here are the server-side contract EPIC-2 builds on.
export function createApp({ store = new Store(), now = () => new Date(), rateLimit = 5, rateWindowMs = 60_000 } = {}) {
  const hits = new Map(); // ip -> timestamps (ms)

  function limited(ip, atMs) {
    const recent = (hits.get(ip) ?? []).filter((t) => atMs - t < rateWindowMs);
    recent.push(atMs);
    hits.set(ip, recent);
    return recent.length > rateLimit;
  }

  function staffUser(req) {
    const id = req.headers['x-user-id'];
    return typeof id === 'string' ? store.getUser(id) : null;
  }

  async function handler(req, res) {
    const url = new URL(req.url, 'http://localhost');
    try {
      if (req.method === 'GET' && url.pathname === '/') {
        res.writeHead(200, { 'content-type': 'text/html' });
        return res.end(FORM_PAGE);
      }
      if (req.method === 'GET' && url.pathname === '/staff') {
        res.writeHead(200, { 'content-type': 'text/html' });
        return res.end(STAFF_PAGE);
      }

      if (req.method === 'POST' && url.pathname === '/api/enquiries') {
        const at = now();
        if (limited(req.socket.remoteAddress ?? 'unknown', at.getTime())) {
          return json(res, 429, { errors: { rate: 'Too many submissions. Please try again later.' } });
        }
        let input;
        try {
          input = await readJson(req);
        } catch {
          return json(res, 400, { errors: { body: 'Request body must be valid JSON.' } });
        }
        const { errors, value } = validateEnquiry(input);
        if (value?.website) return json(res, 200, { ok: true }); // honeypot: accept, store nothing
        if (errors) return json(res, 400, { errors });
        const existing = store.findByDedupe(dedupeHash(value.email, value.message), new Date(at.getTime() - 60_000).toISOString());
        if (existing) return json(res, 200, { ref: existing.ref, duplicate: true });
        const enquiry = store.createEnquiry(value, at);
        return json(res, 201, { ref: enquiry.ref });
      }

      const detail = url.pathname.match(/^\/api\/enquiries\/([^/]+)$/);
      if (req.method === 'GET' && (url.pathname === '/api/enquiries' || detail)) {
        const user = staffUser(req);
        if (!user) return json(res, 401, { errors: { auth: 'Sign in required.' } });
        const manager = user.role === 'admin' || user.role === 'sales_manager';
        if (!detail) {
          if (!manager) return json(res, 403, { errors: { role: 'Managers and admins only.' } });
          const page = Math.max(1, Number(url.searchParams.get('page')) || 1);
          const pageSize = Math.min(100, Math.max(1, Number(url.searchParams.get('pageSize')) || 20));
          return json(res, 200, store.listEnquiries({
            status: url.searchParams.get('status') || undefined,
            assignee: url.searchParams.get('assignee') || undefined,
            from: url.searchParams.get('from') || undefined,
            to: url.searchParams.get('to') || undefined,
            q: url.searchParams.get('q') || undefined,
            page, pageSize,
          }));
        }
        const enquiry = store.getEnquiry(decodeURIComponent(detail[1]));
        if (!enquiry) return json(res, 404, { errors: { enquiry: 'Enquiry not found.' } });
        if (!manager && enquiry.assignee_id !== user.id) {
          return json(res, 403, { errors: { role: 'You can only view enquiries assigned to you.' } });
        }
        return json(res, 200, enquiry);
      }

      return json(res, 404, { errors: { route: 'Not found.' } });
    } catch {
      return json(res, 500, { errors: { server: 'Unexpected error.' } });
    }
  }

  return createServer(handler);
}
