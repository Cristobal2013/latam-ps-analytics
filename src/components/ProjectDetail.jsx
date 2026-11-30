import { useEffect, useState } from 'react';
import { X, AlertTriangle, AlertCircle, History } from 'lucide-react';
import { api } from '../lib/api';
import { HEALTH_COLOR, PHASE_COLOR, projectAlerts } from '../lib/projects';

const usd = (n) => (n ? `$${Number(n).toLocaleString('en-US', { maximumFractionDigits: 0 })}` : '—');
const hrs = (n) => (n || n === 0 ? Number(n).toLocaleString('en-US', { maximumFractionDigits: 1 }) : '—');

const sectionTitle = { fontSize: 9, fontWeight: 700, color: 'var(--text-3)', letterSpacing: '0.1em', textTransform: 'uppercase', margin: '0 0 10px' };

const Pill = ({ color, children }) => (
  <span style={{ fontSize: 9, fontWeight: 700, padding: '2px 8px', borderRadius: 20, letterSpacing: '0.04em', background: `${color}18`, color }}>{children}</span>
);

const Fields = ({ items }) => (
  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 16px' }}>
    {items.map(([label, value]) => (
      <div key={label} style={{ minWidth: 0 }}>
        <div style={{ fontSize: 9, fontWeight: 600, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 2 }}>{label}</div>
        <div style={{ fontSize: 12, fontWeight: 600, color: value ? 'var(--text-1)' : 'var(--text-3)', overflowWrap: 'anywhere' }}>{value || '—'}</div>
      </div>
    ))}
  </div>
);

const Section = ({ title, children }) => (
  <section style={{ padding: '18px 24px', borderTop: '1px solid var(--border)' }}>
    <h4 style={sectionTitle}>{title}</h4>
    {children}
  </section>
);

// How the project looked in each earlier upload, newest first.
const HistoryTable = ({ p, timeline }) => {
  if (timeline === null) return <p style={{ fontSize: 11, color: 'var(--text-3)', margin: 0 }}>Loading…</p>;
  const rows = [{ label: 'Current', s: p }, ...timeline.map(s => ({ label: (s.takenAt || '').slice(0, 10), s }))];
  if (rows.length < 2) {
    return <p style={{ fontSize: 11, color: 'var(--text-3)', margin: 0 }}>No earlier uploads include this project yet.</p>;
  }
  const cell = { fontSize: 11, padding: '6px 8px 6px 0', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap' };
  const head = { ...cell, fontSize: 9, fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.06em' };
  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ borderCollapse: 'collapse', width: '100%' }}>
        <thead>
          <tr>{['Upload', 'Health', 'State', 'Phase', 'Go-live', 'Hrs left'].map(h => <th key={h} style={{ ...head, textAlign: 'left' }}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map(({ label, s }, i) => {
            const prev = rows[i + 1]?.s;
            const changed = (f) => prev && (prev[f] ?? '') !== (s[f] ?? '') ? { fontWeight: 700, color: 'var(--text-1)' } : { color: 'var(--text-2)' };
            return (
              <tr key={label + i}>
                <td style={{ ...cell, fontWeight: i === 0 ? 700 : 500 }} className="font-data">{label}</td>
                <td style={{ ...cell, ...changed('health') }}>
                  <span style={{ display: 'inline-block', width: 7, height: 7, borderRadius: '50%', background: HEALTH_COLOR[s.health] || '#9CA3AF', marginRight: 5 }} />
                  {s.health || '—'}
                </td>
                <td style={{ ...cell, ...changed('projectState') }}>{s.projectState || '—'}</td>
                <td style={{ ...cell, ...changed('currentPhase') }}>{s.currentPhase || '—'}</td>
                <td style={{ ...cell, ...changed('targetGoLiveDate') }} className="font-data">{s.targetGoLiveDate || '—'}</td>
                <td style={{ ...cell, ...changed('contractedHoursRem') }} className="font-data">{hrs(s.contractedHoursRem)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

const ProjectDetail = ({ project: p, today, onClose }) => {
  // null while loading; the panel is remounted per project (keyed by id).
  const [timeline, setTimeline] = useState(null);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    let live = true;
    api.getProjectTimeline(p.id)
      .then(t => { if (live) setTimeline(t); })
      .catch(() => { if (live) setTimeline([]); });
    return () => { live = false; };
  }, [p.id]);

  const alerts = projectAlerts(p, today);
  const used = p.budgetedHours > 0 ? p.budgetedHours - (p.contractedHoursRem || 0) : null;
  const pct = used !== null ? (used / p.budgetedHours) * 100 : null;
  const barColor = pct > 90 ? '#F87171' : pct > 70 ? '#FFB800' : '#00bcff';
  const health = HEALTH_COLOR[p.health] || '#9CA3AF';

  return (
    <>
      <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(10,14,51,0.25)', zIndex: 60 }} />
      <aside role="dialog" aria-label={`Project ${p.projectId || p.id}`} className="animate-in" style={{
        position: 'fixed', top: 0, right: 0, bottom: 0, width: 'min(500px, 100vw)', zIndex: 61,
        background: 'var(--bg-card)', boxShadow: '-12px 0 40px rgba(10,14,51,0.18)', overflowY: 'auto',
        fontFamily: 'Outfit, sans-serif',
      }}>
        <header style={{ padding: '22px 24px 18px', position: 'sticky', top: 0, background: 'var(--bg-card)', zIndex: 1, borderBottom: '1px solid var(--border)' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
            <div style={{ width: 10, height: 10, borderRadius: '50%', background: health, boxShadow: `0 0 6px ${health}80`, marginTop: 6, flexShrink: 0 }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="font-data" style={{ fontSize: 10, color: 'var(--text-3)', fontWeight: 600 }}>{p.projectId || p.id}</div>
              <h3 style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-1)', margin: '2px 0 4px', letterSpacing: '-0.02em' }}>{p.accountName || '—'}</h3>
              <p style={{ fontSize: 12, color: 'var(--text-2)', margin: 0 }}>{p.projectName}</p>
            </div>
            <button onClick={onClose} aria-label="Close" style={{ border: 'none', background: '#F3F4F6', borderRadius: 8, width: 30, height: 30, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text-2)', flexShrink: 0 }}>
              <X size={15} />
            </button>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 12, paddingLeft: 22 }}>
            {p.health && <Pill color={health}>{p.health}</Pill>}
            {p.projectState && <Pill color={p.projectState === 'Active' ? '#00bcff' : '#FB923C'}>{p.projectState}</Pill>}
            {p.currentPhase && <Pill color={PHASE_COLOR[p.currentPhase] || '#6B7280'}>{p.currentPhase}</Pill>}
            {p.utilizationCategory && <Pill color={p.utilizationCategory === 'Billable' ? '#00bcff' : '#FB923C'}>{p.utilizationCategory}</Pill>}
            {p.finalGoLiveDate && <Pill color="#22C55E">Live {p.finalGoLiveDate}</Pill>}
          </div>
        </header>

        {alerts.length > 0 && (
          <section style={{ padding: '16px 24px', display: 'flex', flexDirection: 'column', gap: 6 }}>
            {alerts.map(a => {
              const red = a.level === 'red';
              const Icon = red ? AlertCircle : AlertTriangle;
              return (
                <div key={a.text} style={{
                  display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', borderRadius: 8, fontSize: 12, fontWeight: 600,
                  background: red ? '#FEF2F2' : '#FFFBEB', color: red ? '#991B1B' : '#92400E', border: `1px solid ${red ? '#FECACA' : '#FDE68A'}`,
                }}>
                  <Icon size={13} style={{ flexShrink: 0 }} />{a.text}
                </div>
              );
            })}
          </section>
        )}

        <Section title="Hours & value">
          {pct !== null && (
            <div style={{ marginBottom: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}>
                <span className="font-data" style={{ fontSize: 18, fontWeight: 700, color: 'var(--text-1)' }}>{hrs(used)} <span style={{ fontSize: 11, color: 'var(--text-3)' }}>/ {hrs(p.budgetedHours)} h</span></span>
                <span className="font-data" style={{ fontSize: 12, fontWeight: 700, color: barColor }}>{Math.round(pct)}%</span>
              </div>
              <div style={{ height: 5, background: 'var(--border)', borderRadius: 4, overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${Math.min(pct, 100)}%`, background: barColor }} />
              </div>
            </div>
          )}
          <Fields items={[
            ['Hours remaining', hrs(p.contractedHoursRem)],
            ['Budgeted hours', hrs(p.budgetedHours)],
            ['Booking value', usd(p.bookingValue)],
            ['Rate', usd(p.projectRateConverted)],
            ['Billing type', p.billingType],
            ['Order type', p.psOrderType],
          ]} />
        </Section>

        <Section title="Dates">
          <Fields items={[
            ['Target go-live', p.targetGoLiveDate],
            ['Final go-live', p.finalGoLiveDate],
            ['Start', p.startDate],
            ['End', p.endDate],
            ['Created', p.createdDate],
            ['Resume (estimate)', p.resumeDate],
            ['Mandate due', p.mandateDueDate],
          ]} />
        </Section>

        <Section title="People">
          <Fields items={[
            ['Project owner', p.projectOwner],
            ['Manager', p.projectOwnerManager],
            ['Cloud solution consultant', p.solutionsConsultant],
            ['SAP technical consultant', p.technicalResource],
            ['SAP solution consultant', p.sapSolutionConsultant],
          ]} />
        </Section>

        <Section title="Scope">
          <Fields items={[
            ['Mandate', p.mandateName],
            ['Country', p.country],
            ['Product family', p.productFamily],
            ['Solution', p.solution],
            ['Integration', p.integrationType],
            ['Segment', p.accountSegment],
            ['Health issue', p.healthIssue],
            ['On hold reason', p.onHoldReason],
            ['Contracting entity', p.contractingEntity],
            ['Excluded from billing', p.excludeFromBilling ? 'Yes' : p.excludeFromBilling === false ? 'No' : ''],
          ]} />
        </Section>

        <Section title={<span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><History size={11} />History across uploads</span>}>
          <HistoryTable p={p} timeline={timeline} />
        </Section>
      </aside>
    </>
  );
};

export default ProjectDetail;
