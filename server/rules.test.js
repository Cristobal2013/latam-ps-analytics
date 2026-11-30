import { test } from 'node:test';
import assert from 'node:assert/strict';
import { projectAlerts, isOverdue, overdueDays, isOutOfHours, hoursUsedPct, hoursColor } from '../src/lib/projects.js';
import { todayStr, dayDiff } from '../src/lib/format.js';
import { summarize, summarizeBy, utilColor, attainmentColor, targetUtil, isOver100, COLOR_OK, COLOR_WARN, COLOR_BAD } from '../src/lib/utilization.js';

const today = '2026-11-30';

test('todayStr uses the local calendar date, not UTC', () => {
  // 23:30 local time on 30 Nov must stay the 30th whatever the UTC date is.
  assert.equal(todayStr(new Date(2026, 10, 30, 23, 30)), '2026-11-30');
  assert.equal(dayDiff('2026-11-01', '2026-11-30'), 29);
  assert.equal(dayDiff('2026-11-30', '2026-11-01'), -29);
});

test('a live project is never overdue, even with an old target date', () => {
  const live = { projectState: 'Active', targetGoLiveDate: '2025-01-01', finalGoLiveDate: '2025-03-01' };
  const notLive = { projectState: 'Active', targetGoLiveDate: '2026-11-01' };
  const onHold = { projectState: 'On Hold', targetGoLiveDate: '2026-11-01' };
  assert.equal(isOverdue(live, today), false);
  assert.equal(overdueDays(notLive, today), 29);
  assert.equal(isOverdue(onHold, today), false);
});

test('the Overdue KPI counts exactly the projects whose alerts say overdue', () => {
  const projects = [
    { projectState: 'Active', targetGoLiveDate: '2025-01-01', finalGoLiveDate: '2025-03-01' },
    { projectState: 'Active', targetGoLiveDate: '2026-11-01' },
    { projectState: 'Active', targetGoLiveDate: '2026-12-15' },
    { projectState: 'Closed', targetGoLiveDate: '2025-01-01' },
    { projectState: 'Active', targetGoLiveDate: '2024-06-01' },
  ];
  const kpi = projects.filter(p => isOverdue(p, today)).length;
  const alerted = projects.filter(p => projectAlerts(p, today).some(a => a.text.startsWith('Go-live overdue'))).length;
  assert.equal(kpi, 2);
  assert.equal(alerted, kpi);
});

test('out of hours includes negative remaining hours', () => {
  assert.equal(isOutOfHours({ budgetedHours: 100, contractedHoursRem: 0 }), true);
  assert.equal(isOutOfHours({ budgetedHours: 100, contractedHoursRem: -12 }), true);
  assert.equal(isOutOfHours({ budgetedHours: 100, contractedHoursRem: 3 }), false);
  assert.equal(isOutOfHours({ budgetedHours: 0, contractedHoursRem: 0 }), false);
});

test('hours colour follows the alert thresholds', () => {
  assert.equal(hoursUsedPct({ budgetedHours: 200, contractedHoursRem: 20 }), 90);
  assert.equal(hoursUsedPct({ budgetedHours: 0 }), null);
  assert.equal(hoursColor(85), '#00bcff');
  assert.equal(hoursColor(90), '#FFB800');
  assert.equal(hoursColor(100), '#F87171');
});

const entries = [
  { employee: 'A', region: 'LATAM', month: '2026-09', billableHours: 120, availableHours: 160, targetHours: 120, hours: 150 },
  { employee: 'A', region: 'LATAM', month: '2026-10', billableHours: 100, availableHours: 160, targetHours: 120, hours: 140 },
  { employee: 'B', region: 'EMEA',  month: '2026-10', billableHours: 40,  availableHours: 160, targetHours: 120, hours: 150 },
  { employee: 'C', region: 'LATAM', month: '2026-10', billableHours: 0,   availableHours: 160, targetHours: 0,   hours: 160, isNonBillableTeam: true },
];

test('utilization ignores the Non Billable Team and counts each person once', () => {
  const s = summarize(entries);
  assert.equal(s.billable, 260);
  assert.equal(s.available, 480);
  assert.equal(s.headcount, 2);
  assert.equal(s.util, (260 / 480) * 100);
  assert.equal(s.attainment, (260 / 360) * 100);
});

test('utilization is null, not 0, when there is nothing to divide by', () => {
  const s = summarize([entries[3]]);
  assert.equal(s.util, null);
  assert.equal(s.attainment, null);
  assert.equal(s.headcount, 0);
});

test('attainment is judged against 100%, not against 75%', () => {
  assert.equal(attainmentColor(76), COLOR_BAD);
  assert.equal(attainmentColor(90), COLOR_WARN);
  assert.equal(attainmentColor(100), COLOR_OK);
});

test('utilization colour follows each person\'s own target', () => {
  // A 30%-target role at 35% is on target; a 75%-target consultant at 70% is not.
  const lowTarget = summarize([{ employee: 'x', billableHours: 56, availableHours: 160, targetHours: 48 }]);
  const normal = summarize([{ employee: 'y', billableHours: 112, availableHours: 160, targetHours: 120 }]);
  assert.equal(Math.round(targetUtil(lowTarget)), 30);
  assert.equal(utilColor(lowTarget), COLOR_OK);
  assert.equal(utilColor(normal), COLOR_WARN);
  // No target in the file: fall back to 75%.
  assert.equal(utilColor(summarize([{ employee: 'z', billableHours: 120, availableHours: 160 }])), COLOR_OK);
  assert.equal(isOver100(summarize([{ employee: 'w', billableHours: 170, availableHours: 160 }])), true);
});

test('summarizeBy groups and keeps the entries of each group', () => {
  const byRegion = summarizeBy(entries, d => d.region);
  assert.deepEqual(byRegion.map(g => [g.name, g.items.length, g.headcount]), [['LATAM', 3, 1], ['EMEA', 1, 1]]);
  assert.equal(byRegion[0].util, (220 / 320) * 100);
});
