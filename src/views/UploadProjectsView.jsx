import { useState } from 'react';
import * as XLSX from 'xlsx';
import { FolderKanban, CheckCircle2, Search, Loader2 } from 'lucide-react';
import { api } from '../lib/api';
import { excelDateToStr } from '../lib/projects';
import { StatusBox } from '../components/common';

const normalize = (v) => String(v || '').toLowerCase().replace(/[^a-z0-9]/g, '');

// Reads the Salesforce project export and returns one doc per Project ID.
const parseProjectsWorkbook = (bytes) => {
  const wb    = XLSX.read(bytes, { type: 'array', sheetRows: 3000, cellFormula: false, cellHTML: false });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) throw new Error('No sheet found in file.');
  const aoa = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: null });
  if (aoa.length < 2) throw new Error('No data rows found.');

  const headers = aoa[0].map(normalize);
  const col = (...names) => {
    for (const n of names) { const i = headers.indexOf(normalize(n)); if (i !== -1) return i; }
    return -1;
  };

  const iId = col('projectid');
  if (iId === -1) throw new Error('Column "Project ID" not found. Check the file format.');

  const c = {
    accountName: col('accountname'), accountSegment: col('accountsegment'), projectName: col('projectprojectname', 'project name'),
    deliveryRegion: col('deliveryregion'), region: col('region'), country: col('country'),
    productFamily: col('productfamily'), solution: col('solution'), integrationType: col('integrationtype'),
    projectState: col('projectstate'), onHoldReason: col('onholdcancellationreason'),
    startDate: col('projectstartdate'), endDate: col('projectenddate'),
    targetGoLiveDate: col('targetgolivedate'), finalGoLiveDate: col('finalgolivedate'),
    bookingValue: col('bookingvalueconverted'), budgetedHours: col('budgetedhours'),
    contractedHoursRem: col('contractedhoursremaining'), projectRateConverted: col('projectrateconverted'),
    billingType: col('billingtype'), psOrderType: col('psordertype'),
    isEscalated: col('isprojectescalated'), kpmgAssigned: col('kpmgassigned'), excludeFromBilling: col('excludefrombilling'),
    businessMarket: col('businessmarket'),
    solutionsConsultant: col('solutionsconsultantresource', 'cloudsolutionconsultant'),
    technicalResource: col('technicalresource', 'saptechnicalconsultant'),
    sapSolutionConsultant: col('sapsolutionconsultant'),
    health: col('health'), healthIssue: col('healthissue'),
    utilizationCategory: col('utilizationcategory'), projectOwnerManager: col('projectownermanagername'),
    projectOwner: col('projectowner'), currentPhase: col('currentphase'),
    mandateName: col('mandatename'), mandateDueDate: col('mandateduedate'),
    resumeDate: col('resumedateestimate', 'resumedate'), createdDate: col('createddate'),
    contractingEntity: col('sovoscontractingentity'), isv: col('isv'),
  };

  const rows = aoa.slice(1).filter(r => Array.isArray(r) && r[iId]);
  if (!rows.length) throw new Error('No data rows found.');

  const str  = (r, i) => (i !== -1 ? String(r[i] || '').trim() : '');
  const num  = (r, i) => (i !== -1 && typeof r[i] === 'number' ? r[i] : 0);
  const date = (r, i) => (i !== -1 ? excelDateToStr(r[i]) : null);
  const flag = (r, i) => i !== -1 && ['1', 'true', 'yes'].includes(String(r[i]).trim().toLowerCase());

  const docs = new Map();
  for (const r of rows) {
    const projectId = str(r, iId);
    if (!projectId) continue;
    docs.set(projectId, {
      projectId,
      accountName: str(r, c.accountName), accountSegment: str(r, c.accountSegment), projectName: str(r, c.projectName),
      deliveryRegion: str(r, c.deliveryRegion), region: str(r, c.region), country: str(r, c.country),
      productFamily: str(r, c.productFamily), solution: str(r, c.solution), integrationType: str(r, c.integrationType),
      projectState: str(r, c.projectState), onHoldReason: str(r, c.onHoldReason),
      startDate: date(r, c.startDate), endDate: date(r, c.endDate),
      targetGoLiveDate: date(r, c.targetGoLiveDate), finalGoLiveDate: date(r, c.finalGoLiveDate),
      bookingValue: num(r, c.bookingValue), budgetedHours: num(r, c.budgetedHours),
      contractedHoursRem: num(r, c.contractedHoursRem), projectRateConverted: num(r, c.projectRateConverted),
      billingType: str(r, c.billingType), psOrderType: str(r, c.psOrderType),
      isEscalated: flag(r, c.isEscalated), kpmgAssigned: flag(r, c.kpmgAssigned), excludeFromBilling: flag(r, c.excludeFromBilling),
      businessMarket: str(r, c.businessMarket), solutionsConsultant: str(r, c.solutionsConsultant),
      technicalResource: str(r, c.technicalResource), sapSolutionConsultant: str(r, c.sapSolutionConsultant),
      health: str(r, c.health), healthIssue: str(r, c.healthIssue),
      utilizationCategory: str(r, c.utilizationCategory), projectOwnerManager: str(r, c.projectOwnerManager),
      projectOwner: str(r, c.projectOwner), currentPhase: str(r, c.currentPhase) || null,
      mandateName: str(r, c.mandateName), mandateDueDate: date(r, c.mandateDueDate),
      resumeDate: date(r, c.resumeDate), createdDate: date(r, c.createdDate),
      contractingEntity: str(r, c.contractingEntity), isv: flag(r, c.isv),
      uploadedAt: Date.now(),
    });
  }
  return docs;
};

const UploadProjectsView = ({ setActiveTab, onUploaded }) => {
  const [file, setFile]               = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [status, setStatus]           = useState(null);

  const processFile = async () => {
    if (!file || isUploading) return;
    setIsUploading(true);
    setStatus({ type: 'info', text: 'Reading file…' });
    try {
      const docs = parseProjectsWorkbook(new Uint8Array(await file.arrayBuffer()));
      setStatus({ type: 'info', text: `Processing ${docs.size} projects…` });
      await api.replaceDocs('ps_projects_v1', [...docs].map(([id, data]) => ({ id, data })));
      setStatus({ type: 'success', text: `Done! ${docs.size} projects uploaded.` });
      setFile(null);
      await onUploaded?.();
      setTimeout(() => setActiveTab('overview'), 1500);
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
          <FolderKanban size={160} />
        </div>
        <div style={{ width: 56, height: 56, borderRadius: 16, background: 'rgba(167,139,250,0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 20 }}>
          <FolderKanban size={26} style={{ color: '#A78BFA' }} />
        </div>
        <h3 style={{ fontSize: 20, fontWeight: 800, letterSpacing: '-0.03em', color: 'var(--text-1)', margin: '0 0 8px', textAlign: 'center' }}>Upload Project Report</h3>
        <p style={{ fontSize: 12, color: 'var(--text-3)', margin: '0 0 24px', textAlign: 'center' }}>Salesforce project export (.xls / .xlsx)</p>

        <input type="file" accept=".xlsx,.xls,.csv" id="proj-file" style={{ display: 'none' }} onChange={e => setFile(e.target.files[0])} />
        <label htmlFor="proj-file" style={{
          width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
          padding: '16px', background: '#fff',
          border: `2px dashed ${file ? '#A78BFA' : 'var(--border)'}`,
          borderRadius: 12, cursor: 'pointer', fontWeight: 700, fontSize: 13,
          color: file ? '#A78BFA' : 'var(--text-3)', transition: 'all 0.2s', fontFamily: 'Outfit, sans-serif',
        }}>
          {file ? <CheckCircle2 size={18} /> : <Search size={18} />}
          {file ? file.name : 'Select Project Report (.xls)'}
        </label>

        {file && (
          <button onClick={processFile} disabled={isUploading} style={{
            marginTop: 16, width: '100%', padding: '14px',
            background: isUploading ? '#F0EEE9' : '#0A0A0A', color: isUploading ? 'var(--text-3)' : '#fff',
            borderRadius: 12, border: 'none', cursor: isUploading ? 'not-allowed' : 'pointer',
            fontSize: 13, fontWeight: 800, fontFamily: 'Outfit, sans-serif', letterSpacing: '-0.01em',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, transition: 'all 0.2s',
          }}>
            {isUploading ? <Loader2 size={16} className="animate-spin" /> : <FolderKanban size={16} />}
            {isUploading ? 'Processing…' : 'Upload Projects'}
          </button>
        )}

        <StatusBox status={status} />
      </div>
    </div>
  );
};

export default UploadProjectsView;
