import { useState, useMemo } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, PieChart, Pie,
} from 'recharts';
import { FolderKanban, CheckCircle2, Clock, AlertCircle, TrendingUp, Target, Activity, UserCheck } from 'lucide-react';
import { FilterControl, MultiSelect } from '../components/common';
import { ProjectHeader, ProjectRow } from '../components/ProjectRow';

const usd = (n) => `$${n.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;

const ProjectsOverview = ({ data, onOpenProject }) => {
  const [filterHealth,    setFilterHealth]    = useState('All');
  const [filterState,     setFilterState]     = useState('All');
  const [filterManagers,  setFilterManagers]  = useState([]);
  const [filterOwner,     setFilterOwner]     = useState('All');
  const [filterBillable,  setFilterBillable]  = useState('All');
  const [filterEscalated, setFilterEscalated] = useState(false);
  const [filterNoHours,   setFilterNoHours]   = useState(false);
  const [filterOverdue,   setFilterOverdue]   = useState(false);
  const [search,          setSearch]          = useState('');

  const today = new Date().toISOString().split('T')[0];
  const isNoHours = (p) => p.budgetedHours > 0 && p.contractedHoursRem === 0;
  const isOverdue = (p) => p.projectState === 'Active' && p.targetGoLiveDate && p.targetGoLiveDate < today;

  const filtered = useMemo(() => data.filter(p => {
    if (filterEscalated && !p.isEscalated) return false;
    if (filterHealth !== 'All' && p.health !== filterHealth) return false;
    if (filterState  !== 'All' && p.projectState !== filterState) return false;
    if (filterManagers.length > 0 && !filterManagers.includes(p.projectOwnerManager)) return false;
    if (filterOwner  !== 'All' && p.projectOwner !== filterOwner) return false;
    if (filterBillable !== 'All') {
      const billable = p.utilizationCategory === 'Billable';
      if ((filterBillable === 'Billable' && !billable) || (filterBillable === 'Non-Billable' && billable)) return false;
    }
    if (filterNoHours && !isNoHours(p)) return false;
    if (filterOverdue && !isOverdue(p)) return false;
    if (search) {
      const q = search.toLowerCase();
      if (!p.accountName?.toLowerCase().includes(q) &&
          !p.projectName?.toLowerCase().includes(q) &&
          !p.projectId?.toLowerCase().includes(q)) return false;
    }
    return true;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [data, filterHealth, filterState, filterManagers, filterOwner, filterBillable, filterEscalated, filterNoHours, filterOverdue, search, today]);

  const total        = filtered.length;
  const active       = filtered.filter(p => p.projectState === 'Active').length;
  const onHold       = filtered.filter(p => p.projectState === 'On Hold').length;
  const redCount     = filtered.filter(p => p.health === 'Red').length;
  const yellowCount  = filtered.filter(p => p.health === 'Yellow').length;
  const greenCount   = filtered.filter(p => p.health === 'Green').length;
  const escalated    = filtered.filter(p => p.isEscalated).length;
  const noHours      = filtered.filter(isNoHours).length;
  const overdue      = filtered.filter(isOverdue).length;
  const bookingValue = filtered.reduce((s, p) => s + (p.bookingValue || 0), 0);
  const projectRate  = filtered.reduce((s, p) => s + (p.projectRateConverted || 0), 0);
  const budgeted     = filtered.reduce((s, p) => s + (p.budgetedHours || 0), 0);
  const remaining    = filtered.reduce((s, p) => s + (p.contractedHoursRem || 0), 0);
  const used         = budgeted - remaining;
  const pctUsed      = budgeted > 0 ? (used / budgeted) * 100 : 0;
  const kpmg         = filtered.filter(p => p.kpmgAssigned).length;
  const exclBilling  = filtered.filter(p => p.excludeFromBilling).length;

  const resetKpiFilters = () => { setFilterHealth('All'); setFilterState('All'); setFilterEscalated(false); setFilterNoHours(false); setFilterOverdue(false); };
  const pick = (fn) => () => { setFilterEscalated(false); setFilterNoHours(false); setFilterOverdue(false); fn(); };
  const kpiCards = [
    { key: 'total',     label: 'Total',     value: total,       color: '#6B7280', icon: <FolderKanban size={15} />, active: filterHealth === 'All' && filterState === 'All' && !filterEscalated && !filterNoHours && !filterOverdue, onClick: resetKpiFilters },
    { key: 'active',    label: 'Active',    value: active,      color: '#00bcff', icon: <CheckCircle2 size={15} />, active: filterState === 'Active',  onClick: pick(() => { setFilterState('Active');  setFilterHealth('All'); }) },
    { key: 'onhold',    label: 'On Hold',   value: onHold,      color: '#FFB800', icon: <Clock size={15} />,        active: filterState === 'On Hold', onClick: pick(() => { setFilterState('On Hold'); setFilterHealth('All'); }) },
    { key: 'red',       label: 'Red',       value: redCount,    color: '#F87171', icon: <AlertCircle size={15} />,  active: filterHealth === 'Red',    onClick: pick(() => { setFilterHealth('Red');    setFilterState('All'); }) },
    { key: 'yellow',    label: 'Yellow',    value: yellowCount, color: '#FFB800', icon: <AlertCircle size={15} />,  active: filterHealth === 'Yellow', onClick: pick(() => { setFilterHealth('Yellow'); setFilterState('All'); }) },
    { key: 'escalated', label: 'Escalated', value: escalated,   color: '#F472B6', icon: <TrendingUp size={15} />,   active: filterEscalated,           onClick: pick(() => { setFilterEscalated(true); setFilterState('All'); setFilterHealth('All'); }) },
    { key: 'nohours',   label: 'No Hours',  value: noHours,     color: '#F87171', icon: <Clock size={15} />,        active: filterNoHours,             onClick: pick(() => setFilterNoHours(true)) },
    { key: 'overdue',   label: 'Overdue',   value: overdue,     color: '#FB923C', icon: <AlertCircle size={15} />,  active: filterOverdue,             onClick: pick(() => setFilterOverdue(true)) },
  ];

  const allPhases   = useMemo(() => [...new Set(data.map(p => p.currentPhase).filter(Boolean))].sort(), [data]);
  const allStates   = useMemo(() => [...new Set(data.map(p => p.projectState).filter(Boolean))].sort(), [data]);
  const allManagers = useMemo(() => [...new Set(data.map(p => p.projectOwnerManager).filter(Boolean))].sort(), [data]);
  const allOwners   = useMemo(() => {
    const base = filterManagers.length === 0 ? data : data.filter(p => filterManagers.includes(p.projectOwnerManager));
    return [...new Set(base.map(p => p.projectOwner).filter(Boolean))].sort();
  }, [data, filterManagers]);

  const phaseChartData = allPhases.map(ph => ({
    name: ph.length > 12 ? ph.slice(0, 12) + '…' : ph,
    fullName: ph,
    Green:  filtered.filter(p => p.currentPhase === ph && p.health === 'Green').length,
    Yellow: filtered.filter(p => p.currentPhase === ph && p.health === 'Yellow').length,
    Red:    filtered.filter(p => p.currentPhase === ph && p.health === 'Red').length,
  }));

  const healthPieData = [
    { name: 'Green',  value: greenCount,  color: '#22C55E' },
    { name: 'Yellow', value: yellowCount, color: '#FFB800' },
    { name: 'Red',    value: redCount,    color: '#F87171' },
  ].filter(d => d.value > 0);

  if (data.length === 0) return (
    <div className="animate-in" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: 400, gap: 12 }}>
      <FolderKanban size={40} style={{ color: 'var(--text-3)' }} />
      <p style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-2)', margin: 0 }}>No projects loaded</p>
      <p style={{ fontSize: 12, color: 'var(--text-3)', margin: 0 }}>Upload a project report to get started</p>
    </div>
  );

  const miniLabel = { fontSize: 9, fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.08em' };
  const miniCard  = { background: 'var(--bg-card)', borderRadius: 10, padding: '12px 16px', border: '1px solid var(--border)' };
  const chartTooltip = { borderRadius: 10, border: '1px solid var(--border)', fontFamily: 'Outfit', fontSize: 11 };
  const usedColor = pctUsed > 80 ? '#F87171' : pctUsed > 50 ? '#FFB800' : '#4ADE80';

  return (
    <div className="animate-in">
      <div className="card-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 14, marginBottom: 28 }}>
        {kpiCards.map(k => (
          <button key={k.key} onClick={k.onClick} className="stat-card" style={{
            background: k.active ? `${k.color}10` : 'var(--bg-card)', borderRadius: 16, padding: '18px 20px',
            border: k.active ? `1.5px solid ${k.color}60` : '1px solid var(--border)',
            position: 'relative', overflow: 'hidden', cursor: 'pointer', textAlign: 'left', width: '100%',
            fontFamily: 'Outfit, sans-serif', transition: 'all 0.18s',
            boxShadow: k.active ? `0 4px 20px -4px ${k.color}30` : 'none',
          }}>
            <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 2, background: `linear-gradient(90deg, ${k.color}${k.active ? '80' : '40'}, ${k.color}10)` }} />
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <span style={{ fontSize: 9, fontWeight: 700, color: k.active ? k.color : 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>{k.label}</span>
              <span style={{ color: k.color, opacity: k.active ? 1 : 0.7 }}>{k.icon}</span>
            </div>
            <div className="font-data" style={{ fontSize: 28, fontWeight: 700, color: k.active ? k.color : 'var(--text-1)', lineHeight: 1 }}>{k.value}</div>
            {k.active && (
              <div style={{ marginTop: 8, fontSize: 8, fontWeight: 700, color: k.color, textTransform: 'uppercase', letterSpacing: '0.1em', opacity: 0.8 }}>Filtered ↓</div>
            )}
          </button>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10, marginBottom: 12 }}>
        {[
          { icon: <Target size={12} style={{ color: '#A78BFA' }} />,   label: 'Booking Value',  value: usd(bookingValue) },
          { icon: <Activity size={12} style={{ color: '#38BDF8' }} />, label: 'Project Rate',   value: usd(projectRate) },
          { icon: <Clock size={12} style={{ color: '#4ADE80' }} />,    label: 'Budgeted Hours', value: budgeted.toLocaleString('en-US', { maximumFractionDigits: 1 }) },
          { icon: <Clock size={12} style={{ color: '#00bcff' }} />,    label: 'Hrs Remaining',  value: remaining.toLocaleString('en-US', { maximumFractionDigits: 1 }) },
        ].map(({ icon, label, value }) => (
          <div key={label} style={miniCard}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>{icon}<span style={miniLabel}>{label}</span></div>
            <span className="font-data" style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-1)' }}>{value}</span>
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10, marginBottom: 24 }}>
        {[
          { icon: <AlertCircle size={12} style={{ color: '#F87171' }} />,  label: 'Escalated',          value: escalated },
          { icon: <CheckCircle2 size={12} style={{ color: '#00bcff' }} />, label: 'KPMG Assigned',      value: kpmg },
          { icon: <UserCheck size={12} style={{ color: '#FFB800' }} />,    label: 'Excl. from Billing', value: exclBilling },
          {
            icon: <UserCheck size={12} style={{ color: '#4ADE80' }} />, label: 'Hours Used',
            value: `${used.toLocaleString('en-US', { maximumFractionDigits: 1 })} (${pctUsed.toFixed(1)}%)`,
            extra: (
              <div style={{ marginTop: 6, height: 3, background: 'var(--border)', borderRadius: 3, overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${Math.min(pctUsed, 100)}%`, background: usedColor, borderRadius: 3 }} />
              </div>
            ),
          },
        ].map(({ icon, label, value, extra }) => (
          <div key={label} style={miniCard}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>{icon}<span style={miniLabel}>{label}</span></div>
            <span className="font-data" style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-1)' }}>{value}</span>
            {extra}
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 10, marginBottom: 24, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <FilterControl label="State" value={filterState} options={['All', ...allStates]} onChange={setFilterState} />
        <MultiSelect label="Manager" selected={filterManagers} options={allManagers} onChange={v => { setFilterManagers(v); setFilterOwner('All'); }} />
        <FilterControl label="Owner" value={filterOwner} options={['All', ...allOwners]} onChange={setFilterOwner} />
        <FilterControl label="Billable" value={filterBillable} options={['All', 'Billable', 'Non-Billable']} onChange={setFilterBillable} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <label style={{ fontSize: 9, fontWeight: 700, color: 'var(--text-3)', letterSpacing: '0.1em', textTransform: 'uppercase', paddingLeft: 2 }}>Search</label>
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Account / Project ID…" style={{
            fontFamily: 'Outfit, sans-serif', fontSize: 12, fontWeight: 500, color: 'var(--text-1)', background: 'var(--bg-card)',
            border: '1px solid var(--border)', borderRadius: 8, padding: '7px 12px', outline: 'none', width: 200,
          }} />
        </div>
      </div>

      <div className="split-260" style={{ gap: 20, marginBottom: 28 }}>
        <div style={{ background: 'var(--bg-card)', borderRadius: 16, padding: '22px', border: '1px solid var(--border)' }}>
          <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-2)', letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: 16 }}>Projects by Phase &amp; Health</div>
          <ResponsiveContainer width="100%" height={190}>
            <BarChart data={phaseChartData} barSize={12} barCategoryGap="30%">
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 9, fill: 'var(--text-3)', fontFamily: 'Outfit' }} tickLine={false} axisLine={false} />
              <YAxis tick={{ fontSize: 9, fill: 'var(--text-3)', fontFamily: 'JetBrains Mono' }} tickLine={false} axisLine={false} width={24} />
              <Tooltip contentStyle={chartTooltip} formatter={(v, n) => [v, n]} />
              <Bar dataKey="Green"  stackId="a" fill="#00bcff" />
              <Bar dataKey="Yellow" stackId="a" fill="#FFB800" />
              <Bar dataKey="Red"    stackId="a" fill="#F87171" radius={[4,4,0,0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div style={{ background: 'var(--bg-card)', borderRadius: 16, padding: '22px', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 12 }}>
            <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-2)', letterSpacing: '0.1em', textTransform: 'uppercase' }}>Health Mix</div>
            <span style={{ fontSize: 8, fontWeight: 600, color: '#6B7280', background: '#F3F4F6', border: '1px solid var(--border)', borderRadius: 4, padding: '2px 6px', letterSpacing: '0.04em' }}>From Salesforce</span>
          </div>
          <ResponsiveContainer width="100%" height={130}>
            <PieChart>
              <Pie data={healthPieData} cx="50%" cy="50%" innerRadius={38} outerRadius={56} dataKey="value" paddingAngle={3}>
                {healthPieData.map((e, i) => <Cell key={i} fill={e.color} />)}
              </Pie>
              <Tooltip contentStyle={chartTooltip} />
            </PieChart>
          </ResponsiveContainer>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
            {healthPieData.map(h => (
              <div key={h.name} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <div style={{ width: 8, height: 8, borderRadius: 2, background: h.color }} />
                  <span style={{ fontSize: 12, color: h.color, fontWeight: 700 }}>{h.name}</span>
                </div>
                <span className="font-data" style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-1)' }}>{h.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div style={{ background: 'var(--bg-card)', borderRadius: 16, border: '1px solid var(--border)', overflow: 'hidden' }}>
        <div style={{ padding: '14px 20px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-1)' }}>Projects</span>
          <span className="font-data" style={{ fontSize: 10, color: 'var(--text-3)' }}>{filtered.length} shown</span>
        </div>
        <div style={{ maxHeight: 540, overflow: 'auto' }}>
          <ProjectHeader borderBottom="1px solid var(--border)" sticky />
          {filtered.length === 0 ? (
            <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-3)', fontSize: 13, fontWeight: 600 }}>No projects match the filters</div>
          ) : filtered.slice(0, 250).map((p, i) => (
            <ProjectRow key={p.id} p={p} today={today} isLast={i === filtered.length - 1} onOpen={onOpenProject} />
          ))}
        </div>
      </div>
    </div>
  );
};

export default ProjectsOverview;
