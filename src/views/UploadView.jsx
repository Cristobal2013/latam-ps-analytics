import { useState } from 'react';
import * as XLSX from 'xlsx';
import { FileSpreadsheet, Upload, CheckCircle2, Search, Loader2, TrendingUp } from 'lucide-react';
import { api } from '../lib/api';
import { StatusBox } from '../components/common';

const normalize = (v) => String(v || '').toLowerCase().replace(/[^a-z]/g, '');

const parseNumber = (v) => {
  if (!v) return 0;
  let s = String(v).replace(/[^0-9.,-]/g, '');
  if (s.includes(',')) s = s.replace(',', '.');
  return parseFloat(s) || 0;
};

const MAX_ROWS = 2500;

// Reads the utilization workbook and returns the entries for one month, keyed by doc id.
const parseUtilizationWorkbook = (bytes, month) => {
  const wbInfo  = XLSX.read(bytes, { type: 'array', bookSheets: true });
  const targets = ['individualutilization', 'nonbillableteam'];
  const sheets  = wbInfo.SheetNames.filter(s => targets.some(t => normalize(s).includes(t)));
  if (!sheets.length) throw new Error("Sheets 'Individual Utilization' or 'Non Billable Team' not found.");

  const workbook = XLSX.read(bytes, { type: 'array', sheets, sheetRows: MAX_ROWS, cellFormula: false, cellHTML: false, cellText: false, cellStyles: false });
  const entries = new Map();

  for (const sheetName of sheets) {
    const isNonBillableTeam = normalize(sheetName).includes('nonbillableteam');
    const aoa = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1, blankrows: false, defval: null });
    const hi  = aoa.findIndex(row => {
      if (!Array.isArray(row)) return false;
      const s = row.map(normalize).join('||');
      return s.includes('employeename') && s.includes('managername');
    });
    if (hi === -1) continue;

    const hc   = aoa[hi].map(normalize);
    const rows = aoa.slice(hi + 1);
    const idx  = (names) => { for (const n of names) { const i = hc.indexOf(n); if (i !== -1) return i; } return -1; };
    const num  = (row, i) => (i !== -1 ? parseNumber(row[i]) : 0);
    const str  = (row, i) => (i !== -1 && String(row[i] || '').trim()) || '';

    const iEmp    = idx(['employeename','ownername']);
    const iMan    = idx(['managername','ownermanager']);
    const iBill   = idx(['billablehours','billable']);
    const iNon    = idx(['totalnonbillhours','nonbillable','nonbill']);
    const iTotal  = idx(['totalhoursentered','hoursnumber','totalworkinghours']);
    const iAvail  = idx(['totalavailablehoursdenominator','totalavailablehours']);
    const iTgt    = idx(['targetbillablehours','target']);
    const iReg    = idx(['businessregion','region']);
    const iOrg    = idx(['psorganizationalleader','organizationalleader']);
    const iWCat   = idx(['workercategory','workercategorysubtype']);
    const iDept   = idx(['department']);
    const iUtilP  = idx(['utilizationtarget']);
    const iElig   = idx(['eligibleworkdays']);
    const iNbPI   = idx(['nonbillableproductissues']);
    const iNbMig  = idx(['nonbillablemigrationupgrade']);
    const iNbCS   = idx(['nonprojectcustomersupport']);
    const iNbPD   = idx(['productdevelopmentsupport']);
    const iNbSI   = idx(['sovosinternal']);
    const iNbSS   = idx(['salesscopingsupport','salesscoping']);
    const iNbMkt  = idx(['marketingevents','marketing']);
    const iNbTr   = idx(['traininginternal','training']);
    const iNbTO   = idx(['traineronboarding','trainer']);
    const iNbTOff = idx(['timeoff']);
    const iNbLv   = idx(['leave']);

    if (iEmp === -1 || iMan === -1) continue;

    for (const row of rows) {
      if (!Array.isArray(row)) continue;
      const emp = String(row[iEmp] || '').trim();
      if (!emp || emp.toLowerCase().includes('employee name') || emp === 'N/A') continue;
      const bill = num(row, iBill), nonb = num(row, iNon);
      let total = num(row, iTotal), avail = num(row, iAvail);
      if (total === 0) total = bill + nonb;
      if (avail === 0) avail = total > 0 ? total : 160;

      const rawRegion = str(row, iReg);
      entries.set(`${month}_${emp.replace(/[^a-zA-Z0-9]/g, '').toLowerCase()}`, {
        employee:             emp,
        manager:              String(row[iMan] || '').trim() || 'N/A',
        region:               rawRegion && !/^\d+$/.test(rawRegion) ? rawRegion : 'N/A',
        orgLeader:            str(row, iOrg) || 'N/A',
        workerCategory:       str(row, iWCat),
        department:           str(row, iDept),
        utilizationTargetPct: num(row, iUtilP),
        eligibleWorkDays:     num(row, iElig),
        billableHours: bill, nonBillableHours: nonb, hours: total, availableHours: avail,
        targetHours:          num(row, iTgt),
        nbProductIssues:      num(row, iNbPI),
        nbMigration:          num(row, iNbMig),
        nbCustomerSupport:    num(row, iNbCS),
        nbProductDev:         num(row, iNbPD),
        nbSovosInternal:      num(row, iNbSI),
        nbSalesScoping:       num(row, iNbSS),
        nbMarketing:          num(row, iNbMkt),
        nbTraining:           num(row, iNbTr),
        nbTrainerOnboarding:  num(row, iNbTO),
        nbTimeOff:            num(row, iNbTOff),
        nbLeave:              num(row, iNbLv),
        isNonBillableTeam,
        month, timestamp: Date.now(),
      });
      if (entries.size >= MAX_ROWS) break;
    }
  }
  return entries;
};

const UploadView = ({ setActiveTab, onUploaded }) => {
  const [file, setFile]               = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [status, setStatus]           = useState(null);
  const [uploadMonth, setUploadMonth] = useState(new Date().toISOString().slice(0, 7));

  const processFile = async () => {
    if (!file || isUploading) return;
    setIsUploading(true);
    setStatus({ type: 'info', text: 'Processing rows...' });
    try {
      const bytes   = new Uint8Array(await file.arrayBuffer());
      const entries = parseUtilizationWorkbook(bytes, uploadMonth);
      if (entries.size === 0) throw new Error('No valid records found. Check the Excel file.');

      setStatus({ type: 'info', text: `Replacing data for ${uploadMonth}...` });
      const docs = [...entries].map(([id, data]) => ({ id, data }));
      await api.replaceDocs('ps_entries_v2', docs, { month: uploadMonth });

      setStatus({ type: 'success', text: `Done! ${entries.size} records uploaded.` });
      setFile(null);
      await onUploaded?.();
      setTimeout(() => setActiveTab('dashboard'), 1500);
    } catch (err) {
      console.error(err);
      setStatus({ type: 'error', text: err.message });
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="animate-in" style={{ maxWidth: 480, margin: '40px auto' }}>
      <div style={{
        background: 'var(--bg-card)', borderRadius: 24, border: '1px solid var(--border)',
        padding: '40px', display: 'flex', flexDirection: 'column', alignItems: 'center',
        position: 'relative', overflow: 'hidden',
      }}>
        <div style={{ position: 'absolute', top: -20, right: -20, opacity: 0.04 }}>
          <FileSpreadsheet size={160} />
        </div>
        <div style={{ width: 56, height: 56, borderRadius: 16, background: 'var(--accent-dim)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 20 }}>
          <Upload size={26} style={{ color: 'var(--accent)' }} />
        </div>
        <h3 style={{ fontSize: 20, fontWeight: 800, letterSpacing: '-0.03em', color: 'var(--text-1)', margin: '0 0 24px', textAlign: 'center' }}>Update Data</h3>

        <div style={{ width: '100%', background: '#F8F7F4', borderRadius: 12, padding: '16px', marginBottom: 20, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <label style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 10 }}>Report Month</label>
          <input type="month" value={uploadMonth} onChange={e => setUploadMonth(e.target.value)} style={{
            fontFamily: 'Outfit, sans-serif', fontSize: 14, fontWeight: 700, color: 'var(--text-1)', background: '#fff',
            border: '1px solid var(--border)', borderRadius: 8, padding: '8px 14px', outline: 'none',
            width: '100%', maxWidth: 200, textAlign: 'center',
          }} />
        </div>

        <input type="file" accept=".xlsx,.xls,.csv" id="excel-file" style={{ display: 'none' }} onChange={e => setFile(e.target.files[0])} />
        <label htmlFor="excel-file" style={{
          width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
          padding: '16px', background: '#fff',
          border: `2px dashed ${file ? 'var(--accent)' : 'var(--border)'}`,
          borderRadius: 12, cursor: 'pointer', fontWeight: 700, fontSize: 13,
          color: file ? 'var(--accent)' : 'var(--text-3)', transition: 'all 0.2s', fontFamily: 'Outfit, sans-serif',
        }}>
          {file ? <CheckCircle2 size={18} /> : <Search size={18} />}
          {file ? file.name : 'Select Excel File (.xlsx)'}
        </label>

        {file && (
          <button onClick={processFile} disabled={isUploading} style={{
            marginTop: 16, width: '100%', padding: '14px',
            background: isUploading ? '#F0EEE9' : '#0A0A0A', color: isUploading ? 'var(--text-3)' : '#fff',
            borderRadius: 12, border: 'none', cursor: isUploading ? 'not-allowed' : 'pointer',
            fontSize: 13, fontWeight: 800, fontFamily: 'Outfit, sans-serif', letterSpacing: '-0.01em',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, transition: 'all 0.2s',
          }}>
            {isUploading ? <Loader2 size={16} className="animate-spin" /> : <TrendingUp size={16} />}
            {isUploading ? 'Processing...' : 'Process and Synchronize'}
          </button>
        )}

        <StatusBox status={status} />
      </div>
    </div>
  );
};

export default UploadView;
