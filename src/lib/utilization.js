// Utilization = billable ÷ available hours; attainment = billable ÷ target hours.
// Only the billable team counts: people from the "Non Billable Team" sheet are
// listed, and their non-billable hours are shown, but they never move the percentages.

export const NB_CATEGORIES = [
  { key: 'nbSovosInternal',     label: 'Sovos Internal' },
  { key: 'nbTimeOff',           label: 'Time-Off' },
  { key: 'nbCustomerSupport',   label: 'Customer Support' },
  { key: 'nbTraining',          label: 'Training' },
  { key: 'nbSalesScoping',      label: 'Sales & Scoping' },
  { key: 'nbProductDev',        label: 'Product & Dev' },
  { key: 'nbProductIssues',     label: 'Product Issues' },
  { key: 'nbMigration',         label: 'Migration' },
  { key: 'nbMarketing',         label: 'Marketing' },
  { key: 'nbTrainerOnboarding', label: 'Trainer' },
  { key: 'nbLeave',             label: 'Leave' },
];

export const isBillableTeam = (d) => !d.isNonBillableTeam;

const ratio = (part, whole) => (whole > 0 ? (part / whole) * 100 : null);

export const sumOf = (rows, key) => rows.reduce((s, d) => s + (d[key] || 0), 0);

// Totals for a set of entries. `util` and `attainment` are null when there is no denominator.
export const summarize = (rows) => {
  let billable = 0, available = 0, target = 0, total = 0;
  const people = new Set();
  for (const d of rows) {
    if (!isBillableTeam(d)) continue;
    billable  += d.billableHours  || 0;
    available += d.availableHours || 0;
    target    += d.targetHours    || 0;
    total     += d.hours          || 0;
    people.add(d.employee);
  }
  return { billable, available, target, total, headcount: people.size, util: ratio(billable, available), attainment: ratio(billable, target) };
};

// One summary per group, in first-seen order. Each keeps its entries in `items`.
export const summarizeBy = (rows, keyOf) => {
  const groups = new Map();
  for (const d of rows) {
    const k = keyOf(d);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(d);
  }
  return [...groups].map(([name, items]) => ({ name, items, ...summarize(items) }));
};
