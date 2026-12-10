import { useState } from 'react';
import { FileSpreadsheet } from 'lucide-react';
import { api } from '../lib/api';
import { parseUtilizationWorkbook } from '../lib/parsers/utilizationWorkbook';
import { utilizationUploadChecks } from '../lib/uploadChecks';
import UploadPanel from '../components/UploadPanel';

const UploadView = ({ existing, setActiveTab, onUploaded }) => {
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  // Si el admin no eligió el mes a mano, se toma el de las fechas del archivo (Master_Data).
  const [monthPicked, setMonthPicked] = useState(false);
  const [detected, setDetected] = useState(null);

  const read = async (file) => {
    const { entries, warnings, daily, detectedMonth } = parseUtilizationWorkbook(new Uint8Array(await file.arrayBuffer()), month);
    setDetected(detectedMonth);
    if (detectedMonth && detectedMonth !== month && !monthPicked) {
      // Cambiar el mes vuelve a leer el archivo (readKey) con el mes correcto.
      setMonth(detectedMonth);
      throw new Error(`Report Month set to ${detectedMonth} from the file's dates. Reading again…`);
    }
    if (entries.size === 0) throw new Error('No valid records found. Check the Excel file.');
    const list = [...entries.values()];
    const checks = utilizationUploadChecks(list, month, existing);
    const weekly = daily
      ? `${daily.people} people · ${daily.weeks} weeks · ${daily.rows.toLocaleString('en-US')} time entries`
      : 'Not in this file';
    return {
      count: entries.size,
      summary: [...checks.summary, ['Weekly detail', weekly]],
      warnings: [...warnings, ...checks.warnings],
      payload: [...entries].map(([id, data]) => ({ id, data })),
    };
  };

  const upload = async (docs) => {
    await api.replaceDocs('ps_entries_v2', docs, { month });
    return `Done! ${docs.length} records uploaded for ${month}.`;
  };

  const monthPicker = (
    <div style={{ width: '100%', background: '#F8F7F4', borderRadius: 12, padding: '16px', marginBottom: 20, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <label htmlFor="upload-month" style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 10 }}>Report Month</label>
      <input id="upload-month" type="month" value={month} onChange={e => { setMonth(e.target.value); setMonthPicked(true); }} style={{
        fontFamily: 'Outfit, sans-serif', fontSize: 14, fontWeight: 700, color: 'var(--text-1)', background: '#fff',
        border: '1px solid var(--border)', borderRadius: 8, padding: '8px 14px', outline: 'none',
        width: '100%', maxWidth: 200, textAlign: 'center',
      }} />
      {detected && (
        detected === month
          ? <span style={{ fontSize: 11, fontWeight: 600, color: '#166534', marginTop: 8 }}>Matches the dates in the file</span>
          : (
            <button onClick={() => setMonth(detected)} style={{
              marginTop: 8, fontSize: 11, fontWeight: 700, color: '#92400E', background: '#FFFBEB', border: '1px solid #FDE68A',
              borderRadius: 8, padding: '5px 10px', cursor: 'pointer', fontFamily: 'Outfit, sans-serif',
            }}>The file is from {detected} · use it</button>
          )
      )}
    </div>
  );

  return (
    <UploadPanel
      icon={FileSpreadsheet} accent="var(--accent)" accentDim="var(--accent-dim)"
      title="Update Utilization" subtitle="Utilization report (.xlsx) for one month"
      fileLabel="Select Excel File (.xlsx)" buttonLabel="Upload month"
      extra={monthPicker} read={read} readKey={month} upload={upload}
      onDone={async () => { await onUploaded?.(); setTimeout(() => setActiveTab('dashboard'), 1500); }}
    />
  );
};

export default UploadView;
