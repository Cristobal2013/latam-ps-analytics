import { useMemo } from 'react';
import { Briefcase } from 'lucide-react';
import { REGION_COLORS, NB_COLORS, semaphore } from '../lib/constants';
import { EmptyState } from '../components/common';

const NB_KEYS = [
  'nbSovosInternal', 'nbTimeOff', 'nbCustomerSupport', 'nbTraining', 'nbSalesScoping', 'nbProductDev',
  'nbProductIssues', 'nbMigration', 'nbMarketing', 'nbTrainerOnboarding', 'nbLeave',
];

const GroupedView = ({ data, groupKey, showDetail = false }) => {
  const sorted = useMemo(() => {
    const map = {};
    data.forEach(d => {
      const k = d[groupKey] || 'N/A';
      if (!map[k]) {
        map[k] = {
          name: k, total: 0, billable: 0, available: 0, target: 0,
          region: d.region || 'N/A', workerCategory: d.workerCategory || '',
          orgLeader: d.orgLeader || '', department: d.department || '',
          isNonBillableTeam: false,
        };
        NB_KEYS.forEach(nk => { map[k][nk] = 0; });
      }
      if (!d.isNonBillableTeam) {
        map[k].total     += (d.hours          || 0);
        map[k].billable  += (d.billableHours  || 0);
        map[k].available += (d.availableHours || 0);
        map[k].target    += (d.targetHours    || 0);
      } else {
        map[k].isNonBillableTeam = true;
      }
      NB_KEYS.forEach(nk => { map[k][nk] += (d[nk] || 0); });
    });
    return Object.values(map).sort((a, b) => b.available - a.available);
  }, [data, groupKey]);

  if (!sorted.length) return <EmptyState />;

  return (
    <div className="animate-in card-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(270px, 1fr))', gap: 14 }}>
      {sorted.map((item, i) => {
        const util       = item.available > 0 ? (item.billable / item.available) * 100 : 0;
        const attainment = item.target    > 0 ? (item.billable / item.target)    * 100 : 0;
        const color      = REGION_COLORS[item.region] || '#6B7280';
        const barColor   = semaphore(util);

        const nbTop = [
          { label: 'Sovos Internal', value: item.nbSovosInternal },
          { label: 'Time-Off',       value: item.nbTimeOff },
          { label: 'Cust. Support',  value: item.nbCustomerSupport },
          { label: 'Training',       value: item.nbTraining },
          { label: 'Sales',          value: item.nbSalesScoping },
          { label: 'Product Dev',    value: item.nbProductDev },
          { label: 'Product Issues', value: item.nbProductIssues },
          { label: 'Migration',      value: item.nbMigration },
          { label: 'Marketing',      value: item.nbMarketing },
          { label: 'Leave',          value: item.nbLeave },
        ].filter(c => c.value > 0).sort((a, b) => b.value - a.value).slice(0, 3);

        return (
          <div key={i} className="stat-card" style={{
            background: 'var(--bg-card)', borderRadius: 16, border: '1px solid var(--border)',
            borderTop: `3px solid ${barColor}`, padding: '18px',
            display: 'flex', flexDirection: 'column', gap: 14,
          }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                <div style={{
                  width: 36, height: 36, borderRadius: 8, flexShrink: 0,
                  background: '#0A0A0A', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 14, fontWeight: 800, color: '#fff', fontFamily: 'Outfit, sans-serif',
                }}>{item.name.charAt(0)}</div>
                <div style={{ minWidth: 0 }}>
                  <h4 style={{ fontSize: 13, fontWeight: 800, color: 'var(--text-1)', margin: 0, letterSpacing: '-0.01em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.name}</h4>
                  {item.department && (
                    <p style={{ fontSize: 10, color: 'var(--text-3)', margin: '1px 0 0', fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.department}</p>
                  )}
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, flexShrink: 0 }}>
                <span style={{ fontSize: 10, fontWeight: 700, color: '#fff', background: color, padding: '2px 8px', borderRadius: 20 }}>{item.region}</span>
                {item.isNonBillableTeam && (
                  <span style={{ fontSize: 9, fontWeight: 700, color: '#FB923C', background: 'rgba(251,146,60,0.12)', padding: '2px 7px', borderRadius: 20, letterSpacing: '0.04em' }}>NON-BILL TEAM</span>
                )}
                {item.workerCategory && !item.isNonBillableTeam && (
                  <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-3)', background: '#F0EEE9', padding: '2px 7px', borderRadius: 20 }}>{item.workerCategory}</span>
                )}
              </div>
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 8 }}>
                <div>
                  <p style={{ fontSize: 9, fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.08em', margin: '0 0 2px' }}>Attainment</p>
                  <p className="font-data" style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-1)', margin: 0 }}>{attainment.toFixed(1)}%</p>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <p style={{ fontSize: 9, fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.08em', margin: '0 0 2px' }}>Utilization</p>
                  <p className="font-data" style={{ fontSize: 32, fontWeight: 700, lineHeight: 1, color: barColor, margin: 0, letterSpacing: '-0.03em' }}>{util.toFixed(1)}%</p>
                </div>
              </div>
              <div style={{ height: 4, background: '#F0EEE9', borderRadius: 4, overflow: 'hidden' }}>
                <div className={util >= 75 ? 'bar-glow' : ''} style={{
                  height: '100%', width: `${Math.min(util, 100)}%`, background: barColor, borderRadius: 4,
                  transition: 'width 0.8s cubic-bezier(0.16,1,0.3,1)',
                }} />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
              {[
                { label: 'Billable',  value: item.billable.toFixed(0)  + 'h' },
                { label: 'Available', value: item.available.toFixed(0) + 'h' },
                { label: 'Target',    value: item.target.toFixed(0)    + 'h' },
              ].map((s, j) => (
                <div key={j} style={{ background: '#F8F7F4', borderRadius: 7, padding: '6px', textAlign: 'center' }}>
                  <p style={{ fontSize: 9, fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.05em', margin: '0 0 2px' }}>{s.label}</p>
                  <p className="font-data" style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-1)', margin: 0 }}>{s.value}</p>
                </div>
              ))}
            </div>

            {showDetail && nbTop.length > 0 && (
              <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
                <p style={{ fontSize: 9, fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.08em', margin: '0 0 8px' }}>Top Non-Billable</p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {nbTop.map((cat, j) => (
                    <div key={j} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <div style={{ width: 6, height: 6, borderRadius: '50%', background: NB_COLORS[j], flexShrink: 0 }} />
                        <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-2)' }}>{cat.label}</span>
                      </div>
                      <span className="font-data" style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-1)' }}>{cat.value.toFixed(1)}h</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {!showDetail && item.orgLeader && item.orgLeader !== 'N/A' && (
              <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Briefcase size={11} style={{ color: 'var(--text-3)', flexShrink: 0 }} />
                <p style={{ fontSize: 11, color: 'var(--text-3)', fontWeight: 600, margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.orgLeader}</p>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

export default GroupedView;
