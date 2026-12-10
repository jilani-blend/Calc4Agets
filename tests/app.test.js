import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../src/app.js';
import { SEED_USERS } from '../src/seedUsers.js';

const [admin, manager, agent] = SEED_USERS;
const valid = { name: 'Pat Prospect', email: 'pat@example.com', message: 'Please send Rezule pricing.' };

async function start(options) {
  const server = createApp(options);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { server, base: `http://127.0.0.1:${server.address().port}` };
}

async function post(base, body) {
  const res = await fetch(`${base}/api/enquiries`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { res, data: await res.json() };
}

async function list(base, user, query = '') {
  const res = await fetch(`${base}/api/enquiries${query}`, {
    headers: user ? { 'x-user-id': user.id } : {},
  });
  return { res, data: await res.json() };
}

test('valid submission creates one New enquiry and returns a reference', async (t) => {
  const { server, base } = await start();
  t.after(() => server.close());
  const { res, data } = await post(base, valid);
  assert.equal(res.status, 201);
  assert.equal(data.ref, 'ENQ-000001');
  const { data: listed } = await list(base, manager);
  assert.equal(listed.total, 1);
  assert.equal(listed.items[0].status, 'new');
  assert.equal(listed.items[0].product, 'Rezule');
});

test('invalid submission returns field errors and stores nothing', async (t) => {
  const { server, base } = await start();
  t.after(() => server.close());
  const { res, data } = await post(base, { name: '', email: 'not-an-email', message: '' });
  assert.equal(res.status, 400);
  assert.ok(data.errors.name && data.errors.email && data.errors.message);
  const { data: listed } = await list(base, manager);
  assert.equal(listed.total, 0);
});

test('oversize message is rejected', async (t) => {
  const { server, base } = await start();
  t.after(() => server.close());
  const { res, data } = await post(base, { ...valid, message: 'x'.repeat(2001) });
  assert.equal(res.status, 400);
  assert.ok(data.errors.message);
});

test('honeypot submission is accepted but stores nothing', async (t) => {
  const { server, base } = await start();
  t.after(() => server.close());
  const { res } = await post(base, { ...valid, website: 'http://spam.example' });
  assert.equal(res.status, 200);
  const { data: listed } = await list(base, manager);
  assert.equal(listed.total, 0);
});

test('duplicate email+message within 60s returns existing ref, one record', async (t) => {
  const { server, base } = await start();
  t.after(() => server.close());
  const first = await post(base, valid);
  const second = await post(base, valid);
  assert.equal(second.res.status, 200);
  assert.equal(second.data.ref, first.data.ref);
  assert.equal(second.data.duplicate, true);
  const { data: listed } = await list(base, manager);
  assert.equal(listed.total, 1);
});

test('rate limit returns 429 after 5 submissions per minute', async (t) => {
  const { server, base } = await start();
  t.after(() => server.close());
  for (let i = 0; i < 5; i++) {
    const { res } = await post(base, { ...valid, email: `u${i}@example.com`, message: `msg ${i}` });
    assert.equal(res.status, 201);
  }
  const { res } = await post(base, { ...valid, email: 'u6@example.com', message: 'msg 6' });
  assert.equal(res.status, 429);
});

test('staff list needs auth and manager role; search and filters work', async (t) => {
  const { server, base } = await start();
  t.after(() => server.close());
  await post(base, valid);
  assert.equal((await list(base, null)).res.status, 401);
  assert.equal((await list(base, agent)).res.status, 403);
  assert.equal((await list(base, admin)).res.status, 200);
  const found = await list(base, manager, '?q=pat@');
  assert.equal(found.data.total, 1);
  const none = await list(base, manager, '?status=closed');
  assert.equal(none.data.total, 0);
});

test('detail shows fields and created event; rules for agent and missing id', async (t) => {
  const { server, base } = await start();
  t.after(() => server.close());
  const { data } = await post(base, valid);
  const { data: listed } = await list(base, manager);
  const id = listed.items[0].id;
  const detail = await fetch(`${base}/api/enquiries/${id}`, { headers: { 'x-user-id': manager.id } });
  assert.equal(detail.status, 200);
  const body = await detail.json();
  assert.equal(body.ref, data.ref);
  assert.equal(body.events.length, 1);
  assert.equal(body.events[0].type, 'created');
  const asAgent = await fetch(`${base}/api/enquiries/${id}`, { headers: { 'x-user-id': agent.id } });
  assert.equal(asAgent.status, 403);
  const missing = await fetch(`${base}/api/enquiries/nope`, { headers: { 'x-user-id': manager.id } });
  assert.equal(missing.status, 404);
});

test('public form and staff pages are served', async (t) => {
  const { server, base } = await start();
  t.after(() => server.close());
  const form = await fetch(`${base}/`);
  assert.equal(form.status, 200);
  assert.match(await form.text(), /Ask about Rezule/);
  const staff = await fetch(`${base}/staff`);
  assert.equal(staff.status, 200);
});
