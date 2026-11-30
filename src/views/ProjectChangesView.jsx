import { useState, useMemo, useEffect } from 'react';
import {
  History, TrendingDown, TrendingUp, CalendarClock, Flame, Rocket, ArrowRightLeft, Layers, PlusCircle, MinusCircle, Clock, ChevronRight, Loader2,
} from 'lucide-react';
import { api } from '../lib/api';
import { compareProjects } from '../lib/projectChanges';
import { HEALTH_COLOR } from '../lib/projects';
import { fmtDate, fmtHours as hrs } from '../lib/format';

// Each category: which list it shows and how to describe one change.
const CATEGORIES = [
  { key: 'healthWorse',     label: 'Health worse',      color: '#F87171', icon: TrendingDown,   describe: c => `${c.from} → ${c.to}` },
  { key: 'goLivePostponed', label: 'Go-live postponed', color: '#FB923C', icon: CalendarClock,  describe: c => `${c.from} → ${c.to} (+${c.days} d)` },
  { key: 'newlyEscalated',  label: 'Newly escalated',   color: '#F472B6', icon: Flame,          describe: () => 'Escalated' },
  { key: 'stateChanged',    label: 'State changed',     color: '#FFB800', icon: ArrowRightLeft, describe: c => `${c.from} → ${c.to}` },
  { key: 'hoursBurned',     label: 'Hours logged',      color: '#38BDF8', icon: Clock,          describe: c => `${hrs(c.hours)} h used` },
  { key: 'wentLive',        label: 'Went live',         color: '#22C55E', icon: Rocket,         describe: c => `Live ${c.date}` },
  { key: 'healthBetter',    label: 'Health better',     color: '#22C55E', icon: TrendingUp,     describe: c => `${c.from} → ${c.to}` },
  { key: 'goLivePulledIn',  label: 'Go-live earlier',   color: '#22C55E', icon: CalendarClock,  describe: c => `${c.from} → ${c.to} (${c.days} d)` },
  { key: 'phaseChanged',    label: 'Phase changed',     color: '#A78BFA', icon: Layers,         describe: c => `${c.from} → ${c.to}` },
  { key: 'added',           label: 'New projects',      color: '#00bcff', icon: PlusCircle,     describe: c => [c.p.projectState, c.p.currentPhase].filter(Boolean).join(' · ') },
  { key: 'removed',         label: 'Left the backlog',  color: '#6B7280', icon: MinusCircle,    describe: c => `Last seen ${[c.p.projectState, c.p.health].filter(Boolean).join(' · ')}` },
];

const ROW = '14px 76px minmax(0,1.4fr) minmax(0,1fr) minmax(0,0.8fr) 14px';

// Snapshots already downloaded, kept while the page is open (they never change).
const snapshotCache = new Map();

const ProjectChangesView = ({ data, history, onOpenProject }) => {
  const [baselineId, setBaselineId] = useState(null);
  const [selected,   setSelected]   = useState(null);
  const [snapshot,   setSnapshot]   = useState(null);
  const [loadError,  setLoadError]  = useState(null);
  const [attempt,    setAttempt]    = useState(0);

  const baseline = history.find(h => h.id === baselineId) || history[0];

  useEffect(() => {
    if (!baseline) return undefined;
    let live = true;
    const cached = snapshotCache.get(baseline.id);
    const load = cached ? Promise.resolve(cached) : api.getSnapshot(baseline.id);
    load
      .then(s => { snapshotCache.set(s.id, s); if (live) { setSnapshot(s); setLoadError(null); } })
      .catch(err => { if (live) setLoadError(err.message); });
    return () => { live = false; };
  }, [baseline, attempt]);

  const currentDate = useMemo(() => {
    const ts = data.reduce((max, p) => Math.max(max, Number(p.uploadedAt) || 0), 0);
    return ts ? new Date(ts).toISOString() : null;
  }, [data]);

  // Only compare once the snapshot for the selected date has arrived.
  const ready = snapshot && baseline && snapshot.id === baseline.id;
  const changes = useMemo(() => {
    if (!ready) return null;
    const c = compareProjects(data, snapshot.projects, snapshot.takenAt.slice(0, 10));
    return {
      ...c,
      goLivePostponed: c.goLiveMoved.filter(x => x.days > 0),
      goLivePulledIn: c.goLiveMoved.filter(x => x.days < 0).reverse(),
    };
  }, [data, snapshot, ready]);

  if (!baseline) return (
    <div className="animate-in" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: 400, gap: 12, textAlign: 'center' }}>
      <History size={40} style={{ color: 'var(--text-3)' }} />
      <p style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-2)', margin: 0 }}>No earlier upload to compare with yet</p>
      <p style={{ fontSize: 12, color: 'var(--text-3)', margin: 0, maxWidth: 420 }}>
        From now on, every project upload keeps the previous backlog. After the next upload this page shows what changed.
      </p>
    </div>
  );

  const active = !changes ? 'healthWorse' : selected || CATEGORIES.find(cat => changes[cat.key].length)?.key || 'healthWorse';
  const cat = CATEGORIES.find(c => c.key === active);
  const list = changes ? changes[cat.key] : [];

  const baselinePicker = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <label htmlFor="baseline" style={{ fontSize: 9, fontWeight: 700, color: 'var(--text-3)', letterSpacing: '0.1em', textTransform: 'uppercase', paddingLeft: 2 }}>Compare with upload of</label>
      <select id="baseline" value={baseline.id} onChange={e => { setBaselineId(e.target.value); setSelected(null); setLoadError(null); }} style={{
        fontFamily: 'Outfit, sans-serif', fontSize: 12, fontWeight: 600, color: 'var(--text-1)', background: '#fff',
        border: '1px solid var(--border)', borderRadius: 8, padding: '7px 10px', cursor: 'pointer', minWidth: 200,
      }}>
        {history.map(h => <option key={h.id} value={h.id}>{fmtDate(h.takenAt)} · {h.count} projects</option>)}
      </select>
    </div>
  );

  if (!changes) return (
    <div className="animate-in" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, padding: '60px 0' }}>
      {baselinePicker}
      {loadError
        ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
            <p style={{ fontSize: 12, fontWeight: 700, color: '#991B1B', margin: 0 }}>Could not load that upload: {loadError}</p>
            <button onClick={() => { setLoadError(null); setAttempt(a => a + 1); }} style={{
              fontFamily: 'Outfit, sans-serif', fontSize: 12, fontWeight: 700, color: 'var(--text-1)', background: 'var(--bg-card)',
              border: '1px solid var(--border)', borderRadius: 8, padding: '7px 14px', cursor: 'pointer',
            }}>Try again</button>
          </div>
        )
        : <p style={{ fontSize: 12, color: 'var(--text-3)', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}><Loader2 size={14} className="animate-spin" />Loading upload…</p>}
    </div>
  );

  return (
    <div className="animate-in">
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', marginBottom: 22 }}>
        <div>
          <h3 style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-1)', margin: 0, letterSpacing: '-0.02em' }}>What changed</h3>
          <p style={{ fontSize: 12, color: 'var(--text-3)', margin: '4px 0 0' }}>
            Current upload{currentDate ? ` (${fmtDate(currentDate)})` : ''} compared with an earlier one. Click a project to see its detail.
          </p>
        </div>
        {baselinePicker}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 10, marginBottom: 22 }}>
        {CATEGORIES.map(c => {
          const n = changes[c.key].length;
          const on = c.key === active;
          const Icon = c.icon;
          return (
            <button key={c.key} onClick={() => setSelected(c.key)} disabled={!n} style={{
              textAlign: 'left', fontFamily: 'Outfit, sans-serif', cursor: n ? 'pointer' : 'default',
              background: on ? `${c.color}12` : 'var(--bg-card)', borderRadius: 12, padding: '12px 14px',
              border: on ? `1.5px solid ${c.color}70` : '1px solid var(--border)', opacity: n ? 1 : 0.5, transition: 'all 0.15s',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                <span style={{ fontSize: 9, fontWeight: 700, color: on ? c.color : 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>{c.label}</span>
                <Icon size={13} style={{ color: c.color }} />
              </div>
              <div className="font-data" style={{ fontSize: 22, fontWeight: 700, color: on ? c.color : 'var(--text-1)', lineHeight: 1 }}>{n}</div>
              {c.key === 'hoursBurned' && n > 0 && (
                <div className="font-data" style={{ fontSize: 10, color: 'var(--text-3)', marginTop: 4 }}>{hrs(changes.totalHoursBurned)} h total</div>
              )}
            </button>
          );
        })}
      </div>

      <div style={{ background: 'var(--bg-card)', borderRadius: 16, border: '1px solid var(--border)', overflow: 'hidden' }}>
        <div style={{ padding: '14px 20px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-1)' }}>{cat.label}</span>
          <span className="font-data" style={{ fontSize: 10, color: 'var(--text-3)' }}>{list.length} projects</span>
        </div>
        <div style={{ maxHeight: 560, overflow: 'auto' }}>
          {list.length === 0 ? (
            <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-3)', fontSize: 13, fontWeight: 600 }}>No changes in this category</div>
          ) : list.map(c => {
            const p = c.p;
            return (
              <div key={p.id} role="button" tabIndex={0}
                onClick={() => onOpenProject(p)}
                onKeyDown={e => { if (e.key === 'Enter') onOpenProject(p); }}
                style={{ display: 'grid', gridTemplateColumns: ROW, gap: 12, alignItems: 'center', padding: '10px 20px', borderBottom: '1px solid var(--border)', cursor: 'pointer', minWidth: 760 }}
                onMouseEnter={e => (e.currentTarget.style.background = '#F8F7F4')}
                onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}>
                <div style={{ width: 8, height: 8, borderRadius: '50%', background: HEALTH_COLOR[p.health] || '#9CA3AF' }} />
                <span className="font-data" style={{ fontSize: 10, color: 'var(--text-3)', fontWeight: 600 }}>{p.projectId || p.id}</span>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.accountName || '—'}</div>
                  <div style={{ fontSize: 10, color: 'var(--text-3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.projectName}</div>
                </div>
                <span className="font-data" style={{ fontSize: 11, fontWeight: 700, color: cat.color }}>{cat.describe(c)}</span>
                <span style={{ fontSize: 11, color: 'var(--text-2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.projectOwner || '—'}</span>
                <ChevronRight size={13} style={{ color: 'var(--text-3)' }} />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default ProjectChangesView;
