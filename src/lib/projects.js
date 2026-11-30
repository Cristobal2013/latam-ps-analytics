export const HEALTH_COLOR = { Green: '#22C55E', Yellow: '#FFB800', Red: '#F87171' };

export const PHASE_COLOR = {
  Initiation: '#38BDF8', Design: '#A78BFA', Build: '#FFB800',
  Test: '#FB923C', Cutover: '#F472B6', 'Partially Live': '#4ADE80',
  'Post-Production': '#00bcff', Consulting: '#818CF8',
  'Pending Support Transition': '#6B7280',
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
