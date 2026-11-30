import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from './app.js';
import { createMemoryStore } from './store.js';
import { HISTORY_COLLECTION, MAX_SNAPSHOTS, buildSnapshot, snapshotProjects } from './history.js';
import { compareProjects } from '../src/lib/projectChanges.js';

const startApp = async (store) => {
  let clock = Date.UTC(2026, 11, 31);
  const app = createApp({ store, password: 'secret', adminPassword: 'admin-secret', sessionSecret: 'test-session-secret-123', now: () => clock });
  const srv = app.listen(0);
  await new Promise(r => srv.once('listening', r));
  const url = `http://127.0.0.1:${srv.address().port}`;
  const login = await fetch(`${url}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: 'admin-secret' }) });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const call = (path, body) => fetch(`${url}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { cookie, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { srv, call, tick: (ms) => { clock += ms; } };
};

const upload = (call, projects, uploadedAt) => call('/api/collections/ps_projects_v1/replace', {
  docs: projects.map(p => ({ id: p.id, data: { ...p, uploadedAt } })),
});

test('each project upload keeps the previous backlog as a snapshot', async () => {
  const { srv, call } = await startApp(createMemoryStore());
  try {
    const first = Date.UTC(2026, 10, 20);
    assert.equal((await upload(call, [{ id: 'P-1', health: 'Green', contractedHoursRem: 10 }], first)).status, 200);
    assert.deepEqual(await (await call('/api/projects/history')).json(), [], 'nothing to keep on the first upload');

    await upload(call, [{ id: 'P-1', health: 'Red', contractedHoursRem: 4 }], Date.UTC(2026, 10, 27));
    const history = await (await call('/api/projects/history')).json();
    assert.deepEqual(history, [{ id: '2026-11-20', takenAt: new Date(first).toISOString(), count: 1 }], 'the list carries no project data');

    const snap = await (await call('/api/projects/history/2026-11-20')).json();
    assert.deepEqual(snap.projects['P-1'], { health: 'Green', contractedHoursRem: 10 });
    assert.equal((await call('/api/projects/history/2020-01-01')).status, 404);
  } finally { srv.close(); }
});

test('one project history across uploads, newest first', async () => {
  const { srv, call } = await startApp(createMemoryStore());
  try {
    await upload(call, [{ id: 'P-1', health: 'Green' }, { id: 'P-2', health: 'Green' }], Date.UTC(2026, 10, 6));
    await upload(call, [{ id: 'P-1', health: 'Yellow' }], Date.UTC(2026, 10, 13));
    await upload(call, [{ id: 'P-1', health: 'Red' }], Date.UTC(2026, 10, 20));
    const rows = await (await call('/api/projects/P-1/history')).json();
    assert.deepEqual(rows.map(r => [r.takenAt.slice(0, 10), r.health]), [['2026-11-13', 'Yellow'], ['2026-11-06', 'Green']]);
    assert.deepEqual(await (await call('/api/projects/P-2/history')).json().then(r => r.length), 1);
    assert.deepEqual(await (await call('/api/projects/P-9/history')).json(), []);
  } finally { srv.close(); }
});

test('several uploads on the same day keep one snapshot for that day', async () => {
  const store = createMemoryStore();
  const { srv, call } = await startApp(store);
  try {
    const day = Date.UTC(2026, 10, 30, 9);
    await upload(call, [{ id: 'P-1', health: 'Green' }], day);
    await upload(call, [{ id: 'P-1', health: 'Yellow' }], day + 3600e3);
    await upload(call, [{ id: 'P-1', health: 'Red' }], day + 7200e3);
    const snaps = await store.getDocs(HISTORY_COLLECTION);
    assert.equal(snaps.length, 1);
    assert.equal(snaps[0].projects['P-1'].health, 'Yellow', 'keeps the latest backlog of that day');
  } finally { srv.close(); }
});

test('utilization uploads do not create snapshots', async () => {
  const store = createMemoryStore();
  const { srv, call } = await startApp(store);
  try {
    await call('/api/collections/ps_entries_v2/replace', { docs: [{ id: 'a', data: { month: '2026-11' } }], where: { month: '2026-11' } });
    await call('/api/collections/ps_entries_v2/replace', { docs: [{ id: 'a', data: { month: '2026-11' } }], where: { month: '2026-11' } });
    assert.equal((await store.getDocs(HISTORY_COLLECTION)).length, 0);
  } finally { srv.close(); }
});

test('snapshots are capped and the oldest are dropped', async () => {
  const store = createMemoryStore();
  for (let i = 0; i < MAX_SNAPSHOTS + 3; i++) {
    await store.replaceDocs('ps_projects_v1', [{ id: 'P-1', data: { uploadedAt: Date.UTC(2026, 0, 1 + i) } }]);
    await snapshotProjects(store);
  }
  const ids = (await store.getDocs(HISTORY_COLLECTION)).map(s => s.id).sort();
  assert.equal(ids.length, MAX_SNAPSHOTS);
  assert.equal(ids[0], '2026-01-04');
});

test('invalid or future upload timestamps fall back to now', () => {
  const now = Date.UTC(2026, 10, 30);
  for (const uploadedAt of [1e20, 'abc', -5, Infinity, now + 10 * 864e5]) {
    assert.equal(buildSnapshot([{ id: 'P-1', uploadedAt }], now).data.takenAt, new Date(now).toISOString());
  }
});

test('a failing snapshot does not block the upload', async () => {
  const store = createMemoryStore();
  store.putDoc = async () => { throw new Error('disk full'); };
  const { srv, call } = await startApp(store);
  const original = console.error;
  console.error = () => {};
  try {
    await upload(call, [{ id: 'P-1' }], 1000);
    assert.equal((await upload(call, [{ id: 'P-2' }], 2000)).status, 200);
    assert.deepEqual((await store.getDocs('ps_projects_v1')).map(d => d.id), ['P-2']);
  } finally { console.error = original; srv.close(); }
});

test('the same backlog snapshotted twice is stored once', () => {
  const docs = [{ id: 'P-1', uploadedAt: 1000, health: 'Green', extra: 'not kept' }];
  const a = buildSnapshot(docs, 5);
  const b = buildSnapshot(docs, 9);
  assert.equal(a.id, b.id);
  assert.deepEqual(a.data.projects['P-1'], { health: 'Green' });
});

test('compareProjects reports what changed between two uploads', () => {
  const baseline = {
    'P-1': { health: 'Green', projectState: 'Active', currentPhase: 'Build', targetGoLiveDate: '2026-12-01', budgetedHours: 100, contractedHoursRem: 50 },
    'P-2': { health: 'Red', projectState: 'On Hold', currentPhase: 'Test', targetGoLiveDate: '2026-12-01' },
    'P-3': { health: 'Green', accountName: 'Gone Co' },
  };
  const current = [
    { id: 'P-1', health: 'Red', projectState: 'Active', currentPhase: 'Test', targetGoLiveDate: '2027-01-10', budgetedHours: 100, contractedHoursRem: 38, isEscalated: true },
    { id: 'P-2', health: 'Yellow', projectState: 'Active', currentPhase: 'Test', targetGoLiveDate: '2026-12-01', finalGoLiveDate: '2026-11-25' },
    { id: 'P-4', health: 'Green' },
  ];
  const c = compareProjects(current, baseline);
  assert.deepEqual(c.added.map(x => x.p.id), ['P-4']);
  assert.deepEqual(c.removed.map(x => x.p.id), ['P-3']);
  assert.equal(c.removed[0].p.accountName, 'Gone Co');
  assert.deepEqual(c.healthWorse.map(x => [x.p.id, x.from, x.to]), [['P-1', 'Green', 'Red']]);
  assert.deepEqual(c.healthBetter.map(x => [x.p.id, x.from, x.to]), [['P-2', 'Red', 'Yellow']]);
  assert.deepEqual(c.stateChanged.map(x => [x.p.id, x.to]), [['P-2', 'Active']]);
  assert.deepEqual(c.phaseChanged.map(x => [x.p.id, x.from, x.to]), [['P-1', 'Build', 'Test']]);
  assert.deepEqual(c.goLiveMoved.map(x => [x.p.id, x.days]), [['P-1', 40]]);
  assert.deepEqual(c.wentLive.map(x => x.p.id), ['P-2']);
  assert.deepEqual(c.newlyEscalated.map(x => x.p.id), ['P-1']);
  assert.equal(c.totalHoursBurned, 12);
});

test('go-lives older than the baseline upload are not reported as new', () => {
  const c = compareProjects(
    [{ id: 'P-1', finalGoLiveDate: '2022-09-08' }, { id: 'P-2', finalGoLiveDate: '2026-11-25' }],
    { 'P-1': {}, 'P-2': {} },
    '2026-11-20',
  );
  assert.deepEqual(c.wentLive.map(x => x.p.id), ['P-2']);
});

test('a budget change is not counted as hours burned', () => {
  const c = compareProjects(
    [{ id: 'P-1', budgetedHours: 80, contractedHoursRem: 10 }],
    { 'P-1': { budgetedHours: 100, contractedHoursRem: 50 } },
  );
  assert.equal(c.totalHoursBurned, 0);
});
