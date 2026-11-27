export const REGION_COLORS = {
  'LATAM':          '#00bcff',
  'EMEA':           '#FFB800',
  'COE':            '#A78BFA',
  'SUT':            '#FB923C',
  'Trust Services': '#F472B6',
  'UP Consulting':  '#38BDF8',
  'N/A':            '#6B7280',
};

export const NB_COLORS = ['#00bcff','#FFB800','#A78BFA','#FB923C','#F472B6','#38BDF8','#4ADE80','#F87171','#FBBF24','#818CF8','#6B7280'];

export const semaphore = (pct) =>
  pct >= 75 ? '#00bcff' : pct >= 50 ? '#FFB800' : '#F87171';

// Sovos fiscal year starts in July: 2025-07 belongs to FY26.
export const fiscalYear = (month) => {
  if (!month) return null;
  const [y, m] = month.split('-').map(Number);
  return m >= 7 ? y + 1 : y;
};

export const fiscalQuarter = (month) => {
  if (!month) return null;
  const m = parseInt(month.split('-')[1]);
  return m >= 7 && m <= 9 ? 'Q1' : m >= 10 ? 'Q2' : m <= 3 ? 'Q3' : 'Q4';
};

export const QUARTER_MONTHS = { Q1: 'Jul–Sep', Q2: 'Oct–Dec', Q3: 'Jan–Mar', Q4: 'Apr–Jun' };
