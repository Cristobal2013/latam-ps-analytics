// Horas por semana: fechas de semanas (lunes a domingo), trimestres fiscales y el cuadro por persona.
// Las fechas son textos YYYY-MM-DD y se calculan en UTC para que la zona horaria no mueva el día.
import { fiscalYear, fiscalQuarter, QUARTER_MONTHS } from './constants.js';
import { attainmentColor, COLOR_NONE } from './utilization.js';

const DAY = 864e5;
const msOf = (iso) => Date.parse(`${iso}T00:00:00Z`);
const isoOf = (ms) => new Date(ms).toISOString().slice(0, 10);

export const addDays = (iso, n) => isoOf(msOf(iso) + n * DAY);

// Lunes de la semana de una fecha.
export const mondayOf = (iso) => {
  const t = msOf(iso);
  return isoOf(t - ((new Date(t).getUTCDay() + 6) % 7) * DAY);
};

// Fecha de Excel (número de serie) o texto YYYY-MM-DD / M/D/YYYY -> YYYY-MM-DD; null si no se entiende.
export const toIsoDate = (v) => {
  if (typeof v === 'number' && v > 0) return isoOf(Math.round((v - 25569) * DAY));
  if (v instanceof Date && !Number.isNaN(v.getTime())) return isoOf(Date.UTC(v.getFullYear(), v.getMonth(), v.getDate()));
  const s = String(v ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}` : null;
};

const isWeekday = (iso) => { const d = new Date(msOf(iso)).getUTCDay(); return d >= 1 && d <= 5; };

// Días hábiles (lunes a viernes) del mes YYYY-MM. No descuenta feriados.
export const weekdaysInMonth = (month) => {
  let n = 0;
  for (let d = `${month}-01`; d.startsWith(month); d = addDays(d, 1)) if (isWeekday(d)) n++;
  return n;
};

// Días hábiles de la semana que empieza en `monday` que caen dentro del mes.
export const weekdaysOfWeekInMonth = (monday, month) => {
  let n = 0;
  for (let i = 0; i < 5; i++) if (addDays(monday, i).startsWith(month)) n++;
  return n;
};

// Trimestre fiscal de un mes: { key: 'FY27-Q2', label: 'FY27 Q2 (Oct–Dec)', months: [...] }.
export const quarterOf = (month) => {
  const fy = fiscalYear(month), q = fiscalQuarter(month);
  const startMonth = { Q1: 7, Q2: 10, Q3: 1, Q4: 4 }[q];
  const startYear = q === 'Q1' || q === 'Q2' ? fy - 1 : fy;
  const months = [0, 1, 2].map(i => {
    const m = startMonth + i;
    return `${startYear}-${String(m).padStart(2, '0')}`;
  });
  const fyShort = String(fy).slice(2);
  return { key: `FY${fyShort}-${q}`, label: `FY${fyShort} ${q} (${QUARTER_MONTHS[q]})`, months };
};

// Los lunes de todas las semanas que tocan el trimestre.
const nextMonth = (month) => {
  const [y, m] = month.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
};

export const quarterWeeks = (months) => {
  const last = addDays(`${nextMonth(months[2])}-01`, -1);
  const weeks = [];
  for (let w = mondayOf(`${months[0]}-01`); w <= last; w = addDays(w, 7)) weeks.push(w);
  return weeks;
};

// "05-10" para la semana del 5 de octubre.
export const weekLabel = (monday) => `${monday.slice(8, 10)}-${monday.slice(5, 7)}`;

const personKey = (e) => (e.email || e.employee || '').toLowerCase();

// Arma una fila por persona con sus semanas del trimestre. Solo usa los meses que traen
// detalle diario (`weeks`); la meta semanal es la meta del mes repartida en sus días hábiles.
export const buildWeeklyRows = (entries, weeks) => {
  const people = new Map();
  for (const e of entries) {
    if (!e.weeks) continue;
    const key = personKey(e);
    if (!people.has(key)) people.set(key, { key, employee: e.employee, manager: e.manager, region: e.region, isNonBillableTeam: !!e.isNonBillableTeam, lastMonth: e.month, cells: {} });
    const p = people.get(key);
    if (e.month >= p.lastMonth) Object.assign(p, { employee: e.employee, manager: e.manager, region: e.region, lastMonth: e.month });
    if (e.isNonBillableTeam) p.isNonBillableTeam = true;

    const workdays = weekdaysInMonth(e.month);
    const dailyTarget = workdays ? (e.targetHours || 0) / workdays : 0;
    const dailyAvail = workdays ? (e.availableHours || 0) / workdays : 0;
    for (const wk of weeks) {
      const days = weekdaysOfWeekInMonth(wk, e.month);
      if (!days) continue;
      const cell = p.cells[wk] ||= { b: 0, t: 0, target: 0, avail: 0, days: 0, cat: {} };
      cell.target += dailyTarget * days;
      cell.avail += dailyAvail * days;
      cell.days += days;
      const w = e.weeks[wk];
      if (!w) continue;
      cell.b += w.b || 0;
      cell.t += w.t || 0;
      for (const [c, h] of Object.entries(w.cat || {})) cell.cat[c] = (cell.cat[c] || 0) + h;
    }
  }
  return [...people.values()].map(p => {
    const cells = Object.values(p.cells);
    const sum = (k) => cells.reduce((s, c) => s + c[k], 0);
    return { ...p, b: sum('b'), t: sum('t'), target: sum('target'), avail: sum('avail') };
  });
};

// Horas de vacaciones o licencia de una semana ("Time Off", "Time off", "Time-Off", "Leave").
// La meta oficial no las descuenta, así que se muestran aparte para explicar una semana baja.
export const timeOffHours = (cell) => Object.entries(cell?.cat || {})
  .filter(([c]) => ['timeoff', 'leave'].includes(c.toLowerCase().replace(/[^a-z]/g, '')))
  .reduce((s, [, h]) => s + h, 0);

// Timecards incompletas: semanas en que la persona registró menos del 90% de su jornada
// (días hábiles × 8 h). Las vacaciones y los feriados se registran como Time Off, así que
// cuentan como cargados; lo que falta son horas que nadie registró.
export const HOURS_PER_DAY = 8;
export const COMPLETE_SHARE = 0.9;
export const expectedHours = (cell) => (cell?.days || 0) * HOURS_PER_DAY;
export const isIncomplete = (cell) => !!cell && cell.days > 0 && cell.t < expectedHours(cell) * COMPLETE_SHARE;
export const missingHours = (cell) => (isIncomplete(cell) ? expectedHours(cell) - cell.t : 0);

// Semanas incompletas de una fila de buildWeeklyRows y el total de horas que faltan.
export const incompleteWeeks = (row, weeks) => {
  const list = weeks.filter(w => isIncomplete(row.cells[w])).map(w => ({ week: w, missing: missingHours(row.cells[w]) }));
  return { list, missing: list.reduce((s, x) => s + x.missing, 0) };
};

// Mes al que pertenecen la mayoría de las fechas (YYYY-MM), o null si no hay ninguna.
export const dominantMonth = (isoDates) => {
  const counts = new Map();
  for (const d of isoDates) if (d) counts.set(d.slice(0, 7), (counts.get(d.slice(0, 7)) || 0) + 1);
  let best = null;
  for (const [m, n] of counts) if (!best || n > best[1]) best = [m, n];
  return best ? best[0] : null;
};

// Color de una celda: facturables contra la meta de esa semana (mismos umbrales que el resto de la app).
export const weekColor = (cell, isNonBillableTeam) => {
  if (!cell || isNonBillableTeam || !(cell.target > 0)) return COLOR_NONE;
  return attainmentColor((cell.b / cell.target) * 100);
};

// Meses del trimestre que no tienen detalle diario cargado.
export const monthsWithoutDetail = (entries, months) => months.filter(m => {
  const rows = entries.filter(e => e.month === m);
  return rows.length > 0 && !rows.some(e => e.weeks);
});

export const quartersWithDetail = (entries) => {
  const map = new Map();
  for (const e of entries) if (e.weeks && e.month) { const q = quarterOf(e.month); map.set(q.key, q); }
  return [...map.values()].sort((a, b) => b.key.localeCompare(a.key));
};
