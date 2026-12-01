// Antes de que cada carga de proyectos reemplace el backlog, el backlog anterior se guarda
// como foto, para que la app pueda mostrar qué cambió entre cargas.

export const HISTORY_COLLECTION = 'ps_projects_history';
export const MAX_SNAPSHOTS = 52;

// Solo los campos que necesitan el reporte de cambios y el historial del proyecto.
export const HISTORY_FIELDS = [
  'accountName', 'projectName', 'projectOwner', 'projectOwnerManager',
  'projectState', 'health', 'healthIssue', 'currentPhase', 'onHoldReason',
  'targetGoLiveDate', 'finalGoLiveDate', 'budgetedHours', 'contractedHoursRem',
  'isEscalated', 'bookingValue',
];

// El id de la foto es el día en que se cargó ese backlog: si hay varias cargas el
// mismo día queda solo la última, para no gastar los 52 espacios.
const DAY_MS = 864e5;

export const buildSnapshot = (docs, now = Date.now()) => {
  // Ignora fechas que faltan, son inválidas o están en el futuro (un valor malo
  // haría fallar toISOString y bloquearía todas las cargas siguientes).
  const uploadedAt = docs.reduce((max, d) => {
    const ts = Number(d.uploadedAt);
    return Number.isFinite(ts) && ts > 0 && ts <= now + DAY_MS && ts > max ? ts : max;
  }, 0) || now;
  const projects = {};
  for (const d of docs) {
    const compact = {};
    for (const f of HISTORY_FIELDS) if (d[f] !== undefined) compact[f] = d[f];
    projects[d.id] = compact;
  }
  const takenAt = new Date(uploadedAt).toISOString();
  return { id: takenAt.slice(0, 10), data: { takenAt, count: docs.length, projects } };
};

export const snapshotProjects = async (store, now) => {
  const previous = await store.getDocs('ps_projects_v1');
  if (!previous.length) return;
  const snap = buildSnapshot(previous, now);
  await store.putDoc(HISTORY_COLLECTION, snap.id, snap.data);
  // Solo hacen falta los ids: se piden sin los proyectos, que son lo pesado de cada foto.
  const all = (await store.getDocsWithout(HISTORY_COLLECTION, 'projects')).map(s => s.id).sort();
  const excess = all.slice(0, Math.max(0, all.length - MAX_SNAPSHOTS));
  if (excess.length) await store.deleteDocs(HISTORY_COLLECTION, excess);
};

const newestFirst = (a, b) => b.takenAt.localeCompare(a.takenAt);

// Solo fechas y cantidades; los proyectos vienen con getSnapshot.
export const listSnapshots = async (store) =>
  (await store.getDocsWithout(HISTORY_COLLECTION, 'projects')).sort(newestFirst);

export const getSnapshot = (store, id) => store.getDoc(HISTORY_COLLECTION, id);

// Un proyecto a lo largo de todas las fotos: [{ takenAt, ...campos }], la más nueva primero.
export const projectHistory = async (store, projectId) => {
  const [entries, meta] = await Promise.all([
    store.getNested(HISTORY_COLLECTION, 'projects', projectId),
    listSnapshots(store),
  ]);
  const takenAt = new Map(meta.map(s => [s.id, s.takenAt]));
  return entries.map(e => ({ ...e.value, takenAt: takenAt.get(e.id) })).sort(newestFirst);
};
