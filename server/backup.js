// Respaldo completo de la base en un solo archivo JSON, y su restauración.
// Replit es la única copia en línea: el admin descarga este archivo y lo guarda (p. ej. en OneDrive).
import { HISTORY_COLLECTION } from './history.js';

export const BACKUP_APP = 'ps-analytics';
export const BACKUP_VERSION = 1;
export const META_COLLECTION = 'ps_meta';
const META_ID = 'backup';

// Colecciones que entran al respaldo. El historial de proyectos es opcional al restaurar.
export const backupCollections = (dataCollections) => [...dataCollections, HISTORY_COLLECTION];

export const buildBackup = async (store, dataCollections, now = Date.now()) => {
  const collections = {};
  for (const name of backupCollections(dataCollections)) collections[name] = await store.getDocs(name);
  return { app: BACKUP_APP, version: BACKUP_VERSION, createdAt: new Date(now).toISOString(), collections };
};

export const countDocs = (backup) =>
  Object.fromEntries(Object.entries(backup.collections).map(([name, docs]) => [name, docs.length]));

// Devuelve un mensaje si el archivo no es un respaldo válido de esta app; null si está bien.
export const backupError = (backup, dataCollections) => {
  if (!backup || typeof backup !== 'object') return 'The file is not a backup.';
  if (backup.app !== BACKUP_APP) return 'This file is not a PS Analytics backup.';
  if (backup.version !== BACKUP_VERSION) return `Unsupported backup version: ${backup.version}.`;
  const cols = backup.collections;
  if (!cols || typeof cols !== 'object') return 'The backup has no data.';
  const allowed = backupCollections(dataCollections);
  const unknown = Object.keys(cols).filter(n => !allowed.includes(n));
  if (unknown.length) return `Unknown collections in backup: ${unknown.join(', ')}.`;
  for (const name of dataCollections) if (!Array.isArray(cols[name])) return `The backup is missing "${name}".`;
  for (const [name, docs] of Object.entries(cols)) {
    if (!Array.isArray(docs)) return `"${name}" must be a list.`;
    if (docs.some(d => !d || typeof d !== 'object' || typeof d.id !== 'string' || !d.id)) return `"${name}" has documents without an id.`;
  }
  return null;
};

// Reemplaza cada colección del respaldo completa. Las que no vienen (historial) quedan como están.
export const restoreBackup = async (store, backup) => {
  for (const [name, docs] of Object.entries(backup.collections)) {
    await store.replaceDocs(name, docs.map(({ id, ...data }) => ({ id, data })));
  }
  return countDocs(backup);
};

export const getBackupStatus = async (store) => {
  const meta = await store.getDoc(META_COLLECTION, META_ID);
  return { lastBackupAt: meta?.lastBackupAt ?? null, counts: meta?.counts ?? null };
};

export const recordBackup = (store, backup) =>
  store.putDoc(META_COLLECTION, META_ID, { lastBackupAt: backup.createdAt, counts: countDocs(backup) });
