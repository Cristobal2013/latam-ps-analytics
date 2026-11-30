import { HEALTH_COLOR, PHASE_COLOR } from '../lib/projects';

export const ROW_COLUMNS = '20px 80px minmax(0,1fr) 120px 90px minmax(0,1fr) 90px 110px 90px';
// Below this width the table scrolls sideways instead of squeezing the text columns.
const ROW_MIN_WIDTH = 980;

const headerLabel = { fontSize: 9, fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.08em' };

export const ProjectHeader = ({ valueLabel = 'Value (USD)', padding = '8px 20px', background = '#F8F7F4', borderBottom, sticky = false }) => (
  <div style={{
    display: 'grid', gridTemplateColumns: ROW_COLUMNS, gap: 10, padding, background, borderBottom, minWidth: ROW_MIN_WIDTH,
    ...(sticky ? { position: 'sticky', top: 0, zIndex: 1 } : {}),
  }}>
    {['', 'ID', 'Account / Project', 'Phase', 'State', 'Owner', 'Go Live', 'Hrs Used / Budget', valueLabel].map(h => (
      <span key={h} style={headerLabel}>{h}</span>
    ))}
  </div>
);

// `nested` is the denser variant used inside the By Manager accordion.
export const ProjectRow = ({ p, today, nested = false, isLast = false, onOpen }) => {
  const hrsUsed = p.budgetedHours - (p.contractedHoursRem || 0);
  const pct     = p.budgetedHours > 0 ? (hrsUsed / p.budgetedHours) * 100 : null;
  const goLive  = p.targetGoLiveDate;
  const days    = goLive ? Math.ceil((new Date(goLive) - new Date(today)) / 864e5) : null;
  const goLiveColor = goLive ? (days < 0 ? '#F87171' : days <= 30 ? '#FB923C' : 'var(--text-3)') : 'var(--text-3)';
  const billable = p.utilizationCategory === 'Billable';
  const health   = HEALTH_COLOR[p.health] || '#9CA3AF';
  const dot      = nested ? 7 : 8;

  return (
    <div
      onClick={onOpen ? () => onOpen(p) : undefined}
      onKeyDown={onOpen ? (e => { if (e.key === 'Enter') onOpen(p); }) : undefined}
      role={onOpen ? 'button' : undefined}
      tabIndex={onOpen ? 0 : undefined}
      style={{
        cursor: onOpen ? 'pointer' : 'default',
        display: 'grid', gridTemplateColumns: ROW_COLUMNS, gap: 10, minWidth: ROW_MIN_WIDTH,
        padding: nested ? '9px 20px' : '10px 20px', alignItems: 'center', transition: 'background 0.1s',
        ...(nested ? { borderTop: '1px solid var(--border)' } : { borderBottom: isLast ? 'none' : '1px solid var(--border)' }),
      }}
      onMouseEnter={e => (e.currentTarget.style.background = '#F8F7F4')}
      onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
      <div style={{ width: dot, height: dot, borderRadius: '50%', background: health, boxShadow: `0 0 ${nested ? 4 : 5}px ${health}60` }} />
      <span className="font-data" style={{ fontSize: 10, color: 'var(--text-3)', fontWeight: 600 }}>{p.projectId}</span>
      <div style={{ minWidth: 0 }} title={`${p.accountName}\n${p.projectName}`}>
        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.accountName}</div>
        <div style={{ fontSize: 10, color: 'var(--text-3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.projectName}</div>
        <span style={{
          fontSize: 8, fontWeight: 700, padding: '1px 5px', borderRadius: 10, letterSpacing: '0.05em',
          background: billable ? 'rgba(0,212,168,0.12)' : 'rgba(251,146,60,0.12)',
          color: billable ? '#00bcff' : '#FB923C',
        }}>{billable ? 'BILLABLE' : 'NON-BILLABLE'}</span>
      </div>
      <div>
        {p.currentPhase ? (
          <span style={{
            fontSize: 9, fontWeight: 700, padding: '2px 7px', borderRadius: 20, letterSpacing: '0.04em',
            background: `${PHASE_COLOR[p.currentPhase] || '#6B7280'}18`, color: PHASE_COLOR[p.currentPhase] || '#6B7280',
          }}>{p.currentPhase}</span>
        ) : <span style={{ fontSize: 10, color: 'var(--text-3)' }}>—</span>}
      </div>
      <span style={{
        fontSize: 9, fontWeight: 700, padding: '2px 7px', borderRadius: 20,
        background: p.projectState === 'Active' ? 'rgba(0,212,168,0.1)' : 'rgba(251,146,60,0.12)',
        color: p.projectState === 'Active' ? '#00bcff' : '#FB923C',
      }}>{p.projectState || '—'}</span>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 11, color: 'var(--text-2)', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.projectOwner || '—'}</div>
        {!nested && (
          <div style={{ fontSize: 9, color: 'var(--text-3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.projectOwnerManager || ''}</div>
        )}
      </div>
      <span className="font-data"
        style={{ fontSize: 10, fontWeight: days !== null && days <= 30 ? 700 : 400, color: goLiveColor }}
        title={days !== null ? (days < 0 ? `${Math.abs(days)}d overdue` : `${days}d remaining`) : ''}>
        {goLive || '—'}
      </span>
      <div>
        {p.budgetedHours > 0 ? (
          <>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 3, marginBottom: 3 }}>
              <span className="font-data" style={{ fontSize: 11, fontWeight: 700, color: pct !== null && pct > 80 ? '#F87171' : pct > 50 ? '#FFB800' : 'var(--text-1)' }}>{hrsUsed.toLocaleString()}</span>
              <span style={{ fontSize: 9, color: 'var(--text-3)' }}>{`/ ${p.budgetedHours.toLocaleString()}`}</span>
            </div>
            <div style={{ height: 3, background: 'var(--border)', borderRadius: 3, overflow: 'hidden' }}>
              <div style={{ height: '100%', width: `${Math.min(pct || 0, 100)}%`, background: pct > 80 ? '#F87171' : pct > 50 ? '#FFB800' : '#00bcff', borderRadius: 3 }} />
            </div>
          </>
        ) : <span style={{ fontSize: 10, color: 'var(--text-3)' }}>—</span>}
      </div>
      <span className="font-data" style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-1)' }}>
        {p.bookingValue ? `$${p.bookingValue.toLocaleString('en-US', { maximumFractionDigits: 0 })}` : '—'}
      </span>
    </div>
  );
};
