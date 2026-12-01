import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { parseNumber, normalize } from '../src/lib/parsers/common.js';
import { parseProjectsWorkbook } from '../src/lib/parsers/projectsWorkbook.js';
import { parseUtilizationWorkbook } from '../src/lib/parsers/utilizationWorkbook.js';
import { utilizationUploadChecks, projectUploadChecks } from '../src/lib/uploadChecks.js';

const book = (sheets) => {
  const wb = XLSX.utils.book_new();
  for (const [name, aoa] of Object.entries(sheets)) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), name);
  return new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }));
};

test('parseNumber reads thousands and decimal separators', () => {
  assert.equal(parseNumber(1234.5), 1234.5);
  assert.equal(parseNumber('1,234.5'), 1234.5);
  assert.equal(parseNumber('1.234,5'), 1234.5);
  assert.equal(parseNumber('12,5'), 12.5);
  assert.equal(parseNumber('1,234'), 1234);
  assert.equal(parseNumber('$ 1,200,000'), 1200000);
  assert.equal(parseNumber(''), 0);
  assert.equal(parseNumber(null), 0);
  assert.equal(normalize('Resume Date (Estimate)'), 'resumedateestimate');
});

const PROJECT_HEADER = ['Project ID', 'Account Name', 'Project State', 'Health', 'Target Go-Live Date', 'Final Go-Live Date',
  'Budgeted Hours', 'Contracted Hours Remaining', 'Project Owner', 'Is Project Escalated', 'Cloud Solution Consultant'];

test('the Salesforce export is read with text dates and booleans', () => {
  const bytes = book({ 'PS Backlog': [
    PROJECT_HEADER,
    ['P-1', 'ACME', 'Active', 'Green', '11/3/2026', '', 100, 20, 'Ana', 'true', 'Luis'],
    ['P-2', 'Beta', 'On Hold', 'Red', '2026-01-15', '1/20/2026', 50, -5, 'Bo', 'false', ''],
    [null, 'no id row is skipped'],
  ] });
  const { docs, warnings } = parseProjectsWorkbook(bytes, 42);
  assert.equal(docs.size, 2);
  const p1 = docs.get('P-1');
  assert.equal(p1.targetGoLiveDate, '2026-11-03');
  assert.equal(p1.finalGoLiveDate, null);
  assert.equal(p1.isEscalated, true);
  assert.equal(p1.solutionsConsultant, 'Luis');
  assert.equal(p1.uploadedAt, 42);
  assert.equal(docs.get('P-2').finalGoLiveDate, '2026-01-20');
  assert.equal(docs.get('P-2').contractedHoursRem, -5);
  // Las columnas opcionales que faltan en este archivo chico se avisan, no quedan vacías en silencio.
  assert.match(warnings.join('\n'), /Columns not found \(left empty\): .*Mandate Name/);
  assert.doesNotMatch(warnings.join('\n'), /Important columns/);
});

test('missing key columns and unreadable dates raise warnings', () => {
  const bytes = book({ S: [['Project ID', 'Account Name', 'Target Go-Live Date'], ['P-1', 'ACME', 'next month']] });
  const { warnings } = parseProjectsWorkbook(bytes);
  assert.match(warnings[0], /Important columns not found: Project State, Health/);
  assert.match(warnings.join('\n'), /1 date cells could not be read/);
});

test('a file without Project ID is rejected', () => {
  assert.throws(() => parseProjectsWorkbook(book({ S: [['Name'], ['x']] })), /Project ID/);
});

const UTIL_HEADER = ['Employee Name', 'Manager Name', 'Business Region', 'Billable Hours', 'Total Non-Bill Hours',
  'Total Hours Entered', 'Total Available Hours (Denominator)', 'Target Billable Hours', 'Utilization Target', 'Time Off'];

test('the utilization workbook reads both sheets and flags guessed availability', () => {
  const bytes = book({
    'Individual Utilization': [
      ['Report title row'],
      UTIL_HEADER,
      ['Ana', 'Boss', 'LATAM', '1,234.5', 10, 1300, 1500, 1125, 0.75, 8],
      ['Bo', 'Boss', 'EMEA', 0, 0, 0, 0, 0, 0.75, 0],
    ],
    'Non Billable Team': [UTIL_HEADER, ['Cy', 'Boss', 'LATAM', 0, 150, 150, 160, 0, 0, 0]],
  });
  const { entries, warnings } = parseUtilizationWorkbook(bytes, '2026-10', 7);
  assert.equal(entries.size, 3);
  const ana = entries.get('2026-10_ana');
  assert.equal(ana.billableHours, 1234.5);
  assert.equal(ana.availableHours, 1500);
  assert.equal(ana.nbTimeOff, 8);
  assert.equal(ana.timestamp, 7);
  assert.equal(entries.get('2026-10_bo').availableHours, 160);
  assert.equal(entries.get('2026-10_cy').isNonBillableTeam, true);
  assert.match(warnings.join('\n'), /1 people have no available hours/);
  assert.match(warnings.join('\n'), /columns not found.*PS Organizational Leader/);
});

test('upload checks catch a replaced month and a headcount jump', () => {
  const person = (employee, region, month) => ({ employee, region, month, billableHours: 100, availableHours: 150 });
  const existing = [
    ...Array.from({ length: 20 }, (_, i) => person(`e${i}`, 'EMEA', '2026-01')),
    ...Array.from({ length: 12 }, (_, i) => person(`l${i}`, 'LATAM', '2026-01')),
    person('x', 'LATAM', '2026-02'),
  ];
  const file = [
    ...Array.from({ length: 60 }, (_, i) => person(`e${i}`, 'EMEA', '2026-02')),
    { ...person('over', 'COE', '2026-02'), billableHours: 200 },
  ];
  const { warnings } = utilizationUploadChecks(file, '2026-02', existing);
  assert.deepEqual(warnings, [
    '2026-02 already has 1 records. They will be replaced by this file.',
    'EMEA: 60 people vs 20 in 2026-01. Check that the report has the right team.',
    'LATAM: 12 people in 2026-01 and none in this file.',
    '1 people billed more hours than they had available (over 100% utilization).',
  ]);
});

test('project upload checks warn about a much smaller file', () => {
  const existing = Array.from({ length: 100 }, (_, i) => ({ id: `P-${i}` }));
  const { warnings } = projectUploadChecks([{ projectState: 'Active', targetGoLiveDate: '2026-12-01' }], existing);
  assert.match(warnings[0], /This file has 1 projects and 100 are loaded now/);
});
