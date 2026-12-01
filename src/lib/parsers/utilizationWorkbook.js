import * as XLSX from 'xlsx';
import { normalize, parseNumber, columnFinder } from './common.js';

export const MAX_ROWS = 2500;
const SHEETS = ['individualutilization', 'nonbillableteam'];

// Lee el Excel de utilización de un mes.
// Devuelve { entries: Map(docId -> registro), warnings: string[] }.
export const parseUtilizationWorkbook = (bytes, month, now = Date.now()) => {
  const wbInfo = XLSX.read(bytes, { type: 'array', bookSheets: true });
  const sheets = wbInfo.SheetNames.filter(s => SHEETS.some(t => normalize(s).includes(t)));
  if (!sheets.length) throw new Error("Sheets 'Individual Utilization' or 'Non Billable Team' not found.");

  const workbook = XLSX.read(bytes, { type: 'array', sheets, sheetRows: MAX_ROWS, cellFormula: false, cellHTML: false, cellText: false, cellStyles: false });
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
  return { entries, warnings };
};
