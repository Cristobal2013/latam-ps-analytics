// Cada cuánto conviene descargar un respaldo, además de después de cada carga.
export const BACKUP_MAX_AGE_DAYS = 7;
const DAY_MS = 864e5;

// El respaldo está al día si existe, tiene menos de una semana y es posterior a la última carga.
export const backupIsStale = (lastBackupAt, lastUploadTs, now = Date.now()) => {
  if (!lastBackupAt) return true;
  const t = Date.parse(lastBackupAt);
  return now - t > BACKUP_MAX_AGE_DAYS * DAY_MS || (lastUploadTs || 0) > t;
};
