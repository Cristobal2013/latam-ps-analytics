import { test } from 'node:test';
import assert from 'node:assert/strict';
import { projectAlerts } from '../src/lib/projects.js';

const today = '2026-11-30';
const texts = (p) => projectAlerts(p, today).map(a => `${a.level}: ${a.text}`);

test('a project live for months that is still Active raises alerts', () => {
  const alerts = texts({
    projectState: 'Active', health: 'Green', currentPhase: 'Post-Production',
    targetGoLiveDate: '2025-11-01', finalGoLiveDate: '2026-01-19', budgetedHours: 120, contractedHoursRem: 0,
  });
  assert.deepEqual(alerts, [
    'red: Live since 2026-01-19 (315 days) and still Active: close it or move it to support',
    'amber: No contracted hours left and still Active',
  ]);
});

test('a recent go-live is fine, but a pre-live phase is flagged', () => {
  assert.deepEqual(texts({ projectState: 'Active', currentPhase: 'Post-Production', finalGoLiveDate: '2026-11-20', budgetedHours: 10, contractedHoursRem: 2 }), []);
  assert.deepEqual(texts({ projectState: 'Active', currentPhase: 'Test', finalGoLiveDate: '2026-11-20' }), [
    'amber: Has a go-live date but the phase still says Test',
  ]);
});

test('projects not live yet keep the overdue and hours alerts', () => {
  const alerts = texts({ projectState: 'Active', health: 'Green', targetGoLiveDate: '2026-11-01', budgetedHours: 100, contractedHoursRem: 5 });
  assert.deepEqual(alerts, [
    'amber: Go-live overdue by 29 days (target 2026-11-01)',
    'amber: Health is Green but the go-live date has passed',
    'amber: 95% of budgeted hours used and not live yet',
  ]);
});
