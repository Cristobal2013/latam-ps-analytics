import { useState, useEffect, useRef } from 'react';
import { ChevronRight, AlertCircle, Download } from 'lucide-react';
import { change } from '../lib/utilization';

const filterLabel = { fontSize: 9, fontWeight: 700, color: 'var(--text-3)', letterSpacing: '0.1em', textTransform: 'uppercase', paddingLeft: 2 };

export const FilterControl = ({ label, value, options, onChange }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
    <label style={filterLabel}>{label}</label>
    <div style={{ position: 'relative' }}>
      <select value={value} onChange={e => onChange(e.target.value)} style={{
        fontFamily: 'Outfit, sans-serif', fontSize: 12, fontWeight: 600,
        color: 'var(--text-1)', background: '#fff',
        border: '1px solid var(--border)', borderRadius: 8,
        padding: '7px 28px 7px 10px', outline: 'none', cursor: 'pointer',
        minWidth: 120, appearance: 'none',
      }}>
        {options.map(o => <option key={o} value={o}>{o}</option>)}
      </select>
      <ChevronRight size={12} style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%) rotate(90deg)', color: 'var(--text-3)', pointerEvents: 'none' }} />
    </div>
  </div>
);

export const SearchBox = ({ value, onChange, placeholder, width = 200 }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
    <label style={filterLabel}>Search</label>
    <input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} aria-label="Search" style={{
      fontFamily: 'Outfit, sans-serif', fontSize: 12, fontWeight: 500, color: 'var(--text-1)', background: 'var(--bg-card)',
      border: '1px solid var(--border)', borderRadius: 8, padding: '7px 12px', outline: 'none', width,
    }} />
  </div>
);

// Cambio contra el mes anterior: "▲ 3.2 pp" en verde o "▼ 1.0 pp" en rojo. Los porcentajes
// se comparan en puntos (pp); horas y personas en unidades, sin color (subir no es bueno ni malo).
// No muestra nada si falta el valor del mes anterior (p. ej. alguien que entró este mes).
export const Delta = ({ now, prev, unit = 'pp', month, size = 10 }) => {
  const d = change(now, prev);
  if (d == null) return null;
  const isPct = unit === 'pp';
  const digits = isPct ? 1 : 0;
  const shown = Math.abs(d).toFixed(digits);
  const flat = Number(shown) === 0;
  const color = flat || !isPct ? 'var(--text-3)' : d > 0 ? '#16A34A' : '#DC2626';
  const prevText = isPct ? `${prev.toFixed(1)}%` : `${prev.toFixed(0)}${unit}`;
  return (
    <span className="font-data" title={`${month || 'Previous month'}: ${prevText}`} style={{ fontSize: size, fontWeight: 700, color, whiteSpace: 'nowrap' }}>
      {flat ? '= ' : d > 0 ? '▲ ' : '▼ '}{flat ? '' : `${shown}${isPct ? ' pp' : unit}`}
    </span>
  );
};

// Carga el generador de Excel solo cuando alguien exporta, para no hacer más lenta la primera carga.
export const ExportButton = ({ name, rows, columns, label = 'Export to Excel' }) => (
  <button disabled={!rows.length} title={`Download ${rows.length} rows as .xlsx`}
    onClick={async () => { const { downloadXlsx } = await import('../lib/exportXlsx'); downloadXlsx(name, rows, columns); }}
    style={{
      display: 'flex', alignItems: 'center', gap: 6, fontFamily: 'Outfit, sans-serif', fontSize: 11, fontWeight: 700,
      color: rows.length ? 'var(--text-1)' : 'var(--text-3)', background: 'var(--bg-card)', border: '1px solid var(--border)',
      borderRadius: 8, padding: '7px 12px', cursor: rows.length ? 'pointer' : 'default', whiteSpace: 'nowrap',
    }}>
    <Download size={13} />{label}
  </button>
);

// Lista desplegable con casillas; sin nada marcado significa "Todos".
export const MultiSelect = ({ label, selected, options, onChange, allLabel = 'All managers' }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const onClick = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const toggle = (opt) => {
    if (opt === 'All') { onChange([]); return; }
    onChange(selected.includes(opt) ? selected.filter(s => s !== opt) : [...selected, opt]);
  };

  const summary = selected.length === 0 ? 'All' : selected.length === 1 ? selected[0] : `${selected.length} selected`;
  const hasSelection = selected.length > 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }} ref={ref}>
      <label style={filterLabel}>{label}</label>
      <div style={{ position: 'relative' }}>
        <button onClick={() => setOpen(o => !o)} style={{
          fontFamily: 'Outfit, sans-serif', fontSize: 12, fontWeight: 600,
          color: hasSelection ? 'var(--accent)' : 'var(--text-1)',
          background: hasSelection ? 'var(--accent-dim)' : '#fff',
          border: `1px solid ${hasSelection ? 'var(--accent)' : 'var(--border)'}`,
          borderRadius: 8, padding: '7px 28px 7px 10px', outline: 'none', cursor: 'pointer',
          minWidth: 140, textAlign: 'left', display: 'flex', alignItems: 'center', gap: 6,
        }}>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 130 }}>{summary}</span>
          <ChevronRight size={12} style={{
            position: 'absolute', right: 8, top: '50%',
            transform: `translateY(-50%) rotate(${open ? '-90' : '90'}deg)`,
            color: 'var(--text-3)', transition: 'transform 0.15s',
          }} />
        </button>
        {open && (
          <div style={{
            position: 'absolute', top: '100%', left: 0, zIndex: 100, marginTop: 4, background: 'white',
            border: '1px solid var(--border)', borderRadius: 10, boxShadow: '0 8px 24px rgba(10,14,51,0.12)',
            minWidth: 200, maxHeight: 280, overflowY: 'auto',
          }}>
            <div onClick={() => toggle('All')} style={{
              padding: '8px 14px', cursor: 'pointer', fontSize: 12, fontWeight: 600,
              color: !hasSelection ? 'var(--accent)' : 'var(--text-2)',
              background: !hasSelection ? 'var(--accent-dim)' : 'transparent',
              borderBottom: '1px solid var(--border)',
            }}>{allLabel}</div>
            {options.map(opt => {
              const on = selected.includes(opt);
              return (
                <div key={opt} onClick={() => toggle(opt)} style={{
                  padding: '7px 14px', cursor: 'pointer', fontSize: 12, fontWeight: 500,
                  color: on ? 'var(--accent)' : 'var(--text-1)', background: on ? 'var(--accent-dim)' : 'transparent',
                  display: 'flex', alignItems: 'center', gap: 8, transition: 'background 0.1s',
                }}>
                  <span style={{
                    width: 14, height: 14, borderRadius: 4, flexShrink: 0,
                    border: `2px solid ${on ? 'var(--accent)' : 'var(--border)'}`,
                    background: on ? 'var(--accent)' : 'transparent',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                  }}>
                    {on && <span style={{ width: 6, height: 6, borderRadius: 1, background: 'white' }} />}
                  </span>
                  {opt}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export const EmptyState = () => (
  <div className="animate-in" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '80px 0', color: 'var(--text-3)' }}>
    <div style={{ width: 56, height: 56, borderRadius: 16, background: '#F0EEE9', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}>
      <AlertCircle size={24} style={{ opacity: 0.4 }} />
    </div>
    <h3 style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-2)', margin: '0 0 6px', letterSpacing: '-0.02em' }}>No data to display</h3>
    <p style={{ fontSize: 13, color: 'var(--text-3)', margin: 0 }}>No records match the selected filters.</p>
  </div>
);

const STATUS_STYLE = {
  success: { bg: '#ECFDF5', border: '#A7F3D0', icon: '#059669', text: '#065F46' },
  error:   { bg: '#FEF2F2', border: '#FECACA', icon: '#DC2626', text: '#991B1B' },
  info:    { bg: '#EFF6FF', border: '#BFDBFE', icon: '#2563EB', text: '#1E40AF' },
};

export const StatusBox = ({ status }) => {
  if (!status) return null;
  const s = STATUS_STYLE[status.type] || STATUS_STYLE.info;
  return (
    <div className="animate-in" style={{
      marginTop: 16, width: '100%', padding: '12px 14px', borderRadius: 10,
      display: 'flex', alignItems: 'center', gap: 10, background: s.bg, border: `1px solid ${s.border}`,
    }}>
      <AlertCircle size={14} style={{ color: s.icon, flexShrink: 0 }} />
      <p style={{ fontSize: 11, fontWeight: 700, color: s.text, margin: 0 }}>{status.text}</p>
    </div>
  );
};
