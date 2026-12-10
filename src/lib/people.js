// Una persona a lo largo de los meses de utilización y en el backlog de proyectos.
import { summarize } from './utilization.js';

// Palabras de un nombre, sin tildes ni mayúsculas: "Franca, Vinícius da Silva" -> [franca, vinicius, da, silva].
export const nameTokens = (s) => String(s ?? '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .split(/[^a-z]+/).filter(t => t.length >= 2);

// Salesforce escribe "Vinicius Franca" o "ramon decarvalho"; el reporte de utilización
// "Franca, Vinicius da Silva" o "de Carvalho, Ramon". Calza si cada palabra del nombre de
// Salesforce (al menos dos) está en el nombre del empleado, o pegada dentro de él
// ("decarvalho" en "de carvalho"). Es un cruce por nombre: puede fallar con nombres raros.
export const matchesPerson = (sfName, employee) => {
  const tokens = nameTokens(sfName);
  if (tokens.length < 2) return false;
  const emp = nameTokens(employee);
  const set = new Set(emp);
  const joined = emp.join('');
  return tokens.every(t => set.has(t) || (t.length >= 4 && joined.includes(t)));
};

export const PROJECT_ROLES = [
  ['projectOwner', 'Project owner'],
  ['solutionsConsultant', 'Cloud solution consultant'],
  ['technicalResource', 'SAP technical consultant'],
  ['sapSolutionConsultant', 'SAP solution consultant'],
];

// Primer nombre de pila en el formato del reporte ("Tapia Jarpa, Andres Raimundo" -> andres).
const givenName = (employee) => nameTokens(String(employee).split(',')[1] ?? '')[0] ?? null;

// Si un nombre de Salesforce calza con varios empleados ("Andres Tapia" con "Tapia Jarpa,
// Andres" y con "Tapia Benavides, Mario Andres"), se queda con los que tienen ese primer
// nombre de pila. Sin `allEmployees` no se puede desempatar y se acepta el calce.
const isThisPerson = (sfName, employee, allEmployees) => {
  if (!matchesPerson(sfName, employee)) return false;
  if (!allEmployees) return true;
  const rivals = allEmployees.filter(e => e !== employee && matchesPerson(sfName, e));
  if (!rivals.length) return true;
  const first = nameTokens(sfName)[0];
  const byGiven = [employee, ...rivals].filter(e => givenName(e) === first);
  return !byGiven.length || byGiven.includes(employee);
};

// Proyectos del backlog donde aparece la persona, con su rol en cada uno. Los activos primero.
export const projectsForPerson = (projects, employee, allEmployees) => projects
  .map(p => ({ project: p, roles: PROJECT_ROLES.filter(([k]) => isThisPerson(p[k], employee, allEmployees)).map(([, label]) => label) }))
  .filter(x => x.roles.length)
  .sort((a, b) => (a.project.projectState === 'Active' ? 0 : 1) - (b.project.projectState === 'Active' ? 0 : 1)
    || String(a.project.accountName || '').localeCompare(String(b.project.accountName || '')));

// Misma persona en dos registros: por email si ambos lo tienen (los meses cargados antes
// no lo traen), si no por nombre.
export const samePerson = (a, b) => (a.email && b.email ? a.email === b.email : a.employee === b.employee);

// Un punto por mes, del más antiguo al más nuevo: utilización, attainment y su meta.
export const personMonths = (entries, person) => entries
  .filter(e => samePerson(e, person))
  .sort((a, b) => a.month.localeCompare(b.month))
  .map(e => {
    const s = summarize([{ ...e, isNonBillableTeam: false }]);
    return {
      month: e.month, entry: e,
      util: s.util, attainment: s.attainment, billable: s.billable, available: s.available, total: e.hours || 0,
      // El reporte trae la meta como fracción (0.75); por si algún archivo la trae como 75.
      targetUtil: e.utilizationTargetPct ? (e.utilizationTargetPct <= 1.5 ? e.utilizationTargetPct * 100 : e.utilizationTargetPct) : null,
    };
  });
