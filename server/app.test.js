import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from './app.js';
import { createMemoryStore } from './store.js';
import { buildDataContext, buildGeminiContents } from './assistant.js';

let server, base, store, geminiCalls;

const fakeGemini = async (url, init) => {
  geminiCalls.push({ url, body: JSON.parse(init.body) });
  return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: 'respuesta' }] } }] }) };
};

before(async () => {
  store = createMemoryStore();
  geminiCalls = [];
  const app = createApp({ store, password: 'secret', adminPassword: 'admin-secret', sessionSecret: 'test-session-secret-123', geminiKey: 'gk', fetchImpl: fakeGemini });
  server = app.listen(0);
  await new Promise(r => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());

const login = async (password = 'admin-secret') => {
  const res = await fetch(`${base}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) });
  return res.headers.get('set-cookie').split(';')[0];
};

const call = (path, cookie, body) => fetch(`${base}${path}`, {
  method: body ? 'POST' : 'GET',
  headers: { ...(cookie ? { cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
  body: body ? JSON.stringify(body) : undefined,
});

test('rejects a wrong password and blocks data without a session', async () => {
  const bad = await fetch(`${base}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: 'nope' }) });
  assert.equal(bad.status, 401);
  assert.equal((await call('/api/collections/ps_entries_v2')).status, 401);
  assert.deepEqual(await (await call('/api/session')).json(), { authenticated: false });
});

test('a session cookie unlocks the data', async () => {
  const cookie = await login();
  assert.deepEqual(await (await call('/api/session', cookie)).json(), { authenticated: true, role: 'admin' });
  assert.equal((await call('/api/collections/ps_entries_v2', cookie)).status, 200);
});

test('viewers can read but only the admin can upload', async () => {
  const viewer = await login('secret');
  assert.deepEqual(await (await call('/api/session', viewer)).json(), { authenticated: true, role: 'viewer' });
  assert.equal((await call('/api/collections/ps_projects_v1', viewer)).status, 200);
  assert.equal((await call('/api/projects/history', viewer)).status, 200);
  for (const name of ['ps_entries_v2', 'ps_projects_v1']) {
    const res = await call(`/api/collections/${name}/replace`, viewer, { docs: [] });
    assert.equal(res.status, 403);
  }
  const admin = await login();
  assert.equal((await call('/api/collections/ps_projects_v1/replace', admin, { docs: [] })).status, 200);
});

test('a viewer cannot turn their token into an admin one', async () => {
  const viewer = await login('secret');
  const forged = viewer.replace('.viewer.', '.admin.');
  assert.notEqual(forged, viewer);
  assert.deepEqual(await (await call('/api/session', forged)).json(), { authenticated: false });
  assert.equal((await call('/api/collections/ps_entries_v2/replace', forged, { docs: [] })).status, 401);
});

test('without ADMIN_PASSWORD nobody can upload, and it must differ from APP_PASSWORD', async () => {
  assert.throws(() => createApp({ store: createMemoryStore(), password: 'same', adminPassword: 'same', sessionSecret: 'test-session-secret-123' }), /different/);
  const { srv, url } = await startApp({});
  try {
    const res = await postLogin(url, 'secret');
    assert.deepEqual(await res.json(), { authenticated: true, role: 'viewer' });
    const cookie = res.headers.get('set-cookie').split(';')[0];
    const up = await fetch(`${url}/api/collections/ps_entries_v2/replace`, {
      method: 'POST', headers: { cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ docs: [] }),
    });
    assert.equal(up.status, 403);
  } finally { srv.close(); }
});

const startApp = async (opts) => {
  const app = createApp({ store: createMemoryStore(), password: 'secret', sessionSecret: 'test-session-secret-123', ...opts });
  const srv = app.listen(0);
  await new Promise(r => srv.once('listening', r));
  return { srv, url: `http://127.0.0.1:${srv.address().port}` };
};
const postLogin = (url, password) => fetch(`${url}/api/login`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }),
});

test('refuses to start without a strong session secret', () => {
  assert.throws(() => createApp({ store: createMemoryStore(), password: 'secret' }), /SESSION_SECRET/);
  assert.throws(() => createApp({ store: createMemoryStore(), password: 'secret', sessionSecret: 'short' }), /SESSION_SECRET/);
});

test('each login gets a different token, forged or expired tokens are rejected', async () => {
  let clock = 1_000_000;
  const { srv, url } = await startApp({ now: () => clock });
  try {
    const a = (await postLogin(url, 'secret')).headers.get('set-cookie').split(';')[0];
    const b = (await postLogin(url, 'secret')).headers.get('set-cookie').split(';')[0];
    assert.notEqual(a, b);
    const session = (cookie) => fetch(`${url}/api/session`, { headers: { cookie } }).then(r => r.json());
    assert.deepEqual(await session(a), { authenticated: true, role: 'viewer' });
    assert.deepEqual(await session(a.replace(/.$/, c => (c === '0' ? '1' : '0'))), { authenticated: false });
    clock += 8 * 24 * 60 * 60 * 1000;
    assert.deepEqual(await session(a), { authenticated: false });
  } finally { srv.close(); }
});

test('blocks login after 10 failed attempts', async () => {
  const { srv, url } = await startApp({});
  try {
    for (let i = 0; i < 10; i++) assert.equal((await postLogin(url, 'nope')).status, 401);
    assert.equal((await postLogin(url, 'nope')).status, 429);
    assert.equal((await postLogin(url, 'secret')).status, 429);
  } finally { srv.close(); }
});

test('replacing a month keeps the other months', async () => {
  const cookie = await login();
  const doc = (id, month) => ({ id, data: { employee: id, month } });
  await call('/api/collections/ps_entries_v2/replace', cookie, { docs: [doc('a', '2026-01'), doc('b', '2026-02')] });
  await call('/api/collections/ps_entries_v2/replace', cookie, { docs: [doc('c', '2026-02')], where: { month: '2026-02' } });
  const ids = (await (await call('/api/collections/ps_entries_v2', cookie)).json()).map(d => d.id).sort();
  assert.deepEqual(ids, ['a', 'c']);
});

test('rejects unknown collections and malformed filters', async () => {
  const cookie = await login();
  assert.equal((await call('/api/collections/ps_billing_v1', cookie)).status, 404);
  const bad = await call('/api/collections/ps_entries_v2/replace', cookie, { docs: [], where: { employee: 'x' } });
  assert.equal(bad.status, 400);
});

test('the assistant sends the data context to Gemini with the server key', async () => {
  const cookie = await login();
  const res = await call('/api/assistant', cookie, { messages: [{ role: 'user', content: 'hola' }], context: 'utilization' });
  assert.deepEqual(await res.json(), { answer: 'respuesta' });
  const last = geminiCalls.at(-1);
  assert.match(last.url, /key=gk$/);
  assert.match(last.body.contents[0].parts[0].text, /## UTILIZATION DATA/);
  assert.match(last.body.contents[0].parts[0].text, /Pregunta: hola/);
});

test('data context leaves non-billable team out of utilization and flags overdue projects', () => {
  const hours = [
    { employee: 'Ana', month: '2026-01', region: 'LATAM', manager: 'M', billableHours: 80, availableHours: 100 },
    { employee: 'Bob', month: '2026-01', region: 'LATAM', manager: 'M', billableHours: 0, availableHours: 100, isNonBillableTeam: true },
  ];
  const projects = [{ accountName: 'Acme', projectName: 'P1', targetGoLiveDate: '2026-01-01' }];
  const ctx = buildDataContext('all', hours, projects, '2026-02-01');
  assert.match(ctx, /Utilización global: 80\.0%/);
  assert.doesNotMatch(ctx, /Bob/);
  assert.match(ctx, /\[VENCIDO\]/);
});

test('only the first user turn carries the data context', () => {
  const contents = buildGeminiContents([
    { role: 'user', content: 'q1' }, { role: 'assistant', content: 'a1' }, { role: 'user', content: 'q2' },
  ], 'CTX');
  assert.match(contents[0].parts[0].text, /CTX/);
  assert.equal(contents[1].role, 'model');
  assert.doesNotMatch(contents[2].parts[0].text, /CTX/);
});

test('utilization can be read without the weekly detail', async () => {
  const cookie = await login();
  await call('/api/collections/ps_entries_v2/replace', cookie, {
    docs: [{ id: '2030-01_ana', data: { employee: 'Ana', month: '2030-01', billableHours: 10, weeks: { '2029-12-31': { b: 10, t: 10, cat: {} } } } }],
    where: { month: '2030-01' },
  });
  const light = await (await call('/api/collections/ps_entries_v2?without=weeks', cookie)).json();
  const ana = light.find(d => d.id === '2030-01_ana');
  assert.equal(ana.billableHours, 10);
  assert.equal(ana.weeks, undefined);
  const full = await (await call('/api/collections/ps_entries_v2', cookie)).json();
  assert.ok(full.find(d => d.id === '2030-01_ana').weeks);
  assert.equal((await call('/api/collections/ps_entries_v2?without=employee', cookie)).status, 400);
});
