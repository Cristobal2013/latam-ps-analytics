import * as XLSX from 'xlsx';
import { normalize, parseNumber, columnFinder } from './common.js';
import { mondayOf, toIsoDate, dominantMonth } from '../weekly.js';

export const MAX_ROWS = 2500;
// La hoja Master_Data trae un registro por persona y día (unos 30 mil al mes).
const MAX_DAILY_ROWS = 200000;
const SHEETS = ['individualutilization', 'nonbillableteam'];
const DAILY_SHEET = 'masterdata';

const round2 = (n) => Math.round(n * 100) / 100;

// Master_Data repite columnas con nombres casi iguales (p. ej. "Utilization Roll Up" trae
// números de trabajo y "UtilizationRollUp" la categoría). Las columnas buenas están a la
// derecha, así que se toma la última que calce.
const lastColumn = (headers, ...names) => {
  for (const n of names) { const i = headers.lastIndexOf(normalize(n)); if (i !== -1) return i; }
  return -1;
};

// Suma las horas de Master_Data por persona y semana, solo para las personas del reporte.
// `people` relaciona email o nombre normalizado -> registro del mes.
const readDailyHours = (aoa, month, people) => {
  const headers = (aoa[0] || []).map(normalize);
  const col = {
    email: lastColumn(headers, 'owneremail'),
    name: lastColumn(headers, 'ownername', 'workownername'),
    date: lastColumn(headers, 'workdate', 'date'),
    hours: lastColumn(headers, 'hours', 'hoursnumber'),
    billable: lastColumn(headers, 'billablehours'),
    category: lastColumn(headers, 'utilizationrollup', 'utilizationcategory'),
  };
  if (col.date === -1 || col.hours === -1 || (col.email === -1 && col.name === -1)) {
    return { warning: 'Sheet "Master_Data" has no date, hours or person column: the Weekly view will not have this month.' };
  }

  const labels = new Map(); // categoría normalizada -> primera forma vista ("Time off" y "Time Off" son la misma)
  const allDays = []; // fechas de todas las filas, para saber de qué mes es el archivo
  let rows = 0, outside = 0, unreadable = 0;
  for (const r of aoa.slice(1)) {
    if (!Array.isArray(r)) continue;
    const anyDay = toIsoDate(r[col.date]);
    if (anyDay) allDays.push(anyDay);
    const entry = people.get(String(r[col.email] ?? '').trim().toLowerCase()) || people.get(normalize(r[col.name]));
    if (!entry) continue;
    const day = anyDay;
    if (!day) { unreadable++; continue; }
    if (!day.startsWith(month)) { outside++; continue; }
    rows++;
    const hours = parseNumber(r[col.hours]);
    const rawCat = String(r[col.category] ?? '').trim() || 'Uncategorized';
    const catKey = normalize(rawCat);
    if (!labels.has(catKey)) labels.set(catKey, rawCat);
    const cat = labels.get(catKey);
    const billable = col.billable !== -1 ? parseNumber(r[col.billable]) : (catKey === 'billable' ? hours : 0);

    const wk = mondayOf(day);
    entry.weeks ||= {};
    const w = entry.weeks[wk] ||= { b: 0, t: 0, cat: {} };
    w.b += billable;
    w.t += hours;
    w.cat[cat] = (w.cat[cat] || 0) + hours;
  }
  return { rows, outside, unreadable, detectedMonth: dominantMonth(allDays) };
};

// Lee el Excel de utilización de un mes.
// Devuelve { entries: Map(docId -> registro), warnings: string[], daily: { rows, people, weeks } | null,
// detectedMonth: 'YYYY-MM' | null }.
export const parseUtilizationWorkbook = (bytes, month, now = Date.now()) => {
  const wbInfo = XLSX.read(bytes, { type: 'array', bookSheets: true });
  const sheets = wbInfo.SheetNames.filter(s => SHEETS.some(t => normalize(s).includes(t)));
  if (!sheets.length) throw new Error("Sheets 'Individual Utilization' or 'Non Billable Team' not found.");
  const dailySheet = wbInfo.SheetNames.find(s => normalize(s) === DAILY_SHEET);

  const workbook = XLSX.read(bytes, {
    type: 'array', sheets: dailySheet ? [...sheets, dailySheet] : sheets, sheetRows: dailySheet ? MAX_DAILY_ROWS : MAX_ROWS,
    cellFormula: false, cellHTML: false, cellText: false, cellStyles: false,
  });
  const entries = new Map();
  const warnings = [];
  let guessedAvailability = 0;

  for (const sheetName of sheets) {
    const isNonBillableTeam = normalize(sheetName).includes('nonbillableteam');
    const aoa = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1, blankrows: false, defval: null });
    const hi = aoa.findIndex(row => {
      if (!Array.isArray(row)) return false;
      const s = row.map(normalize).join('||');
      return s.includes('employeename') && s.includes('managername');
    });
    if (hi === -1) { warnings.push(`Sheet "${sheetName}": header row (Employee Name, Manager Name) not found, sheet skipped.`); continue; }

    const { find, missing } = columnFinder(aoa[hi]);
    const iEmp = find('Employee Name', 'employeename', 'ownername');
    const iMan = find('Manager Name', 'managername', 'ownermanager');
    const iBill = find('Billable Hours', 'billablehours', 'billable');
    const iNon = find('Total Non-Bill Hours', 'totalnonbillhours', 'nonbillable', 'nonbill');
    const iTotal = find('Total Hours Entered', 'totalhoursentered', 'hoursnumber', 'totalworkinghours');
    const iAvail = find('Total Available Hours', 'totalavailablehoursdenominator', 'totalavailablehours');
    const iTgt = find('Target Billable Hours', 'targetbillablehours', 'target');
    const iReg = find('Business Region', 'businessregion', 'region');
    const iOrg = find('PS Organizational Leader', 'psorganizationalleader', 'organizationalleader');
    const iWCat = find('Worker Category', 'workercategory', 'workercategorysubtype');
    const iDept = find('Department', 'department');
    const iUtilP = find('Utilization Target', 'utilizationtarget');
    const iElig = find('Eligible Work Days', 'eligibleworkdays');
    // Las categorías no facturables son opcionales: a los reportes antiguos les faltan algunas.
    const opt = (...names) => { const { find: f } = columnFinder(aoa[hi]); return f('', ...names); };
    const iEmail = opt('email');
    const nb = {
      nbProductIssues: opt('nonbillableproductissues'), nbMigration: opt('nonbillablemigrationupgrade'),
      nbCustomerSupport: opt('nonprojectcustomersupport'), nbProductDev: opt('productdevelopmentsupport'),
      nbSovosInternal: opt('sovosinternal'), nbSalesScoping: opt('salesscopingsupport', 'salesscoping'),
      nbMarketing: opt('marketingevents', 'marketing'), nbTraining: opt('traininginternal', 'training'),
      nbTrainerOnboarding: opt('traineronboarding', 'trainer'), nbTimeOff: opt('timeoff'), nbLeave: opt('leave'),
    };

    if (iEmp === -1 || iMan === -1) { warnings.push(`Sheet "${sheetName}": no Employee Name or Manager Name column, sheet skipped.`); continue; }
    if (missing.length) warnings.push(`Sheet "${sheetName}": columns not found (left empty): ${missing.join(', ')}.`);

    const num = (row, i) => (i !== -1 ? parseNumber(row[i]) : 0);
    const str = (row, i) => (i !== -1 && String(row[i] ?? '').trim()) || '';

    for (const row of aoa.slice(hi + 1)) {
      if (!Array.isArray(row)) continue;
      const emp = String(row[iEmp] ?? '').trim();
      if (!emp || emp.toLowerCase().includes('employee name') || emp === 'N/A') continue;
      const bill = num(row, iBill), nonb = num(row, iNon);
      let total = num(row, iTotal), avail = num(row, iAvail);
      if (total === 0) total = bill + nonb;
      if (avail === 0) { avail = total > 0 ? total : 160; guessedAvailability++; }

      const rawRegion = str(row, iReg);
      const entry = {
        employee: emp,
        email: str(row, iEmail).toLowerCase(),
        manager: str(row, iMan) || 'N/A',
        region: rawRegion && !/^\d+$/.test(rawRegion) ? rawRegion : 'N/A',
        orgLeader: str(row, iOrg) || 'N/A',
        workerCategory: str(row, iWCat),
        department: str(row, iDept),
        utilizationTargetPct: num(row, iUtilP),
        eligibleWorkDays: num(row, iElig),
        billableHours: bill, nonBillableHours: nonb, hours: total, availableHours: avail,
        targetHours: num(row, iTgt),
        isNonBillableTeam,
        month, timestamp: now,
      };
      for (const [key, i] of Object.entries(nb)) entry[key] = num(row, i);
      entries.set(`${month}_${emp.replace(/[^a-zA-Z0-9]/g, '').toLowerCase()}`, entry);
      if (entries.size >= MAX_ROWS) break;
    }
  }
  if (guessedAvailability) {
    warnings.push(`${guessedAvailability} people have no available hours in the file; their logged hours (or 160 h) were used instead.`);
  }

  // Detalle diario para la vista semanal (opcional: sin Master_Data el mes se carga igual).
  // De paso, las fechas de Master_Data dicen de qué mes es el archivo (`detectedMonth`).
  let daily = null;
  let detectedMonth = null;
  if (!dailySheet) {
    warnings.push('No "Master_Data" sheet: the Weekly view will not have this month.');
  } else {
    const people = new Map();
    for (const e of entries.values()) {
      if (e.email) people.set(e.email, e);
      people.set(normalize(e.employee), e);
    }
    const aoa = XLSX.utils.sheet_to_json(workbook.Sheets[dailySheet], { header: 1, blankrows: false, defval: null });
    const res = readDailyHours(aoa, month, people);
    if (res.warning) {
      warnings.push(res.warning);
    } else {
      detectedMonth = res.detectedMonth;
      if (detectedMonth && detectedMonth !== month) {
        warnings.push(`The dates in "Master_Data" are from ${detectedMonth}, but the Report Month is ${month}. Check the Report Month.`);
      }
      const list = [...entries.values()];
      const weeks = new Set();
      let withDetail = 0, totalDiff = 0, billDiff = 0;
      for (const e of list) {
        if (!e.weeks) continue;
        withDetail++;
        let b = 0, t = 0;
        for (const [wk, w] of Object.entries(e.weeks)) {
          weeks.add(wk);
          w.b = round2(w.b); w.t = round2(w.t);
          for (const c of Object.keys(w.cat)) w.cat[c] = round2(w.cat[c]);
          b += w.b; t += w.t;
        }
        if (Math.abs(b - e.billableHours) > 0.5) billDiff++;
        if (Math.abs(t - e.hours) > 0.5) totalDiff++;
      }
      daily = { rows: res.rows, people: withDetail, weeks: weeks.size };
      if (res.rows === 0) warnings.push(`Sheet "Master_Data" has no hours for ${month}: check the report month.`);
      if (withDetail && withDetail < list.length) warnings.push(`${list.length - withDetail} people have no daily hours in Master_Data (their weeks will be empty).`);
      if (billDiff) warnings.push(`${billDiff} people: billable hours by day do not add up to the monthly billable hours.`);
      if (totalDiff) warnings.push(`${totalDiff} people: hours by day differ from "Total Hours Entered" (the monthly views keep the monthly figure).`);
      if (res.outside) warnings.push(`${res.outside} daily rows fall outside ${month} and were left out of the weeks.`);
      if (res.unreadable) warnings.push(`${res.unreadable} daily rows have an unreadable date and were left out.`);
    }
  }
  return { entries, warnings, daily, detectedMonth };
};
