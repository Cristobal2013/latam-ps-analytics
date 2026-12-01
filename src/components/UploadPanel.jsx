import { useState, useEffect, useId } from 'react';
import { CheckCircle2, Search, Loader2, AlertTriangle } from 'lucide-react';
import { StatusBox } from './common';

// Flujo de carga común a ambos reportes: elegir archivo -> se lee en el navegador ->
// revisar cantidades y avisos -> confirmar. Nada llega al servidor antes de confirmar.
//
// `read(file)` devuelve { summary: [[etiqueta, valor]], warnings: string[], payload, count }.
// `upload(payload)` lo envía y devuelve el mensaje de éxito.
// `readKey` vuelve a leer el archivo elegido cuando cambia (por ejemplo, el mes del reporte).
const UploadPanel = ({ icon, accent, accentDim, title, subtitle, fileLabel, buttonLabel, extra, read, readKey, upload, onDone }) => {
  const Icon = icon;
  const inputId = useId();
  const [file, setFile]       = useState(null);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy]       = useState(false);
  const [status, setStatus]   = useState(null);

  useEffect(() => {
    if (!file) return undefined;
    let live = true;
    setBusy(true);
    setPreview(null);
    setStatus({ type: 'info', text: 'Reading file…' });
    read(file)
      .then(p => { if (live) { setPreview(p); setStatus(null); } })
      .catch(err => { if (live) setStatus({ type: 'error', text: err.message }); })
      .finally(() => { if (live) setBusy(false); });
    return () => { live = false; };
  // `read` cambia en cada render; lo que decide volver a leer es el archivo y readKey.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file, readKey]);

  const confirm = async () => {
    if (!preview || busy) return;
    setBusy(true);
    setStatus({ type: 'info', text: `Uploading ${preview.count} records…` });
    try {
      const text = await upload(preview.payload);
      setStatus({ type: 'success', text });
      setFile(null);
      setPreview(null);
      await onDone?.();
    } catch (err) {
      console.error(err);
      setStatus({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="animate-in" style={{ maxWidth: 520, margin: '40px auto' }}>
      <div style={{
        background: 'var(--bg-card)', borderRadius: 24, border: '1px solid var(--border)',
        padding: '40px', display: 'flex', flexDirection: 'column', alignItems: 'center',
        position: 'relative', overflow: 'hidden',
      }}>
        <div style={{ position: 'absolute', top: -20, right: -20, opacity: 0.04 }}><Icon size={160} /></div>
        <div style={{ width: 56, height: 56, borderRadius: 16, background: accentDim, display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 20 }}>
          <Icon size={26} style={{ color: accent }} />
        </div>
        <h3 style={{ fontSize: 20, fontWeight: 800, letterSpacing: '-0.03em', color: 'var(--text-1)', margin: '0 0 8px', textAlign: 'center' }}>{title}</h3>
        <p style={{ fontSize: 12, color: 'var(--text-3)', margin: '0 0 24px', textAlign: 'center' }}>{subtitle}</p>

        {extra}

        <input type="file" accept=".xlsx,.xls,.csv" id={inputId} style={{ display: 'none' }}
          onChange={e => { setFile(e.target.files[0] || null); e.target.value = ''; }} />
        <label htmlFor={inputId} style={{
          width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
          padding: '16px', background: '#fff', border: `2px dashed ${file ? accent : 'var(--border)'}`,
          borderRadius: 12, cursor: 'pointer', fontWeight: 700, fontSize: 13,
          color: file ? accent : 'var(--text-3)', transition: 'all 0.2s', fontFamily: 'Outfit, sans-serif',
        }}>
          {file ? <CheckCircle2 size={18} /> : <Search size={18} />}
          {file ? file.name : fileLabel}
        </label>

        {preview && (
          <div className="animate-in" style={{ width: '100%', marginTop: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ background: '#F8F7F4', borderRadius: 12, padding: '12px 14px', display: 'grid', gridTemplateColumns: '1fr auto', gap: '6px 12px' }}>
              {preview.summary.map(([label, value]) => (
                <div key={label} style={{ display: 'contents' }}>
                  <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-2)' }}>{label}</span>
                  <span className="font-data" style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-1)', textAlign: 'right' }}>{value}</span>
                </div>
              ))}
            </div>
            {preview.warnings.map(w => (
              <div key={w} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: 10, padding: '9px 12px' }}>
                <AlertTriangle size={13} style={{ color: '#D97706', flexShrink: 0, marginTop: 1 }} />
                <span style={{ fontSize: 11, fontWeight: 600, color: '#92400E' }}>{w}</span>
              </div>
            ))}
          </div>
        )}

        {preview && (
          <button onClick={confirm} disabled={busy} style={{
            marginTop: 16, width: '100%', padding: '14px',
            background: busy ? '#F0EEE9' : '#0A0A0A', color: busy ? 'var(--text-3)' : '#fff',
            borderRadius: 12, border: 'none', cursor: busy ? 'not-allowed' : 'pointer',
            fontSize: 13, fontWeight: 800, fontFamily: 'Outfit, sans-serif', letterSpacing: '-0.01em',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, transition: 'all 0.2s',
          }}>
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Icon size={16} />}
            {busy ? 'Working…' : `${buttonLabel} (${preview.count})`}
          </button>
        )}

        <StatusBox status={status} />
      </div>
    </div>
  );
};

export default UploadPanel;
