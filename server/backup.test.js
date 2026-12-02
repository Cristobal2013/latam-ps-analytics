import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp, COLLECTIONS } from './app.js';
import { createMemoryStore } from './store.js';
import { backupError, BACKUP_APP, BACKUP_VERSION } from './backup.js';
import { previousMonth, change, summariesByName } from '../src/lib/utilization.js';

const startApp = async () => {
  const store = createMemoryStore();
  const app = createApp({ store, password: 'secret', adminPassword: 'admin-secret', sessionSecret: 'test-session-secret-123' });
  const srv = app.listen(0);
  await new Promise(r => srv.once('listening', r));
  const url = `http://127.0.0.1:${srv.address().port}`;
  const login = async (password) => {
    const res = await fetch(`${url}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) });
    return res.headers.get('set-cookie').split(';')[0];
  };
  const call = (path, cookie, body) => fetch(`${url}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { cookie, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { store, srv, login, call };
};

test('backup: download, record the date, and restore it back', async () => {
  const { store, srv, login, call } = await startApp();
  try {
    await store.replaceDocs('ps_entries_v2', [{ id: '2026-10_ana', data: { employee: 'Ana', month: '2026-10', billableHours: 100 } }]);
    await store.replaceDocs('ps_projects_v1', [{ id: 'P1', data: { name: 'Project 1' } }]);
    await store.putDoc('ps_projects_history', '2026-11-30', { takenAt: 1, count: 1, projects: { P1: { name: 'Project 1' } } });
    const admin = await login('admin-secret');

    assert.deepEqual(await (await call('/api/backup/status', admin)).json(), { lastBackupAt: null, counts: null });

    const res = await call('/api/backup', admin);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-disposition'), /attachment; filename="ps-analytics-backup-\d{4}-\d{2}-\d{2}\.json"/);
    const backup = await res.json();
    assert.equal(backup.app, BACKUP_APP);
    assert.deepEqual(Object.keys(backup.collections).sort(), ['ps_entries_v2', 'ps_projects_history', 'ps_projects_v1']);

    const status = await (await call('/api/backup/status', admin)).json();
    assert.equal(status.lastBackupAt, backup.createdAt);
    assert.deepEqual(status.counts, { ps_entries_v2: 1, ps_projects_v1: 1, ps_projects_history: 1 });

    // Se borra todo y se restaura desde el archivo.
    await store.replaceDocs('ps_entries_v2', []);
    await store.replaceDocs('ps_projects_v1', [{ id: 'P9', data: { name: 'Wrong upload' } }]);
    const restore = await call('/api/backup/restore', admin, backup);
    assert.equal(restore.status, 200);
    assert.deepEqual((await restore.json()).restored, { ps_entries_v2: 1, ps_projects_v1: 1, ps_projects_history: 1 });
    assert.deepEqual(await store.getDocs('ps_entries_v2'), [{ employee: 'Ana', month: '2026-10', billableHours: 100, id: '2026-10_ana' }]);
    assert.deepEqual((await store.getDocs('ps_projects_v1')).map(d => d.id), ['P1']);
    assert.equal((await store.getDoc('ps_projects_history', '2026-11-30')).count, 1);
  } finally { srv.close(); }
});

test('backup: only the admin, and bad files are refused without touching data', async () => {
  const { store, srv, login, call } = await startApp();
  try {
    await store.replaceDocs('ps_projects_v1', [{ id: 'P1', data: { name: 'Keep me' } }]);
    const viewer = await login('secret');
    assert.equal((await call('/api/backup', viewer)).status, 403);
    assert.equal((await call('/api/backup/status', viewer)).status, 403);
    assert.equal((await call('/api/backup/restore', viewer, { app: BACKUP_APP })).status, 403);

    const admin = await login('admin-secret');
    const bad = await call('/api/backup/restore', admin, { app: 'other', version: 1, collections: {} });
    assert.equal(bad.status, 400);
    assert.deepEqual((await store.getDocs('ps_projects_v1')).map(d => d.id), ['P1']);
  } finally { srv.close(); }
});

test('backupError explains what is wrong with a file', () => {
  const ok = { app: BACKUP_APP, version: BACKUP_VERSION, collections: { ps_entries_v2: [], ps_projects_v1: [{ id: 'P1' }] } };
  assert.equal(backupError(ok, COLLECTIONS), null);
  assert.match(backupError(null, COLLECTIONS), /not a backup/);
  assert.match(backupError({ ...ok, version: 9 }, COLLECTIONS), /version/);
  assert.match(backupError({ ...ok, collections: { ps_entries_v2: [] } }, COLLECTIONS), /missing "ps_projects_v1"/);
  assert.match(backupError({ ...ok, collections: { ...ok.collections, users: [] } }, COLLECTIONS), /Unknown collections/);
  assert.match(backupError({ ...ok, collections: { ...ok.collections, ps_projects_v1: [{ name: 'x' }] } }, COLLECTIONS), /without an id/);
});

test('month comparison helpers', () => {
  assert.equal(previousMonth('2026-10'), '2026-09');
  assert.equal(previousMonth('2026-01'), '2025-12');
  assert.equal(change(110, 100), 10);
  assert.equal(change(110, null), null);
  assert.equal(change(null, 100), null);
  const prev = summariesByName([
    { employee: 'Ana', billableHours: 75, availableHours: 100, targetHours: 75 },
    { employee: 'Ana', billableHours: 25, availableHours: 100, targetHours: 75 },
    { employee: 'Bob', billableHours: 10, availableHours: 100, targetHours: 50, isNonBillableTeam: true },
  ], d => d.employee);
  assert.equal(prev.get('Ana').util, 50);
  assert.equal(prev.get('Bob').util, null); // el Non Billable Team no tiene utilización
});
