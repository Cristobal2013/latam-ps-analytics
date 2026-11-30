import { dayDiff } from './format.js';

export const HEALTH_COLOR = { Green: '#22C55E', Yellow: '#FFB800', Red: '#F87171' };

export const PHASE_COLOR = {
  Initiation: '#38BDF8', Design: '#A78BFA', Build: '#FFB800',
  Test: '#FB923C', Cutover: '#F472B6', 'Partially Live': '#4ADE80',
  'Post-Production': '#00bcff', Consulting: '#818CF8',
  'Pending Support Transition': '#6B7280',
};

const PRE_LIVE_PHASES = ['Initiation', 'Design', 'Build', 'Test', 'Cutover'];

// The rules below are the single definition used by KPIs, lists, alerts and the
// detail panel, so every screen counts the same projects.

export const isLive = (p) => !!p.finalGoLiveDate;

// Hours used and % of budget; null when the project has no budget.
export const hoursUsed = (p) => (p.budgetedHours > 0 ? p.budgetedHours - (p.contractedHoursRem || 0) : null);
export const hoursUsedPct = (p) => (p.budgetedHours > 0 ? (hoursUsed(p) / p.budgetedHours) * 100 : null);

export const isOutOfHours = (p) => p.budgetedHours > 0 && (p.contractedHoursRem || 0) <= 0;

// Days past the target go-live for an Active project that has not gone live; 0 otherwise.
export const overdueDays = (p, today) => (
  p.projectState === 'Active' && !isLive(p) && p.targetGoLiveDate && p.targetGoLiveDate < today
    ? dayDiff(p.targetGoLiveDate, today) : 0
);
export const isOverdue = (p, today) => overdueDays(p, today) > 0;

// Same thresholds as the alerts: amber from 90% of the budget, red from 100%.
export const hoursColor = (pct) => (pct >= 100 ? '#F87171' : pct >= 90 ? '#FFB800' : '#00bcff');

// Distinct non-empty values of a field, sorted, for filter dropdowns.
export const uniqueSorted = (projects, key) => [...new Set(projects.map(p => p[key]).filter(Boolean))].sort();

// Case-insensitive text search over the given fields.
export const SEARCH_FIELDS = ['accountName', 'projectName', 'projectId'];
export const matchesSearch = (p, query, fields = SEARCH_FIELDS) => {
  if (!query) return true;
  const q = query.toLowerCase();
  return fields.some(f => p[f]?.toLowerCase().includes(q));
};

// Reasons a project needs attention, most serious first.
export const projectAlerts = (p, today) => {
  const alerts = [];
  const active = p.projectState === 'Active';
  const live = isLive(p);
  const late = overdueDays(p, today);
  const pctUsed = hoursUsedPct(p);

  if (p.isEscalated) alerts.push({ level: 'red', text: 'Escalated' });
  if (late) alerts.push({ level: late > 90 ? 'red' : 'amber', text: `Go-live overdue by ${late} days (target ${p.targetGoLiveDate})` });
  if (late && p.health === 'Green') alerts.push({ level: 'amber', text: 'Health is Green but the go-live date has passed' });
  if (pctUsed !== null && pctUsed >= 90 && !live && p.projectState !== 'Closed') {
    alerts.push({ level: pctUsed >= 100 ? 'red' : 'amber', text: `${Math.round(pctUsed)}% of budgeted hours used and not live yet` });
  }
  if (p.projectState === 'On Hold') {
    if (p.resumeDate && p.resumeDate < today) alerts.push({ level: 'amber', text: `On hold: estimated resume date ${p.resumeDate} has passed` });
    else if (!p.resumeDate) alerts.push({ level: 'amber', text: 'On hold without an estimated resume date' });
  }
  if (p.mandateDueDate && !live && dayDiff(today, p.mandateDueDate) <= 30) {
    const d = dayDiff(today, p.mandateDueDate);
    alerts.push({ level: d < 0 ? 'red' : 'amber', text: d < 0 ? `Mandate due date passed ${-d} days ago` : `Mandate due in ${d} days` });
  }
  if (active && !live && !p.targetGoLiveDate) alerts.push({ level: 'amber', text: 'No target go-live date in Salesforce' });

  // Already live: the project should be wrapping up, not lingering as Active.
  if (active && live) {
    const liveDays = dayDiff(p.finalGoLiveDate, today);
    if (liveDays > 30) {
      alerts.push({ level: liveDays > 90 ? 'red' : 'amber', text: `Live since ${p.finalGoLiveDate} (${liveDays} days) and still Active: close it or move it to support` });
    }
    if (isOutOfHours(p)) {
      alerts.push({ level: 'amber', text: 'No contracted hours left and still Active' });
    }
    if (PRE_LIVE_PHASES.includes(p.currentPhase)) {
      alerts.push({ level: 'amber', text: `Has a go-live date but the phase still says ${p.currentPhase}` });
    }
  }
  return alerts;
};

// Returns YYYY-MM-DD. Accepts Excel serial numbers, ISO dates and the
// M/D/YYYY text that the Salesforce export writes.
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
