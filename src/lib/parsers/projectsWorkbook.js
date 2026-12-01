import * as XLSX from 'xlsx';
import { columnFinder } from './common.js';
import { excelDateToStr } from '../projects.js';

// Export "PS Backlog" de Salesforce -> un documento por Project ID.
// Cada campo: [etiqueta que se muestra en los avisos, nombres de columna aceptados...].
const TEXT = {
  accountName: ['Account Name', 'accountname'], accountSegment: ['Account Segment', 'accountsegment'],
  projectName: ['Project Name', 'projectprojectname', 'projectname'],
  deliveryRegion: ['Delivery Region', 'deliveryregion'], region: ['Region', 'region'], country: ['Country', 'country'],
  productFamily: ['Product Family', 'productfamily'], solution: ['Solution', 'solution'], integrationType: ['Integration Type', 'integrationtype'],
  projectState: ['Project State', 'projectstate'], onHoldReason: ['On Hold/Cancellation Reason', 'onholdcancellationreason'],
  billingType: ['Billing Type', 'billingtype'], psOrderType: ['PS Order Type', 'psordertype'], businessMarket: ['Business Market', 'businessmarket'],
  solutionsConsultant: ['Cloud Solution Consultant', 'solutionsconsultantresource', 'cloudsolutionconsultant'],
  technicalResource: ['SAP Technical Consultant', 'technicalresource', 'saptechnicalconsultant'],
  sapSolutionConsultant: ['SAP Solution Consultant', 'sapsolutionconsultant'],
  health: ['Health', 'health'], healthIssue: ['Health Issue', 'healthissue'],
  utilizationCategory: ['Utilization Category', 'utilizationcategory'], projectOwnerManager: ['Project Owner Manager Name', 'projectownermanagername'],
  projectOwner: ['Project Owner', 'projectowner'], currentPhase: ['Current Phase', 'currentphase'],
  mandateName: ['Mandate Name', 'mandatename'], contractingEntity: ['Sovos Contracting Entity', 'sovoscontractingentity'],
};
const DATES = {
  startDate: ['Project Start Date', 'projectstartdate'], endDate: ['Project End Date', 'projectenddate'],
  targetGoLiveDate: ['Target Go-Live Date', 'targetgolivedate'], finalGoLiveDate: ['Final Go-Live Date', 'finalgolivedate'],
  mandateDueDate: ['Mandate Due Date', 'mandateduedate'], resumeDate: ['Resume Date (Estimate)', 'resumedateestimate', 'resumedate'],
  createdDate: ['Created Date', 'createddate'],
};
const NUMBERS = {
  bookingValue: ['Booking Value (converted)', 'bookingvalueconverted'], budgetedHours: ['Budgeted Hours', 'budgetedhours'],
  contractedHoursRem: ['Contracted Hours Remaining', 'contractedhoursremaining'], projectRateConverted: ['Project Rate (converted)', 'projectrateconverted'],
};
const FLAGS = {
  isEscalated: ['Is Project Escalated', 'isprojectescalated'], kpmgAssigned: ['KPMG Assigned', 'kpmgassigned'],
  excludeFromBilling: ['Exclude from Billing', 'excludefrombilling'], isv: ['ISV', 'isv'],
};
// Sin estas las pantallas principales y las alertas salen mal, por eso tienen su propio aviso.
const KEY_FIELDS = ['projectState', 'health', 'targetGoLiveDate', 'finalGoLiveDate', 'budgetedHours', 'contractedHoursRem', 'projectOwner'];

export const parseProjectsWorkbook = (bytes, now = Date.now()) => {
  const wb = XLSX.read(bytes, { type: 'array', sheetRows: 3000, cellFormula: false, cellHTML: false });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) throw new Error('No sheet found in file.');
  const aoa = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: null });
  if (aoa.length < 2) throw new Error('No data rows found.');

  const { find } = columnFinder(aoa[0]);
  const iId = find('Project ID', 'projectid');
  if (iId === -1) throw new Error('Column "Project ID" not found. Check the file format.');

  const missing = [];
  const locate = (spec) => Object.fromEntries(Object.entries(spec).map(([key, [label, ...names]]) => {
    const i = find(label, ...names);
    if (i === -1) missing.push({ key, label });
    return [key, i];
  }));
  const cols = { text: locate(TEXT), dates: locate(DATES), numbers: locate(NUMBERS), flags: locate(FLAGS) };

  const rows = aoa.slice(1).filter(r => Array.isArray(r) && r[iId]);
  if (!rows.length) throw new Error('No data rows found.');

  let badDates = 0;
  const docs = new Map();
  for (const r of rows) {
    const projectId = String(r[iId]).trim();
    if (!projectId) continue;
    const doc = { projectId };
    for (const [k, i] of Object.entries(cols.text)) doc[k] = i !== -1 ? String(r[i] ?? '').trim() : '';
    for (const [k, i] of Object.entries(cols.numbers)) doc[k] = i !== -1 && typeof r[i] === 'number' ? r[i] : 0;
    for (const [k, i] of Object.entries(cols.flags)) doc[k] = i !== -1 && ['1', 'true', 'yes'].includes(String(r[i]).trim().toLowerCase());
    for (const [k, i] of Object.entries(cols.dates)) {
      const raw = i !== -1 ? r[i] : null;
      doc[k] = raw == null || raw === '' ? null : excelDateToStr(raw);
      if (raw != null && raw !== '' && doc[k] === null) badDates++;
    }
    doc.currentPhase = doc.currentPhase || null;
    doc.uploadedAt = now;
    docs.set(projectId, doc);
  }

  const warnings = [];
  const key = missing.filter(m => KEY_FIELDS.includes(m.key));
  const other = missing.filter(m => !KEY_FIELDS.includes(m.key));
  if (key.length) warnings.push(`Important columns not found: ${key.map(m => m.label).join(', ')}. KPIs and alerts that use them will be wrong.`);
  if (other.length) warnings.push(`Columns not found (left empty): ${other.map(m => m.label).join(', ')}.`);
  if (badDates) warnings.push(`${badDates} date cells could not be read and were left empty.`);
  return { docs, warnings };
};
