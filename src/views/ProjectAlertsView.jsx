import { useState, useMemo } from 'react';
import { BellRing, ChevronRight, Database } from 'lucide-react';
import { FilterControl, MultiSelect, SearchBox, ExportButton } from '../components/common';
import { HEALTH_COLOR, ALERT_TYPES, PROJECT_EXPORT_COLUMNS, projectAlerts, uniqueSorted, matchesSearch } from '../lib/projects';
import { todayStr } from '../lib/format';

const LEVEL_COLOR = { red: '#DC2626', amber: '#D97706' };
const ROW = '14px 76px minmax(0,1.3fr) minmax(0,1.5fr) minmax(0,0.8fr) minmax(0,0.8fr) 14px';

// Todos los proyectos con alguna alerta, agrupados por tipo de alerta, para revisar
// el backlog completo de una vez en vez de abrir los proyectos uno por uno.
const ProjectAlertsView = ({ data, onOpenProject }) => {
  const [type,     setType]     = useState('all');
  const [level,    setLevel]    = useState('All');
  const [managers, setManagers] = useState([]);
  const [search,   setSearch]   = useState('');
  const today = todayStr();

  // Una fila por cada (proyecto, alerta).
  const all = useMemo(() => data.flatMap(p => projectAlerts(p, today).map(a => ({ p, ...a }))), [data, today]);
  const allManagers = useMemo(() => uniqueSorted(data, 'projectOwnerManager'), [data]);

  // Filtros distintos del tipo de alerta: las tarjetas muestran las cantidades según estos.
  const scoped = useMemo(() => all.filter(a =>
    (level === 'All' || a.level === level.toLowerCase()) &&
    (managers.length === 0 || managers.includes(a.p.projectOwnerManager)) &&
    matchesSearch(a.p, search, ['accountName', 'projectName', 'projectId', 'projectOwner']),
  ), [all, level, managers, search]);

  const counts = useMemo(() => {
    const c = {};
    for (const a of scoped) {
      c[a.code] ||= { total: 0, red: 0 };
      c[a.code].total++;
      if (a.level === 'red') c[a.code].red++;
    }
    return c;
  }, [scoped]);

  const list = useMemo(() => scoped
    .filter(a => type === 'all' || a.code === type)
    .sort((a, b) => (a.level === b.level ? 0 : a.level === 'red' ? -1 : 1)), [scoped, type]);

  const projectsWithAlerts = new Set(scoped.map(a => a.p.id)).size;

  if (!data.length) return null;

  const card = (t) => {
    const n = counts[t.code]?.total || 0;
    const red = counts[t.code]?.red || 0;
    const on = type === t.code;
    const color = red ? LEVEL_COLOR.red : n ? LEVEL_COLOR.amber : 'var(--text-3)';
    return (
      <button key={t.code} onClick={() => setType(on ? 'all' : t.code)} disabled={!n} style={{
        textAlign: 'left', fontFamily: 'Outfit, sans-serif', cursor: n ? 'pointer' : 'default', opacity: n ? 1 : 0.5,
        background: on ? `${LEVEL_COLOR.amber}12` : 'var(--bg-card)', borderRadius: 12, padding: '12px 14px',
        border: on ? `1.5px solid ${color}` : '1px solid var(--border)', transition: 'all 0.15s',
      }}>
        <div style={{ fontSize: 9, fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 6, minHeight: 22 }}>{t.label}</div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <span className="font-data" style={{ fontSize: 22, fontWeight: 700, color, lineHeight: 1 }}>{n}</span>
          {red > 0 && <span className="font-data" style={{ fontSize: 10, fontWeight: 700, color: LEVEL_COLOR.red }}>{red} red</span>}
        </div>
      </button>
    );
  };

  const groupTitle = (icon, text, note) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '0 0 10px' }}>
      <span style={{ color: 'var(--text-3)', display: 'flex' }}>{icon}</span>
      <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--text-2)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>{text}</span>
      <span style={{ fontSize: 11, color: 'var(--text-3)' }}>{note}</span>
    </div>
  );
  const grid = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 10, marginBottom: 20 };

  return (
    <div className="animate-in">
      <div style={{ display: 'flex', gap: 10, marginBottom: 20, flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <FilterControl label="Level" value={level} options={['All', 'Red', 'Amber']} onChange={setLevel} />
          <MultiSelect label="Manager" selected={managers} options={allManagers} onChange={setManagers} />
          <SearchBox value={search} onChange={setSearch} placeholder="Account / Project / Owner…" />
        </div>
        <span className="font-data" style={{ fontSize: 11, color: 'var(--text-3)' }}>
          {projectsWithAlerts} of {data.length} projects have alerts
        </span>
      </div>

      {groupTitle(<BellRing size={13} />, 'Needs action', 'work on the project')}
      <div style={grid}>{ALERT_TYPES.filter(t => !t.data).map(card)}</div>
      {groupTitle(<Database size={13} />, 'Data to fix', 'update Salesforce')}
      <div style={grid}>{ALERT_TYPES.filter(t => t.data).map(card)}</div>

      <div style={{ background: 'var(--bg-card)', borderRadius: 16, border: '1px solid var(--border)', overflow: 'hidden' }}>
        <div style={{ padding: '12px 20px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-1)' }}>
            {type === 'all' ? 'All alerts' : ALERT_TYPES.find(t => t.code === type).label}
            <span className="font-data" style={{ fontSize: 10, color: 'var(--text-3)', fontWeight: 500, marginLeft: 8 }}>{list.length}</span>
          </span>
          <ExportButton name="project-alerts" rows={list}
            columns={[['Level', a => a.level], ['Alert', a => a.text], ...PROJECT_EXPORT_COLUMNS.map(([h, get]) => [h, a => get(a.p)])]} />
        </div>
        <div style={{ maxHeight: 560, overflow: 'auto' }}>
          {list.length === 0 ? (
            <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-3)', fontSize: 13, fontWeight: 600 }}>No alerts match the filters</div>
          ) : list.slice(0, 400).map((a, i) => (
            <div key={`${a.p.id}-${a.code}-${i}`} role="button" tabIndex={0}
              onClick={() => onOpenProject(a.p)}
              onKeyDown={e => { if (e.key === 'Enter') onOpenProject(a.p); }}
              style={{ display: 'grid', gridTemplateColumns: ROW, gap: 12, alignItems: 'center', padding: '9px 20px', borderBottom: '1px solid var(--border)', cursor: 'pointer', minWidth: 860 }}
              onMouseEnter={e => (e.currentTarget.style.background = '#F8F7F4')}
              onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
              <div style={{ width: 8, height: 8, borderRadius: '50%', background: HEALTH_COLOR[a.p.health] || '#9CA3AF' }} />
              <span className="font-data" style={{ fontSize: 10, color: 'var(--text-3)', fontWeight: 600 }}>{a.p.projectId || a.p.id}</span>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.p.accountName || '—'}</div>
                <div style={{ fontSize: 10, color: 'var(--text-3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.p.projectName}</div>
              </div>
              <span style={{ fontSize: 11, fontWeight: 700, color: LEVEL_COLOR[a.level] }}>{a.text}</span>
              <span style={{ fontSize: 11, color: 'var(--text-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.p.projectOwner || '—'}</span>
              <span style={{ fontSize: 11, color: 'var(--text-3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.p.projectOwnerManager || '—'}</span>
              <ChevronRight size={13} style={{ color: 'var(--text-3)' }} />
            </div>
          ))}
          {list.length > 400 && (
            <div style={{ padding: 12, textAlign: 'center', fontSize: 11, color: 'var(--text-3)' }}>Showing 400 of {list.length}. Filter or export to see all.</div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ProjectAlertsView;
