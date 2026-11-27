export const HEALTH_COLOR = { Green: '#22C55E', Yellow: '#FFB800', Red: '#F87171' };

export const PHASE_COLOR = {
  Initiation: '#38BDF8', Design: '#A78BFA', Build: '#FFB800',
  Test: '#FB923C', Cutover: '#F472B6', 'Partially Live': '#4ADE80',
  'Post-Production': '#00bcff', Consulting: '#818CF8',
  'Pending Support Transition': '#6B7280',
};

export const excelDateToStr = (n) => {
  if (!n || typeof n !== 'number') return null;
  return new Date(Math.round((n - 25569) * 86400 * 1000)).toISOString().split('T')[0];
};
