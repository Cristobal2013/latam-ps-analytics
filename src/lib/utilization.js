// Utilización = horas facturables ÷ horas disponibles; attainment = facturables ÷ horas meta.
// Solo cuenta el equipo facturable: las personas de la hoja "Non Billable Team" se
// listan y se muestran sus horas no facturables, pero nunca mueven los porcentajes.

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

// Totales de un grupo de registros. `util` y `attainment` son null si no hay denominador.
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

// Colores. Attainment = facturables ÷ meta, así que 100% significa "en la meta" sea cual
// sea la meta de esa persona (75% para la mayoría, 30–65% para algunos roles).
export const ATTAINMENT_OK = 100;
export const ATTAINMENT_WARN = 85;
export const COLOR_OK = '#00bcff', COLOR_WARN = '#FFB800', COLOR_BAD = '#F87171', COLOR_NONE = '#9CA3AF';

export const attainmentColor = (pct) => (
  pct == null ? COLOR_NONE : pct >= ATTAINMENT_OK ? COLOR_OK : pct >= ATTAINMENT_WARN ? COLOR_WARN : COLOR_BAD
);

// Si el archivo no trae meta, se usa la meta general de 75% de utilización.
const DEFAULT_TARGET = 75;

// La utilización se compara con la meta propia del grupo: horas meta ÷ horas disponibles,
// es decir, las metas personales ponderadas por horas. Para una persona es su propia meta.
export const targetUtil = (s) => (s.target > 0 && s.available > 0 ? (s.target / s.available) * 100 : null);

export const utilColor = (s) => {
  if (s.util == null) return COLOR_NONE;
  return attainmentColor(s.attainment ?? (s.util / DEFAULT_TARGET) * 100);
};

export const isOver100 = (s) => s.util != null && s.util > 100;

// Mes anterior a YYYY-MM.
export const previousMonth = (month) => {
  const [y, m] = month.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
};

// Diferencia contra el mes anterior; null si falta alguno de los dos valores.
export const change = (now, prev) => (now == null || prev == null ? null : now - prev);

// Resúmenes del mes anterior por nombre de grupo, para buscar el de cada tarjeta.
export const summariesByName = (rows, keyOf) => new Map(summarizeBy(rows, keyOf).map(g => [g.name, g]));

// Un resumen por grupo, en el orden en que aparecen. Cada uno guarda sus registros en `items`.
export const summarizeBy = (rows, keyOf) => {
  const groups = new Map();
  for (const d of rows) {
    const k = keyOf(d);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(d);
  }
  return [...groups].map(([name, items]) => ({ name, items, ...summarize(items) }));
};
