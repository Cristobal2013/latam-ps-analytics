import { useState } from 'react';
import { DatabaseBackup, Download, RotateCcw, Loader2, AlertTriangle } from 'lucide-react';
import { api } from '../lib/api';
import { BACKUP_MAX_AGE_DAYS, backupIsStale } from '../lib/backup';

const DAY_MS = 864e5;
const LABELS = { ps_entries_v2: 'utilization records', ps_projects_v1: 'projects', ps_projects_history: 'backlog snapshots' };

const ago = (iso) => {
  const days = Math.floor((Date.now() - Date.parse(iso)) / DAY_MS);
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
};
const when = (iso) => new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const countsText = (counts) => Object.entries(counts || {}).map(([k, n]) => `${n.toLocaleString('en-US')} ${LABELS[k] || k}`).join(' · ');

const card = { background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 16, padding: 24, display: 'flex', flexDirection: 'column', gap: 14 };
const btn = (primary, disabled) => ({
  display: 'flex', alignItems: 'center', gap: 8, alignSelf: 'flex-start', fontFamily: 'Outfit, sans-serif', fontSize: 13, fontWeight: 700,
  border: primary ? 'none' : '1px solid var(--border)', borderRadius: 9, padding: '10px 16px', cursor: disabled ? 'default' : 'pointer',
  background: disabled ? '#E5E3DC' : primary ? 'var(--accent)' : '#fff', color: disabled ? 'var(--text-3)' : primary ? '#fff' : 'var(--text-1)',
});
const message = (ok) => ({
  fontSize: 12, fontWeight: 600, margin: 0, borderRadius: 10, padding: '10px 12px',
  color: ok ? '#166534' : '#991B1B', background: ok ? '#F0FDF4' : '#FEF2F2', border: `1px solid ${ok ? '#BBF7D0' : '#FECACA'}`,
});

const BackupView = ({ status, lastUploadTs, onBackedUp, onRestored }) => {
  const [busy, setBusy] = useState(null); // 'download' | 'restore'
  const [result, setResult] = useState(null); // { ok, text }
  const [file, setFile] = useState(null); // { name, backup, error }
  const [confirm, setConfirm] = useState(false);
  const stale = backupIsStale(status?.lastBackupAt, lastUploadTs);

  const download = async () => {
    setBusy('download'); setResult(null);
    try {
      const name = await api.downloadBackup();
      setResult({ ok: true, text: `Downloaded ${name}. Save it in OneDrive or another safe place.` });
      await onBackedUp?.();
    } catch (err) { setResult({ ok: false, text: err.message }); }
    setBusy(null);
  };

  const pick = async (f) => {
    setResult(null); setConfirm(false);
    if (!f) return setFile(null);
    try {
      const backup = JSON.parse(await f.text());
      const error = backup?.app !== 'ps-analytics' || !backup.collections ? 'This file is not a PS Analytics backup.' : null;
      setFile({ name: f.name, backup, error });
    } catch {
      setFile({ name: f.name, error: 'The file could not be read as JSON.' });
    }
  };

  const restore = async () => {
    setBusy('restore'); setResult(null);
    try {
      // Antes de reemplazar nada se descarga una copia de lo que hay ahora, por si hay que volver atrás.
      await api.downloadBackup();
      const { restored } = await api.restoreBackup(file.backup);
      setResult({ ok: true, text: `Restored: ${countsText(restored)}. A copy of the previous data was downloaded first.` });
      setFile(null); setConfirm(false);
      await onRestored?.();
    } catch (err) { setResult({ ok: false, text: err.message }); }
    setBusy(null);
  };

  const fileCounts = file?.backup?.collections && Object.fromEntries(Object.entries(file.backup.collections).map(([k, v]) => [k, Array.isArray(v) ? v.length : 0]));

  return (
    <div className="animate-in" style={{ maxWidth: 760, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={card}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <DatabaseBackup size={18} style={{ color: 'var(--accent)' }} />
          <h3 style={{ fontSize: 15, fontWeight: 800, margin: 0 }}>Download a backup</h3>
        </div>
        <p style={{ fontSize: 12, color: 'var(--text-2)', margin: 0 }}>
          One .json file with everything in the database: utilization months (with weekly detail), projects and backlog history.
          Replit is the only online copy, so download one after each upload or at least every {BACKUP_MAX_AGE_DAYS} days and keep it in OneDrive.
        </p>
        <div style={{ fontSize: 12, color: stale ? '#B45309' : 'var(--text-2)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
          {stale && <AlertTriangle size={14} />}
          {status?.lastBackupAt
            ? <>Last backup: {when(status.lastBackupAt)} ({ago(status.lastBackupAt)}){stale && (lastUploadTs > Date.parse(status.lastBackupAt) ? ' · there are uploads after it' : ' · more than a week old')}</>
            : 'No backup downloaded yet.'}
        </div>
        {status?.counts && <p style={{ fontSize: 11, color: 'var(--text-3)', margin: 0 }}>It had {countsText(status.counts)}.</p>}
        <button onClick={download} disabled={!!busy} style={btn(true, !!busy)}>
          {busy === 'download' ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />} Download backup
        </button>
      </div>

      <div style={card}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <RotateCcw size={18} style={{ color: '#B45309' }} />
          <h3 style={{ fontSize: 15, fontWeight: 800, margin: 0 }}>Restore from a backup</h3>
        </div>
        <p style={{ fontSize: 12, color: 'var(--text-2)', margin: 0 }}>
          Replaces <strong>all</strong> current utilization and project data with the file&apos;s. Use it only to undo a mistake (a wrong upload, lost data).
          A backup of the current data is downloaded automatically before restoring.
        </p>
        <input type="file" accept=".json,application/json" onChange={e => pick(e.target.files?.[0])} disabled={!!busy} style={{ fontSize: 12 }} />
        {file?.error && <p style={message(false)}>{file.name}: {file.error}</p>}
        {file && !file.error && (
          <>
            <p style={{ fontSize: 12, color: 'var(--text-2)', margin: 0 }}>
              <strong>{file.name}</strong>{file.backup.createdAt && <> · made {when(file.backup.createdAt)}</>} · {countsText(fileCounts)}
            </p>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 600, color: 'var(--text-1)' }}>
              <input type="checkbox" checked={confirm} onChange={e => setConfirm(e.target.checked)} disabled={!!busy} />
              I understand that the current data will be replaced
            </label>
            <button onClick={restore} disabled={!confirm || !!busy} style={btn(false, !confirm || !!busy)}>
              {busy === 'restore' ? <Loader2 size={15} className="animate-spin" /> : <RotateCcw size={15} />} Restore this backup
            </button>
          </>
        )}
      </div>

      {result && <p style={message(result.ok)}>{result.text}</p>}
    </div>
  );
};

export default BackupView;
