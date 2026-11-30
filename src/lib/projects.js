export const HEALTH_COLOR = { Green: '#22C55E', Yellow: '#FFB800', Red: '#F87171' };

export const PHASE_COLOR = {
  Initiation: '#38BDF8', Design: '#A78BFA', Build: '#FFB800',
  Test: '#FB923C', Cutover: '#F472B6', 'Partially Live': '#4ADE80',
  'Post-Production': '#00bcff', Consulting: '#818CF8',
  'Pending Support Transition': '#6B7280',
};

export const todayStr = () => new Date().toISOString().split('T')[0];

const PRE_LIVE_PHASES = ['Initiation', 'Design', 'Build', 'Test', 'Cutover'];

const dayDiff = (from, to) => Math.round((new Date(to) - new Date(from)) / 864e5);

// Reasons a project needs attention, most serious first.
export const projectAlerts = (p, today) => {
  const alerts = [];
  const active = p.projectState === 'Active';
  const live = !!p.finalGoLiveDate;
  const overdueDays = active && !live && p.targetGoLiveDate && p.targetGoLiveDate < today ? dayDiff(p.targetGoLiveDate, today) : 0;
  const pctUsed = p.budgetedHours > 0 ? ((p.budgetedHours - (p.contractedHoursRem || 0)) / p.budgetedHours) * 100 : null;

  if (p.isEscalated) alerts.push({ level: 'red', text: 'Escalated' });
  if (overdueDays) alerts.push({ level: overdueDays > 90 ? 'red' : 'amber', text: `Go-live overdue by ${overdueDays} days (target ${p.targetGoLiveDate})` });
  if (overdueDays && p.health === 'Green') alerts.push({ level: 'amber', text: 'Health is Green but the go-live date has passed' });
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
    if (p.budgetedHours > 0 && (p.contractedHoursRem || 0) <= 0) {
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
