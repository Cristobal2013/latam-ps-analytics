import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import RegionView from './RegionView';
import GroupedView from './GroupedView';

// Una sola vista para el desglose de utilización (antes By Region, By Manager y By Employee).
// "Group by" elige el nivel; al hacer clic se baja: región -> sus managers -> su gente -> ficha.
const LEVELS = [['region', 'Region'], ['manager', 'Manager'], ['employee', 'Person']];

const Toggle = ({ value, onChange }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
    <span style={{ fontSize: 9, fontWeight: 700, color: 'var(--text-3)', letterSpacing: '0.1em', textTransform: 'uppercase', paddingLeft: 2 }}>Group by</span>
    <div style={{ display: 'flex', background: '#fff', border: '1px solid var(--border)', borderRadius: 8, padding: 2 }}>
      {LEVELS.map(([key, label]) => (
        <button key={key} onClick={() => onChange(key)} style={{
          fontFamily: 'Outfit, sans-serif', fontSize: 12, fontWeight: 700, border: 'none', borderRadius: 6, padding: '5px 14px', cursor: 'pointer',
          background: value === key ? 'var(--accent-dim)' : 'transparent', color: value === key ? 'var(--accent)' : 'var(--text-2)',
        }}>{label}</button>
      ))}
    </div>
  </div>
);

const crumb = (active) => ({
  border: 'none', background: 'none', padding: 0, fontFamily: 'Outfit, sans-serif', fontSize: 12,
  fontWeight: active ? 800 : 600, color: active ? 'var(--text-1)' : 'var(--accent)', cursor: active ? 'default' : 'pointer',
});

const TeamView = ({ data, compare, onOpenPerson }) => {
  const [level, setLevel] = useState('region');
  // Nivel elegido en "Group by": "Everyone" vuelve a él.
  const [rootLevel, setRootLevel] = useState('region');
  // Lo elegido al bajar: { region, manager } (cada uno opcional).
  const [path, setPath] = useState({});

  const inPath = (d) => (!path.region || (d.region || 'N/A') === path.region) && (!path.manager || d.manager === path.manager);
  const scoped = data.filter(inPath);
  const scopedCompare = compare ? { ...compare, data: compare.data.filter(inPath) } : null;

  // Cambiar "Group by" a mano vuelve a empezar desde todo el equipo.
  const regroup = (l) => { setLevel(l); setRootLevel(l); setPath({}); };
  const crumbs = [
    { label: 'Everyone', go: () => { setPath({}); setLevel(rootLevel); } },
    ...(path.region ? [{ label: path.region, go: () => { setPath({ region: path.region }); setLevel('manager'); } }] : []),
    ...(path.manager ? [{ label: path.manager, go: () => {} }] : []),
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}>
        <Toggle value={level} onChange={regroup} />
        <nav aria-label="Breadcrumb" style={{ display: 'flex', alignItems: 'center', gap: 6, paddingBottom: 6, flexWrap: 'wrap' }}>
          {crumbs.map((c, i) => {
            const last = i === crumbs.length - 1;
            return (
              <span key={c.label} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button onClick={last ? undefined : c.go} style={crumb(last)}>{c.label}</button>
                {!last && <ChevronRight size={12} style={{ color: 'var(--text-3)' }} />}
              </span>
            );
          })}
          <span style={{ fontSize: 11, color: 'var(--text-3)', marginLeft: 8 }}>
            {level === 'employee' ? 'Click a person to open their profile' : 'Click a card to see who is in it'}
          </span>
        </nav>
      </div>

      {level === 'region' && (
        <RegionView data={scoped} compare={scopedCompare} onSelectRegion={(region) => { setPath({ region }); setLevel('manager'); }} />
      )}
      {level === 'manager' && (
        <GroupedView key={`m-${path.region || ''}`} data={scoped} groupKey="manager" compare={scopedCompare}
          onSelect={(item) => { setPath(p => ({ ...p, manager: item.name })); setLevel('employee'); }}
          selectHint={(item) => `See ${item.name}'s team`} />
      )}
      {level === 'employee' && (
        <GroupedView key={`e-${path.region || ''}-${path.manager || ''}`} data={scoped} groupKey="employee" showDetail compare={scopedCompare}
          onSelect={(item) => onOpenPerson?.({ employee: item.name, email: item.items[0]?.email || '' })}
          selectHint={(item) => `Open ${item.name}'s profile`} />
      )}
    </div>
  );
};

export default TeamView;
