import { useMemo, useState } from 'react';
import { Briefcase } from 'lucide-react';
import { REGION_COLORS, NB_COLORS } from '../lib/constants';
import { EmptyState, ExportButton, FilterControl, Delta } from '../components/common';
import { NB_CATEGORIES, summarizeBy, summariesByName, change, sumOf, utilColor, attainmentColor, targetUtil, isOver100, ATTAINMENT_OK } from '../lib/utilization';

const SORTS = [['size', 'Largest first'], ['drop', 'Biggest drop'], ['rise', 'Biggest rise']];

// `onSelect(item)` se llama al hacer clic en una tarjeta (abrir la ficha o bajar un nivel);
// `selectHint` es el texto de ayuda de ese clic.
const GroupedView = ({ data, groupKey, showDetail = false, compare, onSelect, selectHint }) => {
  const [sortBy, setSortBy] = useState('size');
  const sortKey = compare ? sortBy : 'size';
  const sorted = useMemo(() => {
    const keyOf = d => d[groupKey] || 'N/A';
    const prevByName = compare ? summariesByName(compare.data, keyOf) : null;
    const rows = summarizeBy(data, keyOf).map(g => {
      const first = g.items[0];
      const prev = prevByName?.get(g.name);
      return {
        ...g,
        prev, utilChange: change(g.util, prev?.util),
        region: first.region || 'N/A', workerCategory: first.workerCategory || '',
        orgLeader: first.orgLeader || '', department: first.department || '',
        isNonBillableTeam: g.items.some(d => d.isNonBillableTeam),
        nbTop: NB_CATEGORIES.map(c => ({ label: c.label, value: sumOf(g.items, c.key) }))
          .filter(c => c.value > 0).sort((a, b) => b.value - a.value).slice(0, 3),
      };
    });
    // Al ordenar por cambio, los que no tienen mes anterior (p. ej. recién llegados) quedan al final.
    if (sortKey === 'size') return rows.sort((a, b) => b.available - a.available);
    const sign = sortKey === 'drop' ? 1 : -1;
    return rows.sort((a, b) => (a.utilChange == null) - (b.utilChange == null) || sign * (a.utilChange - b.utilChange));
  }, [data, groupKey, compare, sortKey]);

  if (!sorted.length) return <EmptyState />;

  const pct = (v) => (v == null ? '' : Number(v.toFixed(1)));
  const exportColumns = [
    [groupKey === 'employee' ? 'Employee' : 'Manager', g => g.name],
    ['Region', g => g.region],
    ...(groupKey === 'employee' ? [['Department', g => g.department], ['Non Billable Team', g => (g.isNonBillableTeam ? 'Yes' : 'No')]] : [['People', g => g.headcount]]),
    ['Billable h', g => Math.round(g.billable)],
    ['Available h', g => Math.round(g.available)],
    ['Target h', g => Math.round(g.target)],
    ['Utilization %', g => pct(g.util)],
    ['Target util. %', g => pct(targetUtil(g))],
    ['Attainment %', g => pct(g.attainment)],
    ...(compare ? [
      [`Utilization ${compare.month} %`, g => pct(g.prev?.util)],
      ['Utilization change pp', g => pct(g.utilChange)],
      [`Attainment ${compare.month} %`, g => pct(g.prev?.attainment)],
      ['Attainment change pp', g => pct(change(g.attainment, g.prev?.attainment))],
    ] : []),
  ];

  return (
    <>
    <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'flex-end', gap: 10, marginBottom: 12 }}>
      {compare && <FilterControl label="Sort" value={SORTS.find(s => s[0] === sortKey)[1]} options={SORTS.map(s => s[1])} onChange={v => setSortBy(SORTS.find(s => s[1] === v)[0])} />}
      <ExportButton name={groupKey === 'employee' ? 'utilization-by-employee' : 'utilization-by-manager'} rows={sorted} columns={exportColumns} />
    </div>
    <div className="animate-in card-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(270px, 1fr))', gap: 14 }}>
      {sorted.map((item, i) => {
        const util       = item.util ?? 0;
        const attainment = item.attainment ?? 0;
        const color      = REGION_COLORS[item.region] || '#6B7280';
        const barColor   = utilColor(item);
        const target     = targetUtil(item);
        const nbTop      = item.nbTop;

        return (
          <div key={i} className="stat-card"
            onClick={onSelect ? () => onSelect(item) : undefined}
            title={onSelect ? selectHint?.(item) : undefined}
            style={{
            cursor: onSelect ? 'pointer' : undefined,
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
                {isOver100(item) && (
                  <span title="Billed more hours than available" style={{ fontSize: 9, fontWeight: 700, color: '#7C3AED', background: 'rgba(124,58,237,0.10)', padding: '2px 7px', borderRadius: 20, letterSpacing: '0.04em' }}>OVER 100%</span>
                )}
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
                  <p className="font-data" style={{ fontSize: 16, fontWeight: 700, color: attainmentColor(item.attainment), margin: 0 }}>{attainment.toFixed(1)}%</p>
                  {item.prev && <Delta now={item.attainment} prev={item.prev.attainment} month={compare.month} />}
                </div>
                <div style={{ textAlign: 'right' }}>
                  <p style={{ fontSize: 9, fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.08em', margin: '0 0 2px' }}>
                    Utilization{target ? ` · target ${target.toFixed(0)}%` : ''}
                  </p>
                  <p className="font-data" style={{ fontSize: 32, fontWeight: 700, lineHeight: 1, color: barColor, margin: 0, letterSpacing: '-0.03em' }}>{util.toFixed(1)}%</p>
                  {item.prev && <Delta now={item.util} prev={item.prev.util} month={compare.month} />}
                  {compare && !item.prev && <span style={{ fontSize: 10, fontWeight: 600, color: 'var(--text-3)' }}>not in {compare.month}</span>}
                </div>
              </div>
              <div style={{ height: 4, background: '#F0EEE9', borderRadius: 4, overflow: 'hidden' }}>
                <div className={item.attainment >= ATTAINMENT_OK ? 'bar-glow' : ''} style={{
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
    </>
  );
};

export default GroupedView;
