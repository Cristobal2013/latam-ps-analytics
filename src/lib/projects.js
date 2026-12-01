import { dayDiff } from './format.js';

export const HEALTH_COLOR = { Green: '#22C55E', Yellow: '#FFB800', Red: '#F87171' };

export const PHASE_COLOR = {
  Initiation: '#38BDF8', Design: '#A78BFA', Build: '#FFB800',
  Test: '#FB923C', Cutover: '#F472B6', 'Partially Live': '#4ADE80',
  'Post-Production': '#00bcff', Consulting: '#818CF8',
  'Pending Support Transition': '#6B7280',
};

const PRE_LIVE_PHASES = ['Initiation', 'Design', 'Build', 'Test', 'Cutover'];

// Estas reglas son la única definición que usan los KPI, las listas, las alertas y el
// panel de detalle, para que todas las pantallas cuenten los mismos proyectos.

export const isLive = (p) => !!p.finalGoLiveDate;

// Horas usadas y % del presupuesto; null si el proyecto no tiene presupuesto.
export const hoursUsed = (p) => (p.budgetedHours > 0 ? p.budgetedHours - (p.contractedHoursRem || 0) : null);
export const hoursUsedPct = (p) => (p.budgetedHours > 0 ? (hoursUsed(p) / p.budgetedHours) * 100 : null);

export const isOutOfHours = (p) => p.budgetedHours > 0 && (p.contractedHoursRem || 0) <= 0;

// Días de atraso respecto del go-live objetivo, para un proyecto Active que no ha salido en vivo; si no, 0.
export const overdueDays = (p, today) => (
  p.projectState === 'Active' && !isLive(p) && p.targetGoLiveDate && p.targetGoLiveDate < today
    ? dayDiff(p.targetGoLiveDate, today) : 0
);
export const isOverdue = (p, today) => overdueDays(p, today) > 0;

// Mismos umbrales que las alertas: amarillo desde 90% del presupuesto, rojo desde 100%.
export const hoursColor = (pct) => (pct >= 100 ? '#F87171' : pct >= 90 ? '#FFB800' : '#00bcff');

// Columnas para "Export to Excel": [encabezado, valor(proyecto)].
export const PROJECT_EXPORT_COLUMNS = [
  ['Project ID', p => p.projectId || p.id],
  ['Account', p => p.accountName],
  ['Project', p => p.projectName],
  ['State', p => p.projectState],
  ['Health', p => p.health],
  ['Phase', p => p.currentPhase],
  ['Owner', p => p.projectOwner],
  ['Manager', p => p.projectOwnerManager],
  ['Target go-live', p => p.targetGoLiveDate],
  ['Final go-live', p => p.finalGoLiveDate],
  ['Budgeted hours', p => p.budgetedHours],
  ['Hours remaining', p => p.contractedHoursRem],
  ['Booking value (USD)', p => p.bookingValue],
  ['Escalated', p => (p.isEscalated ? 'Yes' : 'No')],
];

// Valores distintos y no vacíos de un campo, ordenados, para los filtros.
export const uniqueSorted = (projects, key) => [...new Set(projects.map(p => p[key]).filter(Boolean))].sort();

// Búsqueda de texto en los campos indicados, sin distinguir mayúsculas.
export const SEARCH_FIELDS = ['accountName', 'projectName', 'projectId'];
export const matchesSearch = (p, query, fields = SEARCH_FIELDS) => {
  if (!query) return true;
  const q = query.toLowerCase();
  return fields.some(f => p[f]?.toLowerCase().includes(q));
};

// Tipos de alerta, en el orden en que los muestra la página Alerts. `data` marca las que
// se resuelven actualizando Salesforce y no trabajando en el proyecto.
export const ALERT_TYPES = [
  { code: 'escalated',    label: 'Escalated' },
  { code: 'overdue',      label: 'Go-live overdue' },
  { code: 'hours',        label: 'Hours nearly used, not live' },
  { code: 'mandate',      label: 'Mandate due' },
  { code: 'liveActive',   label: 'Live but still Active' },
  { code: 'liveNoHours',  label: 'Live, no hours left' },
  { code: 'onHoldResume', label: 'On hold, resume date passed' },
  { code: 'onHoldNoDate', label: 'On hold, no resume date', data: true },
  { code: 'greenOverdue', label: 'Green but overdue',       data: true },
  { code: 'noTarget',     label: 'No target go-live',       data: true },
  { code: 'livePhase',    label: 'Live, pre-live phase',    data: true },
];

// Motivos por los que un proyecto necesita atención, el más grave primero.
export const projectAlerts = (p, today) => {
  const alerts = [];
  const add = (code, level, text) => alerts.push({ code, level, text });
  const active = p.projectState === 'Active';
  const live = isLive(p);
  const late = overdueDays(p, today);
  const pctUsed = hoursUsedPct(p);

  if (p.isEscalated) add('escalated', 'red', 'Escalated');
  if (late) add('overdue', late > 90 ? 'red' : 'amber', `Go-live overdue by ${late} days (target ${p.targetGoLiveDate})`);
  if (late && p.health === 'Green') add('greenOverdue', 'amber', 'Health is Green but the go-live date has passed');
  if (pctUsed !== null && pctUsed >= 90 && !live && p.projectState !== 'Closed') {
    add('hours', pctUsed >= 100 ? 'red' : 'amber', `${Math.round(pctUsed)}% of budgeted hours used and not live yet`);
  }
  if (p.projectState === 'On Hold') {
    if (p.resumeDate && p.resumeDate < today) add('onHoldResume', 'amber', `On hold: estimated resume date ${p.resumeDate} has passed`);
    else if (!p.resumeDate) add('onHoldNoDate', 'amber', 'On hold without an estimated resume date');
  }
  if (p.mandateDueDate && !live && dayDiff(today, p.mandateDueDate) <= 30) {
    const d = dayDiff(today, p.mandateDueDate);
    add('mandate', d < 0 ? 'red' : 'amber', d < 0 ? `Mandate due date passed ${-d} days ago` : `Mandate due in ${d} days`);
  }
  if (active && !live && !p.targetGoLiveDate) add('noTarget', 'amber', 'No target go-live date in Salesforce');

  // Ya está en vivo: el proyecto debería estar cerrándose, no seguir como Active.
  if (active && live) {
    const liveDays = dayDiff(p.finalGoLiveDate, today);
    if (liveDays > 30) {
      add('liveActive', liveDays > 90 ? 'red' : 'amber', `Live since ${p.finalGoLiveDate} (${liveDays} days) and still Active: close it or move it to support`);
    }
    if (isOutOfHours(p)) add('liveNoHours', 'amber', 'No contracted hours left and still Active');
    if (PRE_LIVE_PHASES.includes(p.currentPhase)) add('livePhase', 'amber', `Has a go-live date but the phase still says ${p.currentPhase}`);
  }
  return alerts;
};

// Devuelve YYYY-MM-DD. Acepta números de serie de Excel, fechas ISO y el
// texto M/D/YYYY que escribe el export de Salesforce.
export const excelDateToStr = (v) => {
  if (typeof v === 'number' && v > 0) {
    return new Date(Math.round((v - 25569) * 86400 * 1000)).toISOString().split('T')[0];
  }
  const s = String(v ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  const [, month, day, year] = m;
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
};
