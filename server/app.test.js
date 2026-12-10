import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from './app.js';
import { createMemoryStore } from './store.js';
import { buildDataContext, buildRequest, createClaudeAssistant, MODEL } from './assistant.js';

let server, base, store, claudeCalls;

// Cliente falso de @anthropic-ai/sdk: guarda la petición y responde con un bloque de thinking y uno de texto.
const fakeClaude = (response = { stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: 'respuesta' }] }) => ({
  messages: { create: async (req) => { claudeCalls.push(req); return response; } },
});

before(async () => {
  store = createMemoryStore();
  claudeCalls = [];
  const app = createApp({ store, password: 'secret', adminPassword: 'admin-secret', sessionSecret: 'test-session-secret-123', assistant: createClaudeAssistant(fakeClaude()) });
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

test('the assistant sends the data context to Claude as a cached system block', async () => {
  const cookie = await login();
  const res = await call('/api/assistant', cookie, { messages: [{ role: 'user', content: 'hola' }], context: 'utilization' });
  assert.deepEqual(await res.json(), { answer: 'respuesta' });
  const req = claudeCalls.at(-1);
  assert.equal(req.model, MODEL);
  assert.match(req.system[1].text, /## UTILIZACIÓN/);
  assert.deepEqual(req.system[1].cache_control, { type: 'ephemeral' });
  assert.deepEqual(req.messages, [{ role: 'user', content: 'hola' }]);
});

test('the assistant reports when Claude is not configured', async () => {
  const app = createApp({ store, password: 'secret', sessionSecret: 'test-session-secret-123' });
  const other = app.listen(0);
  await new Promise(r => other.once('listening', r));
  const url = `http://127.0.0.1:${other.address().port}`;
  const login2 = await fetch(`${url}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: 'secret' }) });
  const cookie = login2.headers.get('set-cookie').split(';')[0];
  const res = await fetch(`${url}/api/assistant`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: JSON.stringify({ messages: [{ role: 'user', content: 'hola' }] }) });
  other.close();
  assert.equal(res.status, 503);
});

test('data context has attainment, uses the latest month and lists the non-billable team apart', () => {
  const hours = [
    { employee: 'Perez, Ana', month: '2026-09', region: 'Chile', manager: 'M', billableHours: 60, availableHours: 100, targetHours: 75 },
    { employee: 'Perez, Ana', month: '2026-10', region: 'Chile', manager: 'M', billableHours: 90, availableHours: 100, targetHours: 75, hours: 140, nbTimeOff: 16 },
    { employee: 'Soto, Bob', month: '2026-10', region: 'Chile', manager: 'M', billableHours: 0, availableHours: 100, hours: 120, isNonBillableTeam: true, nbTraining: 40 },
  ];
  const ctx = buildDataContext('utilization', hours, [], '2026-11-05');
  assert.match(ctx, /Último mes: 2026-10/);
  assert.match(ctx, /- 2026-10 \| 90\.0% util \| 120\.0% attain \| meta util 75\.0%/);
  assert.match(ctx, /Perez, Ana \| 2026-10 .*Time-Off 16h/);
  const [team, nonBillable] = ctx.split('### NON BILLABLE TEAM');
  assert.doesNotMatch(team, /Soto, Bob/);
  assert.match(nonBillable, /Soto, Bob \| 2026-10 .*Training 40h/);
});

test('older months go as a compact trend and the detail shrinks when the context is too long', () => {
  const months = ['2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10'];
  const hours = months.map(month => ({ employee: 'Perez, Ana', month, region: 'Chile', manager: 'M', billableHours: 80, availableHours: 100, targetHours: 75 }));
  const full = buildDataContext('utilization', hours, [], '2026-11-05');
  assert.match(full, /DETALLE POR PERSONA, MESES 2026-08, 2026-09, 2026-10 /);
  assert.match(full, /- Perez, Ana: 2026-05 80\/107 · 2026-06 80\/107 · 2026-07 80\/107/);
  const short = buildDataContext('utilization', hours, [], '2026-11-05', full.length - 1);
  assert.match(short, /DETALLE POR PERSONA, MESES 2026-09, 2026-10 /);
  assert.ok(short.length < full.length);
});

test('only active projects without a final go-live are overdue, and people roles are included', () => {
  const projects = [
    { accountName: 'Acme', projectName: 'P1', projectState: 'Active', targetGoLiveDate: '2026-01-01', technicalResource: 'Ana Perez', budgetedHours: 100, contractedHoursRem: 25 },
    { accountName: 'Beta', projectName: 'P2', projectState: 'Closed', targetGoLiveDate: '2026-01-01' },
    { accountName: 'Gama', projectName: 'P3', projectState: 'Active', targetGoLiveDate: '2026-01-01', finalGoLiveDate: '2026-01-10' },
  ];
  const ctx = buildDataContext('projects', [], projects, '2026-02-01');
  const line = (name) => ctx.split('\n').find(l => l.includes(`| ${name} |`));
  assert.match(line('P1'), /Go-live overdue by 31 days/);
  assert.match(line('P1'), /SAP TC: Ana Perez/);
  assert.match(line('P1'), /75\.0%/);
  assert.doesNotMatch(line('P2'), /overdue/);
  assert.doesNotMatch(line('P3'), /overdue/);
  assert.match(ctx, /Por estado: Active 2, Closed 1/);
});

test('the request keeps the chat roles and the assistant handles refusals and cut answers', async () => {
  const req = buildRequest([{ role: 'user', content: 'q1' }, { role: 'assistant', content: 'a1' }, { role: 'user', content: 'q2' }], 'CTX');
  assert.deepEqual(req.messages.map(m => m.role), ['user', 'assistant', 'user']);
  assert.match(req.system[1].text, /CTX/);
  assert.equal(req.temperature, undefined);

  const refused = createClaudeAssistant(fakeClaude({ stop_reason: 'refusal', content: [] }));
  assert.match(await refused.ask({ messages: [{ role: 'user', content: 'x' }], dataContext: '' }), /no respondió/);
  const cut = createClaudeAssistant(fakeClaude({ stop_reason: 'max_tokens', content: [{ type: 'text', text: 'parte' }] }));
  assert.match(await cut.ask({ messages: [{ role: 'user', content: 'x' }], dataContext: '' }), /^parte\n\n\(La respuesta quedó cortada/);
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
