// Before each project upload replaces the backlog, the previous backlog is kept
// as a snapshot so the app can show what changed between uploads.

export const HISTORY_COLLECTION = 'ps_projects_history';
export const MAX_SNAPSHOTS = 52;

// Only the fields the change report and the project history need.
export const HISTORY_FIELDS = [
  'accountName', 'projectName', 'projectOwner', 'projectOwnerManager',
  'projectState', 'health', 'healthIssue', 'currentPhase', 'onHoldReason',
  'targetGoLiveDate', 'finalGoLiveDate', 'budgetedHours', 'contractedHoursRem',
  'isEscalated', 'bookingValue',
];

// The snapshot is dated by when that backlog was uploaded, so re-snapshotting
// the same backlog (e.g. a retried upload) overwrites instead of duplicating.
export const buildSnapshot = (docs, now = Date.now()) => {
  const uploadedAt = Math.max(0, ...docs.map(d => Number(d.uploadedAt) || 0)) || now;
  const projects = {};
  for (const d of docs) {
    const compact = {};
    for (const f of HISTORY_FIELDS) if (d[f] !== undefined) compact[f] = d[f];
    projects[d.id] = compact;
  }
  const takenAt = new Date(uploadedAt).toISOString();
  return { id: takenAt, data: { takenAt, count: docs.length, projects } };
};

export const snapshotProjects = async (store, now) => {
  const previous = await store.getDocs('ps_projects_v1');
  if (!previous.length) return;
  const snap = buildSnapshot(previous, now);
  await store.putDoc(HISTORY_COLLECTION, snap.id, snap.data);
  const all = (await store.getDocs(HISTORY_COLLECTION)).map(s => s.id).sort();
  const excess = all.slice(0, Math.max(0, all.length - MAX_SNAPSHOTS));
  if (excess.length) await store.deleteDocs(HISTORY_COLLECTION, excess);
};

export const listSnapshots = async (store) =>
  (await store.getDocs(HISTORY_COLLECTION)).sort((a, b) => b.takenAt.localeCompare(a.takenAt));
