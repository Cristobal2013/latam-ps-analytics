import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { parseUtilizationWorkbook } from '../src/lib/parsers/utilizationWorkbook.js';
import {
  mondayOf, toIsoDate, weekdaysInMonth, weekdaysOfWeekInMonth, quarterOf, quarterWeeks, weekLabel,
  buildWeeklyRows, weekColor, monthsWithoutDetail, quartersWithDetail, timeOffHours,
} from '../src/lib/weekly.js';
import { COLOR_OK, COLOR_BAD, COLOR_NONE } from '../src/lib/utilization.js';

const book = (sheets) => {
  const wb = XLSX.utils.book_new();
  for (const [name, aoa] of Object.entries(sheets)) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), name);
  return new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }));
};
// Número de serie de Excel para una fecha YYYY-MM-DD.
const serial = (iso) => Date.parse(`${iso}T00:00:00Z`) / 864e5 + 25569;

test('week and quarter dates', () => {
  assert.equal(mondayOf('2026-10-01'), '2026-09-28'); // jueves
  assert.equal(mondayOf('2026-10-05'), '2026-10-05'); // lunes
  assert.equal(mondayOf('2026-10-11'), '2026-10-05'); // domingo
  assert.equal(toIsoDate(serial('2026-10-15')), '2026-10-15');
  assert.equal(toIsoDate('10/5/2026'), '2026-10-05');
  assert.equal(toIsoDate('2026-10-05T03:00:00Z'), '2026-10-05');
  assert.equal(toIsoDate('soon'), null);
  assert.equal(weekdaysInMonth('2026-10'), 22);
  assert.equal(weekdaysOfWeekInMonth('2026-09-28', '2026-10'), 2); // jue 1 y vie 2
  assert.equal(weekdaysOfWeekInMonth('2026-09-28', '2026-09'), 3);
  assert.equal(weekLabel('2026-10-05'), '05-10');

  assert.deepEqual(quarterOf('2026-11'), { key: 'FY27-Q2', label: 'FY27 Q2 (Oct–Dec)', months: ['2026-10', '2026-11', '2026-12'] });
  assert.deepEqual(quarterOf('2027-02').months, ['2027-01', '2027-02', '2027-03']);
  assert.equal(quarterOf('2027-02').key, 'FY27-Q3');
  assert.equal(quarterOf('2026-07').key, 'FY27-Q1');
  assert.equal(quarterOf('2027-06').key, 'FY27-Q4');

  const weeks = quarterWeeks(['2026-10', '2026-11', '2026-12']);
  assert.equal(weeks[0], '2026-09-28');
  assert.equal(weeks.at(-1), '2026-12-28');
  assert.equal(weeks.length, 14);
});

const UTIL_HEADER = ['Email', 'Employee Name', 'Manager Name', 'Business Region', 'Billable Hours', 'Total Non-Bill Hours',
  'Total Hours Entered', 'Total Available Hours (Denominator)', 'Target Billable Hours'];
// Igual que el reporte real: columnas repetidas donde la buena es la de la derecha.
const DAILY_HEADER = ['Owner Email', 'Work: Owner Name', 'Date', 'Hours (Number)', 'Utilization Roll Up',
  'OwnerName', 'OwnerEmail', 'OwnerManager', 'Hours', 'UtilizationRollUp', 'WorkDate', 'BillableHours'];
const daily = (email, name, day, hours, cat) =>
  [email, name, day, hours, '24.09.169634', name, email, 'Boss', hours, cat, serial(day), cat === 'Billable' ? hours : 0];

test('the utilization workbook adds weekly hours from Master_Data', () => {
  const bytes = book({
    'Individual Utilization': [
      UTIL_HEADER,
      ['Ana@Sovos.com', 'Ana', 'Boss', 'LATAM', 14, 8, 22, 176, 132],
      ['bo@sovos.com', 'Bo', 'Boss', 'LATAM', 0, 0, 0, 176, 132],
    ],
    Master_Data: [
      DAILY_HEADER,
      daily('ana@sovos.com', 'Ana', '2026-10-01', 6, 'Billable'),
      daily('ana@sovos.com', 'Ana', '2026-10-06', 8, 'Billable'),
      daily('ana@sovos.com', 'Ana', '2026-10-07', 4, 'Time off'),
      daily('ana@sovos.com', 'Ana', '2026-10-08', 4, 'Time Off'),
      daily('ana@sovos.com', 'Ana', '2026-09-30', 8, 'Billable'), // fuera del mes
      daily('other@sovos.com', 'Zed', '2026-10-06', 8, 'Billable'), // no está en el reporte
    ],
  });
  const { entries, warnings, daily: info } = parseUtilizationWorkbook(bytes, '2026-10', 1);
  const ana = entries.get('2026-10_ana');
  assert.equal(ana.email, 'ana@sovos.com');
  assert.deepEqual(ana.weeks, {
    '2026-09-28': { b: 6, t: 6, cat: { Billable: 6 } },
    '2026-10-05': { b: 8, t: 16, cat: { Billable: 8, 'Time off': 8 } },
  });
  assert.equal(entries.get('2026-10_bo').weeks, undefined);
  assert.deepEqual(info, { rows: 4, people: 1, weeks: 2 });
  const text = warnings.join('\n');
  assert.match(text, /1 people have no daily hours in Master_Data/);
  assert.match(text, /1 daily rows fall outside 2026-10/);
  assert.doesNotMatch(text, /billable hours by day do not add up/);
  assert.doesNotMatch(text, /hours by day differ/); // Ana: 22 h en el mes y 6+8+4+4 por día

  // Las fechas dicen que el archivo es de octubre; con otro Report Month se avisa.
  assert.equal(parseUtilizationWorkbook(bytes, '2026-10', 1).detectedMonth, '2026-10');
  const wrong = parseUtilizationWorkbook(bytes, '2026-11', 1);
  assert.equal(wrong.detectedMonth, '2026-10');
  assert.match(wrong.warnings.join('\n'), /dates in "Master_Data" are from 2026-10, but the Report Month is 2026-11/);
});

test('a workbook without Master_Data still loads, with a warning', () => {
  const bytes = book({ 'Individual Utilization': [UTIL_HEADER, ['a@x.com', 'Ana', 'Boss', 'LATAM', 10, 0, 10, 176, 132]] });
  const { entries, warnings, daily: info } = parseUtilizationWorkbook(bytes, '2026-10', 1);
  assert.equal(entries.size, 1);
  assert.equal(info, null);
  assert.match(warnings.join('\n'), /No "Master_Data" sheet/);
});

test('weekly rows spread the monthly target over the working days of each week', () => {
  const entries = [
    { employee: 'Ana', email: 'a@x', manager: 'Boss', region: 'LATAM', month: '2026-10', targetHours: 132, availableHours: 149.6,
      weeks: { '2026-09-28': { b: 12, t: 16, cat: { Billable: 12, Leave: 4 } }, '2026-10-05': { b: 30, t: 40, cat: { Billable: 30, 'Time Off': 10 } } } },
    { employee: 'Ana', email: 'a@x', manager: 'Boss 2', region: 'LATAM', month: '2026-09', targetHours: 132,
      weeks: { '2026-09-28': { b: 18, t: 24, cat: { Billable: 18 } } } },
    { employee: 'Old', manager: 'Boss', region: 'LATAM', month: '2026-10', targetHours: 132 }, // cargado sin detalle diario
  ];
  const rows = buildWeeklyRows(entries, ['2026-09-28', '2026-10-05']);
  assert.equal(rows.length, 1);
  const [ana] = rows;
  assert.equal(ana.manager, 'Boss'); // el del mes más reciente
  const cross = ana.cells['2026-09-28']; // 3 días de septiembre + 2 de octubre
  assert.equal(cross.days, 5);
  assert.equal(cross.b, 30);
  assert.equal(cross.t, 40);
  assert.equal(Number(cross.target.toFixed(2)), Number((132 / 22 * 3 + 132 / 22 * 2).toFixed(2)));
  assert.deepEqual(cross.cat, { Billable: 30, Leave: 4 });
  assert.equal(ana.b, 60);
  // Octubre trae horas disponibles (repartidas en sus 22 días hábiles); septiembre no.
  assert.equal(Number(cross.avail.toFixed(2)), Number((149.6 / 22 * 2).toFixed(2)));
  assert.equal(Number(ana.avail.toFixed(2)), Number((149.6 / 22 * 7).toFixed(2)));
  assert.equal(weekColor(cross), COLOR_OK);
  assert.equal(weekColor({ b: 1, target: 30 }), COLOR_BAD);
  assert.equal(weekColor({ b: 1, target: 30 }, true), COLOR_NONE);
  assert.equal(weekColor(undefined), COLOR_NONE);
  assert.equal(timeOffHours({ cat: { Billable: 30, 'Time off': 4, 'Time-Off': 2, Leave: 8, Training: 3 } }), 14);
  assert.equal(timeOffHours(undefined), 0);

  assert.deepEqual(monthsWithoutDetail(entries, ['2026-10', '2026-11']), []);
  assert.deepEqual(monthsWithoutDetail([{ month: '2026-08' }], ['2026-08']), ['2026-08']);
  assert.deepEqual(quartersWithDetail(entries).map(q => q.key), ['FY27-Q2', 'FY27-Q1']);
});
