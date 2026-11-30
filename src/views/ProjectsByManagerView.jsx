import { useState, useMemo } from 'react';
import { Users, ChevronRight } from 'lucide-react';
import { FilterControl } from '../components/common';
import { ProjectHeader, ProjectRow } from '../components/ProjectRow';
import { HEALTH_COLOR } from '../lib/projects';
import { todayStr, fmtUsd } from '../lib/format';

const HealthCount = ({ count, color }) => count > 0 && (
  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
    <div style={{ width: 7, height: 7, borderRadius: '50%', background: color }} />
    <span className="font-data" style={{ fontSize: 11, fontWeight: 700, color }}>{count}</span>
  </div>
);

const smallCaps = { fontSize: 9, color: 'var(--text-3)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em' };

const ProjectsByManagerView = ({ data, onOpenProject }) => {
  const [filterHealth, setFilterHealth] = useState('All');
  const [filterState,  setFilterState]  = useState('All');
  const [filterPhase,  setFilterPhase]  = useState('All');
  const [search,       setSearch]       = useState('');
  const [expanded,     setExpanded]     = useState({});
  const today = todayStr();

  const allPhases = useMemo(() => [...new Set(data.map(p => p.currentPhase).filter(Boolean))].sort(), [data]);
  const allStates = useMemo(() => [...new Set(data.map(p => p.projectState).filter(Boolean))].sort(), [data]);

  const filtered = useMemo(() => data.filter(p => {
    if (filterHealth !== 'All' && p.health !== filterHealth) return false;
    if (filterState  !== 'All' && p.projectState !== filterState) return false;
    if (filterPhase  !== 'All' && p.currentPhase !== filterPhase) return false;
    if (search) {
      const q = search.toLowerCase();
      if (!p.accountName?.toLowerCase().includes(q) &&
          !p.projectName?.toLowerCase().includes(q) &&
          !p.projectId?.toLowerCase().includes(q) &&
          !p.projectOwnerManager?.toLowerCase().includes(q)) return false;
    }
    return true;
  }), [data, filterHealth, filterState, filterPhase, search]);

  const groups = useMemo(() => {
    const map = {};
    for (const p of filtered) {
      const m = p.projectOwnerManager || 'Unassigned';
      (map[m] ||= []).push(p);
    }
    return Object.entries(map).map(([manager, projects]) => ({
      manager, projects,
      total:  projects.length,
      active: projects.filter(p => p.projectState === 'Active').length,
      red:    projects.filter(p => p.health === 'Red').length,
      yellow: projects.filter(p => p.health === 'Yellow').length,
      green:  projects.filter(p => p.health === 'Green').length,
      value:  projects.reduce((s, p) => s + (p.bookingValue || 0), 0),
    })).sort((a, b) => b.total - a.total);
  }, [filtered]);

  const setAll = (open) => {
    const next = {};
    groups.forEach(g => { next[g.manager] = open; });
    setExpanded(next);
  };

  if (data.length === 0) return (
    <div className="animate-in" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: 400, gap: 12 }}>
      <Users size={40} style={{ color: 'var(--text-3)' }} />
      <p style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-2)', margin: 0 }}>No projects loaded</p>
      <p style={{ fontSize: 12, color: 'var(--text-3)', margin: 0 }}>Upload a project report first</p>
    </div>
  );

  const btn = { fontSize: 10, fontWeight: 700, fontFamily: 'Outfit, sans-serif', borderRadius: 6, padding: '4px 10px', cursor: 'pointer' };

  return (
    <div className="animate-in">
      <div style={{ display: 'flex', gap: 10, marginBottom: 20, flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <FilterControl label="Health" value={filterHealth} options={['All', 'Green', 'Yellow', 'Red']} onChange={setFilterHealth} />
          <FilterControl label="State"  value={filterState}  options={['All', ...allStates]} onChange={setFilterState} />
          <FilterControl label="Phase"  value={filterPhase}  options={['All', ...allPhases]} onChange={setFilterPhase} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <label style={{ fontSize: 9, fontWeight: 700, color: 'var(--text-3)', letterSpacing: '0.1em', textTransform: 'uppercase', paddingLeft: 2 }}>Search</label>
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Account / Manager…" style={{
              fontFamily: 'Outfit, sans-serif', fontSize: 12, fontWeight: 500, color: 'var(--text-1)', background: 'var(--bg-card)',
              border: '1px solid var(--border)', borderRadius: 8, padding: '7px 12px', outline: 'none', width: 180,
            }} />
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <span className="font-data" style={{ fontSize: 10, color: 'var(--text-3)' }}>{groups.length} managers · {filtered.length} projects</span>
          <button onClick={() => setAll(true)} style={{ ...btn, color: 'var(--accent)', background: 'var(--accent-dim)', border: 'none' }}>Expand all</button>
          <button onClick={() => setAll(false)} style={{ ...btn, color: 'var(--text-3)', background: 'var(--bg-card)', border: '1px solid var(--border)' }}>Collapse all</button>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {groups.map(g => {
          const open = !!expanded[g.manager];
          return (
            <div key={g.manager} style={{ background: 'var(--bg-card)', borderRadius: 16, border: '1px solid var(--border)', overflow: 'hidden' }}>
              <button
                onClick={() => setExpanded(prev => ({ ...prev, [g.manager]: !prev[g.manager] }))}
                style={{
                  width: '100%', padding: '14px 20px', background: 'none', border: 'none', cursor: 'pointer',
                  display: 'flex', alignItems: 'center', gap: 14, textAlign: 'left',
                  borderBottom: open ? '1px solid var(--border)' : 'none', transition: 'background 0.15s',
                }}
                onMouseEnter={e => (e.currentTarget.style.background = '#F8F7F4')}
                onMouseLeave={e => (e.currentTarget.style.background = 'none')}>
                <ChevronRight size={14} style={{ color: 'var(--text-3)', transform: open ? 'rotate(90deg)' : 'none', transition: 'transform 0.2s', flexShrink: 0 }} />
                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-1)', flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{g.manager}</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
                  <HealthCount count={g.red}    color={HEALTH_COLOR.Red} />
                  <HealthCount count={g.yellow} color={HEALTH_COLOR.Yellow} />
                  <HealthCount count={g.green}  color={HEALTH_COLOR.Green} />
                </div>
                <div style={{ width: 1, height: 16, background: 'var(--border)', flexShrink: 0 }} />
                <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexShrink: 0 }}>
                  <div style={{ textAlign: 'right' }}>
                    <div className="font-data" style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-1)' }}>{g.total}</div>
                    <div style={smallCaps}>projects</div>
                  </div>
                  {g.value > 0 && (
                    <div style={{ textAlign: 'right' }}>
                      <div className="font-data" style={{ fontSize: 13, fontWeight: 700, color: '#A78BFA' }}>{fmtUsd(g.value)}</div>
                      <div style={smallCaps}>value</div>
                    </div>
                  )}
                </div>
              </button>
              {open && (
                <div style={{ overflowX: 'auto' }}>
                  <ProjectHeader valueLabel="Value" padding="7px 20px" background="#FAFAF8" />
                  {g.projects.map(p => <ProjectRow key={p.id} p={p} today={today} nested onOpen={onOpenProject} />)}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default ProjectsByManagerView;
