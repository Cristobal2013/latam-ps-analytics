import { useState, useMemo } from 'react';
import { AlertCircle, Earth } from 'lucide-react';
import { REGION_COLORS, semaphore, fiscalYear, fiscalQuarter, QUARTER_MONTHS } from '../lib/constants';
import { EmptyState } from '../components/common';

const QUARTERS = ['Q1', 'Q2', 'Q3', 'Q4'];

const RegionView = ({ data }) => {
  const [view, setView] = useState('monthly');
  const [pickedFY, setPickedFY] = useState(null);

  const billableTeam = useMemo(() => data.filter(d => !d.isNonBillableTeam), [data]);

  const regionList = useMemo(() => {
    const map = {};
    billableTeam.forEach(d => {
      const k = d.region || 'N/A';
      if (!map[k]) map[k] = { name: k, billable: 0, available: 0, target: 0, total: 0, empSet: new Set() };
      map[k].billable  += (d.billableHours  || 0);
      map[k].available += (d.availableHours || 0);
      map[k].target    += (d.targetHours    || 0);
      map[k].total     += (d.hours          || 0);
      map[k].empSet.add(d.employee);
    });
    return Object.values(map).map(r => ({
      name: r.name, billable: r.billable, available: r.available, target: r.target, total: r.total,
      headcount:  r.empSet.size,
      util:       r.available > 0 ? (r.billable / r.available) * 100 : 0,
      attainment: r.target    > 0 ? (r.billable / r.target)    * 100 : 0,
    })).sort((a, b) => b.util - a.util);
  }, [billableTeam]);

  const fiscalYears = useMemo(
    () => [...new Set(billableTeam.map(d => fiscalYear(d.month)).filter(Boolean))].sort(),
    [billableTeam],
  );
  const selectedFY = pickedFY ?? (fiscalYears[fiscalYears.length - 1] || null);

  const quarterRows = useMemo(() => {
    const rows = selectedFY ? billableTeam.filter(d => fiscalYear(d.month) === selectedFY) : billableTeam;
    const map = {};
    rows.forEach(d => {
      const region = d.region || 'N/A';
      const q = fiscalQuarter(d.month);
      if (!q) return;
      if (!map[region]) {
        map[region] = { name: region };
        QUARTERS.forEach(qq => { map[region][qq] = { billable: 0, available: 0, target: 0 }; });
      }
      map[region][q].billable  += (d.billableHours  || 0);
      map[region][q].available += (d.availableHours || 0);
      map[region][q].target    += (d.targetHours    || 0);
    });
    return Object.values(map).map(r => {
      let bill = 0, avail = 0, tgt = 0;
      const quarters = {};
      QUARTERS.forEach(q => {
        const { billable, available, target } = r[q];
        quarters[q] = {
          util:       available > 0 ? (billable / available) * 100 : null,
          attainment: target    > 0 ? (billable / target)    * 100 : null,
          billable, available,
        };
        bill += billable; avail += available; tgt += target;
      });
      quarters.FY = {
        util:       avail > 0 ? (bill / avail) * 100 : null,
        attainment: tgt   > 0 ? (bill / tgt)   * 100 : null,
        billable: bill, available: avail,
      };
      return { name: r.name, quarters };
    }).sort((a, b) => (b.quarters.FY.util || 0) - (a.quarters.FY.util || 0));
  }, [billableTeam, selectedFY]);

  const noRegionData = regionList.length === 1 && regionList[0].name === 'N/A';

  if (!regionList.length) return <EmptyState />;

  const th = { padding: '10px 16px', textAlign: 'center', fontSize: 11, fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.05em', borderBottom: '1px solid var(--border)' };

  return (
    <div className="animate-in" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {noRegionData && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: 10, padding: '12px 16px' }}>
          <AlertCircle size={16} style={{ color: '#F59E0B', flexShrink: 0 }} />
          <p style={{ fontSize: 12, fontWeight: 600, color: '#92400E', margin: 0 }}>
            Los datos no tienen región asignada. Ve a <strong>Upload Report</strong> y vuelve a subir el Excel.
          </p>
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', background: '#F5F4F0', borderRadius: 8, padding: 3, gap: 2 }}>
          {[['monthly', 'Monthly'], ['quarterly', 'Quarterly (FY)']].map(([v, lbl]) => (
            <button key={v} onClick={() => setView(v)} style={{
              padding: '5px 14px', borderRadius: 6, border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 600,
              background: view === v ? 'white' : 'transparent',
              color: view === v ? 'var(--text-1)' : 'var(--text-3)',
              boxShadow: view === v ? '0 1px 4px rgba(0,0,0,0.10)' : 'none',
              transition: 'all 0.15s',
            }}>{lbl}</button>
          ))}
        </div>
        {view === 'quarterly' && fiscalYears.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-3)' }}>Fiscal Year</span>
            <div style={{ display: 'flex', gap: 4 }}>
              {fiscalYears.map(fy => (
                <button key={fy} onClick={() => setPickedFY(fy)} style={{
                  padding: '4px 12px', borderRadius: 6,
                  border: `1px solid ${selectedFY === fy ? 'var(--accent)' : 'var(--border)'}`,
                  background: selectedFY === fy ? 'var(--accent)' : 'white',
                  color: selectedFY === fy ? 'white' : 'var(--text-2)',
                  fontSize: 12, fontWeight: 700, cursor: 'pointer', transition: 'all 0.15s',
                }}>FY{fy}</button>
              ))}
            </div>
          </div>
        )}
      </div>

      {view === 'monthly' ? (
        <div className="card-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 14 }}>
          {regionList.map((region, i) => {
            const color = REGION_COLORS[region.name] || '#6B7280';
            const pct   = region.util;
            return (
              <div key={i} className="stat-card" style={{
                background: 'var(--bg-card)', borderRadius: 16, border: '1px solid var(--border)',
                borderLeft: `4px solid ${color}`, padding: '20px',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{ width: 36, height: 36, borderRadius: 8, background: color + '18', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <Earth size={16} style={{ color }} />
                    </div>
                    <div>
                      <h4 style={{ fontSize: 14, fontWeight: 800, color: 'var(--text-1)', margin: 0, letterSpacing: '-0.01em' }}>{region.name}</h4>
                      <p style={{ fontSize: 11, color: 'var(--text-3)', margin: 0, fontWeight: 500 }}>{region.headcount} employees</p>
                    </div>
                  </div>
                  <span className="font-data" style={{ fontSize: 26, fontWeight: 700, color: semaphore(pct), letterSpacing: '-0.03em' }}>{pct.toFixed(1)}%</span>
                </div>
                <div style={{ height: 4, background: '#F0EEE9', borderRadius: 4, overflow: 'hidden', marginBottom: 14 }}>
                  <div className={pct >= 75 ? 'bar-glow' : ''} style={{
                    height: '100%', width: `${Math.min(pct, 100)}%`, background: semaphore(pct), borderRadius: 4,
                    transition: 'width 0.8s cubic-bezier(0.16,1,0.3,1)',
                  }} />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                  {[
                    { label: 'Billable',   value: region.billable.toFixed(0) + 'h' },
                    { label: 'Non-Bill',   value: Math.max(0, region.total - region.billable).toFixed(0) + 'h' },
                    { label: 'Attainment', value: region.attainment.toFixed(1) + '%' },
                  ].map((s, j) => (
                    <div key={j} style={{ background: '#F8F7F4', borderRadius: 8, padding: '8px', textAlign: 'center' }}>
                      <p style={{ fontSize: 9, fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.06em', margin: '0 0 3px' }}>{s.label}</p>
                      <p className="font-data" style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-1)', margin: 0 }}>{s.value}</p>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div style={{ background: 'var(--bg-card)', borderRadius: 16, border: '1px solid var(--border)', overflow: 'hidden' }}>
          <div style={{ padding: '14px 20px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-1)' }}>Utilization % by Region — FY{selectedFY}</span>
            <div style={{ display: 'flex', gap: 14, fontSize: 11, color: 'var(--text-3)' }}>
              {[['#F87171', '< 50%'], ['#FFB800', '50–74%'], ['#00bcff', '≥ 75%']].map(([c, lbl]) => (
                <span key={lbl} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <span style={{ width: 8, height: 8, borderRadius: 2, background: c, display: 'inline-block' }} />{lbl}
                </span>
              ))}
            </div>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 520 }}>
              <thead>
                <tr style={{ background: '#F8F9FC' }}>
                  <th style={{ ...th, padding: '10px 20px', textAlign: 'left' }}>Region</th>
                  {QUARTERS.map(q => (
                    <th key={q} style={th}>
                      <div>{q}</div>
                      <div style={{ fontWeight: 500, fontSize: 9, marginTop: 1, textTransform: 'none', color: 'var(--text-3)' }}>{QUARTER_MONTHS[q]}</div>
                    </th>
                  ))}
                  <th style={{ ...th, color: 'var(--accent)' }}>FY Total</th>
                </tr>
              </thead>
              <tbody>
                {quarterRows.map((r, i) => {
                  const color = REGION_COLORS[r.name] || '#6B7280';
                  return (
                    <tr key={i} style={{ borderBottom: '1px solid var(--border)', background: i % 2 === 0 ? 'white' : '#FAFBFD' }}>
                      <td style={{ padding: '12px 20px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <div style={{ width: 4, height: 28, borderRadius: 2, background: color, flexShrink: 0 }} />
                          <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-1)' }}>{r.name}</span>
                        </div>
                      </td>
                      {[...QUARTERS, 'FY'].map(q => {
                        const cell = r.quarters[q];
                        const util = cell?.util;
                        const isFY = q === 'FY';
                        return (
                          <td key={q} style={{ padding: '12px 16px', textAlign: 'center', background: isFY ? 'rgba(0,188,255,0.04)' : undefined }}>
                            {util != null ? (
                              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                                <span className="font-data" style={{ fontSize: isFY ? 15 : 13, fontWeight: isFY ? 800 : 700, color: semaphore(util) }}>{util.toFixed(1)}%</span>
                                <div style={{ width: 44, height: 3, background: '#EEF0F5', borderRadius: 2, overflow: 'hidden' }}>
                                  <div style={{ height: '100%', width: `${Math.min(util, 100)}%`, background: semaphore(util), borderRadius: 2 }} />
                                </div>
                                {isFY && cell.available > 0 && (
                                  <span style={{ fontSize: 9, color: 'var(--text-3)', fontWeight: 500 }}>{cell.billable.toFixed(0)}h / {cell.available.toFixed(0)}h</span>
                                )}
                              </div>
                            ) : (
                              <span style={{ fontSize: 12, color: 'var(--text-3)' }}>—</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div style={{ padding: '10px 20px', borderTop: '1px solid var(--border)', background: '#F8F9FC' }}>
            <p style={{ fontSize: 11, color: 'var(--text-3)', margin: 0 }}>
              US Fiscal Year (Jul–Jun) · Q1 Jul–Sep · Q2 Oct–Dec · Q3 Jan–Mar · Q4 Apr–Jun · Util% = Billable ÷ Available
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

export default RegionView;
