import { useState, useMemo } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, PieChart, Pie,
} from 'recharts';
import { UserCheck, Clock, Activity, Target, CheckCircle2, AlertCircle } from 'lucide-react';
import { REGION_COLORS, NB_COLORS } from '../lib/constants';
import { EmptyState, Delta } from '../components/common';
import { NB_CATEGORIES, isBillableTeam, summarize, summarizeBy, sumOf, utilColor, attainmentColor, targetUtil, isOver100 } from '../lib/utilization';

const CHART_KEYS = {
  month:    d => d.month    || 'N/A',
  region:   d => d.region   || 'N/A',
  employee: d => d.employee || 'N/A',
};

// Las cifras de las tarjetas del mes anterior, para las flechas ▲▼.
const kpiValues = (rows) => {
  const s = summarize(rows);
  return { headcount: s.headcount, total: s.total, util: s.util, attainment: s.attainment, billable: s.billable, nonBill: sumOf(rows, 'nonBillableHours') };
};

const DashboardView = ({ data, compare }) => {
  const [chartView, setChartView] = useState('employee');
  const prev = useMemo(() => (compare ? kpiValues(compare.data) : null), [compare]);

  const stats = useMemo(() => {
    const s = summarize(data);
    // Personas sobre 100% en un mes (facturaron más que sus horas disponibles).
    const over100 = data.filter(d => isBillableTeam(d) && isOver100(summarize([d]))).length;
    const months = new Set(data.map(d => d.month)).size;
    // Las horas no facturables incluyen al Non Billable Team, a diferencia de los porcentajes.
    return {
      ...s, over100, months, nonBill: sumOf(data, 'nonBillableHours'),
      utilColor: utilColor(s), targetUtil: targetUtil(s), util: s.util ?? 0, attainment: s.attainment ?? 0,
    };
  }, [data]);

  const chartData = useMemo(() => {
    let r = summarizeBy(data.filter(isBillableTeam), CHART_KEYS[chartView]).map(g => ({
      name: g.name,
      utilPercent: g.util === null ? 0 : Number(g.util.toFixed(1)),
      color: utilColor(g),
    }));
    if (chartView === 'month') r.sort((a, b) => a.name.localeCompare(b.name));
    else r.sort((a, b) => b.utilPercent - a.utilPercent);
    if (chartView === 'employee') r = r.slice(0, 15);
    return r;
  }, [data, chartView]);

  const nbBreakdown = useMemo(() => NB_CATEGORIES
    .map((c, i) => ({ ...c, value: sumOf(data, c.key), color: NB_COLORS[i] }))
    .filter(c => c.value > 0)
    .sort((a, b) => b.value - a.value), [data]);

  if (!data.length) return <EmptyState />;

  // `key` es el campo de kpiValues con que se compara; `deltaUnit` 'pp' para porcentajes.
  const kpis = [
    { label: 'Headcount',    value: stats.headcount,             unit: '',  icon: <UserCheck size={16} />,    accent: '#00bcff', key: 'headcount', deltaUnit: '' },
    { label: 'Logged Hours', value: stats.total.toFixed(0),      unit: 'h', icon: <Clock size={16} />,        accent: '#6B7280', key: 'total', deltaUnit: 'h' },
    { label: 'Utilization',  value: stats.util.toFixed(1),       unit: '%', icon: <Activity size={16} />,     accent: stats.utilColor, key: 'util', deltaUnit: 'pp',
      note: stats.targetUtil ? `Target ${stats.targetUtil.toFixed(1)}%` : null },
    { label: 'Attainment',   value: stats.attainment.toFixed(1), unit: '%', icon: <Target size={16} />,       accent: attainmentColor(stats.attainment), key: 'attainment', deltaUnit: 'pp',
      note: stats.over100 ? `${stats.over100} ${stats.months > 1 ? 'person-months' : 'people'} over 100% util.` : 'Billable ÷ target' },
    { label: 'Billable',     value: stats.billable.toFixed(0),   unit: 'h', icon: <CheckCircle2 size={16} />, accent: '#00bcff', key: 'billable', deltaUnit: 'h' },
    { label: 'Non-Billable', value: stats.nonBill.toFixed(0),    unit: 'h', icon: <AlertCircle size={16} />,  accent: '#FFB800', key: 'nonBill', deltaUnit: 'h' },
  ];

  const tooltipStyle = { fontFamily: 'Outfit, sans-serif', borderRadius: 10, border: '1px solid var(--border)', fontSize: 12 };

  return (
    <div className="animate-in" style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>

      <div className="card-grid kpi-6" style={{ gap: 12 }}>
        {kpis.map((kpi, i) => (
          <div key={i} className="stat-card" style={{
            background: 'var(--bg-card)', borderRadius: 12,
            border: '1px solid var(--border)', padding: '18px 18px 16px',
            display: 'flex', flexDirection: 'column', gap: 12,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-3)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>{kpi.label}</span>
              <span style={{ color: kpi.accent, opacity: 0.8 }}>{kpi.icon}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 2 }}>
              <span className="font-data" style={{ fontSize: 28, fontWeight: 700, lineHeight: 1, color: 'var(--text-1)', letterSpacing: '-0.02em' }}>{kpi.value}</span>
              <span className="font-data" style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-3)' }}>{kpi.unit}</span>
            </div>
            {prev && (
              <span style={{ marginTop: -6, fontSize: 10, color: 'var(--text-3)' }}>
                <Delta now={Number(stats[kpi.key])} prev={prev[kpi.key]} unit={kpi.deltaUnit} month={compare.month} size={11} /> vs {compare.month}
              </span>
            )}
            {kpi.note && <span style={{ fontSize: 10, fontWeight: 600, color: kpi.accent, marginTop: -6 }}>{kpi.note}</span>}
          </div>
        ))}
      </div>

      <div className="split-320" style={{ gap: 16 }}>
        <div style={{ background: 'var(--bg-card)', borderRadius: 16, border: '1px solid var(--border)', padding: '24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
            <div>
              <h3 style={{ fontSize: 14, fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--text-1)', margin: 0 }}>Utilization Distribution</h3>
              <p style={{ fontSize: 11, color: 'var(--text-3)', margin: '3px 0 0' }}>Billable ÷ Available hours</p>
            </div>
            <div style={{ display: 'flex', background: '#F5F4F0', borderRadius: 8, padding: 3, gap: 2 }}>
              {[['employee','Personnel'],['region','Region'],['month','Month']].map(([v, lbl]) => (
                <button key={v} onClick={() => setChartView(v)} style={{
                  padding: '5px 10px', borderRadius: 6, border: 'none', cursor: 'pointer',
                  fontSize: 10, fontWeight: 700, letterSpacing: '0.05em', textTransform: 'uppercase',
                  fontFamily: 'Outfit, sans-serif',
                  background: chartView === v ? '#fff' : 'transparent',
                  color: chartView === v ? 'var(--text-1)' : 'var(--text-3)',
                  boxShadow: chartView === v ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
                  transition: 'all 0.15s',
                }}>{lbl}</button>
              ))}
            </div>
          </div>
          <div style={{ height: 280 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 4, right: 4, left: -28, bottom: chartView === 'employee' ? 52 : 4 }}>
                <CartesianGrid strokeDasharray="2 4" vertical={false} stroke="#F0EEE9" />
                <XAxis dataKey="name" axisLine={false} tickLine={false}
                  tick={{ fontSize: 10, fill: '#9CA3AF', fontFamily: 'Outfit, sans-serif', fontWeight: 600 }}
                  angle={chartView === 'employee' ? -38 : 0}
                  textAnchor={chartView === 'employee' ? 'end' : 'middle'} />
                <YAxis fontSize={10} axisLine={false} tickLine={false}
                  tick={{ fill: '#9CA3AF', fontFamily: 'JetBrains Mono, monospace' }}
                  tickFormatter={v => `${v}%`} />
                <Tooltip
                  cursor={{ fill: 'rgba(0,0,0,0.03)', radius: 6 }}
                  contentStyle={{ ...tooltipStyle, boxShadow: '0 8px 24px rgba(0,0,0,0.08)' }}
                  formatter={v => [`${v}%`, 'Utilization']} />
                <Bar dataKey="utilPercent" radius={[4,4,0,0]} barSize={chartView === 'employee' ? 18 : 36}>
                  {chartData.map((entry, i) => (
                    <Cell key={i} fill={chartView === 'region' ? (REGION_COLORS[entry.name] || '#6B7280') : entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div style={{ background: 'var(--bg-card)', borderRadius: 16, border: '1px solid var(--border)', padding: '24px', display: 'flex', flexDirection: 'column' }}>
          <h3 style={{ fontSize: 14, fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--text-1)', margin: '0 0 4px', textAlign: 'center' }}>Hours Mix</h3>
          <p style={{ fontSize: 11, color: 'var(--text-3)', margin: '0 0 16px', textAlign: 'center' }}>Billable vs Non-Billable</p>
          <div style={{ height: 160 }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={[
                  { name: 'Billable',     value: stats.billable },
                  { name: 'Non-Billable', value: stats.nonBill  },
                ]} innerRadius={48} outerRadius={68} paddingAngle={5} dataKey="value" startAngle={90} endAngle={-270}>
                  <Cell fill="#00bcff" stroke="none" />
                  <Cell fill="#F0EEE9" stroke="none" />
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
            {[
              { label: 'Billable',     value: stats.billable, color: '#00bcff' },
              { label: 'Non-Billable', value: stats.nonBill,  color: '#E5E3DC' },
            ].map((row, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div style={{ width: 8, height: 8, borderRadius: '50%', background: row.color }} />
                  <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-2)' }}>{row.label}</span>
                </div>
                <span className="font-data" style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-1)' }}>{row.value.toFixed(0)}h</span>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 6 }}>
            {[
              { label: 'Target',     value: `${stats.target.toFixed(0)}h` },
              { label: 'Attainment', value: `${stats.attainment.toFixed(1)}%`, color: attainmentColor(stats.attainment) },
            ].map((row, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-3)' }}>{row.label}</span>
                <span className="font-data" style={{ fontSize: 12, fontWeight: 700, color: row.color || 'var(--text-1)' }}>{row.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {nbBreakdown.length > 0 && (
        <div style={{ background: 'var(--bg-card)', borderRadius: 16, border: '1px solid var(--border)', padding: '24px' }}>
          <div style={{ marginBottom: 20 }}>
            <h3 style={{ fontSize: 14, fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--text-1)', margin: 0 }}>Non-Billable Breakdown</h3>
            <p style={{ fontSize: 11, color: 'var(--text-3)', margin: '3px 0 0' }}>Hours by category</p>
          </div>
          <div className="split-half" style={{ gap: 24 }}>
            <div style={{ height: 240 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={nbBreakdown} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="2 4" horizontal={false} stroke="#F0EEE9" />
                  <XAxis type="number" fontSize={10} axisLine={false} tickLine={false}
                    tick={{ fill: '#9CA3AF', fontFamily: 'JetBrains Mono, monospace' }} />
                  <YAxis type="category" dataKey="label" width={120} fontSize={11} axisLine={false} tickLine={false}
                    tick={{ fill: 'var(--text-2)', fontFamily: 'Outfit, sans-serif', fontWeight: 600 }} />
                  <Tooltip contentStyle={tooltipStyle} formatter={v => [`${v.toFixed(1)}h`, 'Hours']} />
                  <Bar dataKey="value" radius={[0,4,4,0]} barSize={14}>
                    {nbBreakdown.map((e, i) => <Cell key={i} fill={e.color} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, alignContent: 'start' }}>
              {nbBreakdown.map((cat, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#F8F7F4', borderRadius: 8, padding: '8px 10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                    <div style={{ width: 8, height: 8, borderRadius: '50%', background: cat.color, flexShrink: 0 }} />
                    <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-2)' }}>{cat.label}</span>
                  </div>
                  <span className="font-data" style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-1)', marginLeft: 6 }}>{cat.value.toFixed(0)}h</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DashboardView;
