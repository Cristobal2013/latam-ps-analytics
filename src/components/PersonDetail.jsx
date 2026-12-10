import { useEffect, useMemo, useState } from 'react';
import { X, AlertTriangle } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { api } from '../lib/api';
import { Delta } from './common';
import { attainmentColor, previousMonth } from '../lib/utilization';
import { personMonths, projectsForPerson, samePerson } from '../lib/people';
import { quarterOf, quarterWeeks, weekLabel, buildWeeklyRows, isIncomplete, missingHours, expectedHours } from '../lib/weekly';
import { HEALTH_COLOR, PHASE_COLOR } from '../lib/projects';
import { fmtHours as hrs } from '../lib/format';

const sectionTitle = { fontSize: 9, fontWeight: 700, color: 'var(--text-3)', letterSpacing: '0.1em', textTransform: 'uppercase', margin: '0 0 10px' };
const Section = ({ title, note, children }) => (
  <section style={{ padding: '18px 24px', borderTop: '1px solid var(--border)' }}>
    <h4 style={sectionTitle}>{title}{note && <span style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 500, marginLeft: 6 }}>{note}</span>}</h4>
    {children}
  </section>
);
const pctText = (v) => (v == null ? '—' : `${v.toFixed(1)}%`);

// El detalle semanal es lo que más pesa, así que se pide una sola vez por carga de datos
// (la lista sin semanas que usa el resto de la app sirve de llave).
const weeksCache = new WeakMap();
const entriesWithWeeks = (key) => {
  if (!weeksCache.has(key)) weeksCache.set(key, api.getDocs('ps_entries_v2').catch(err => { weeksCache.delete(key); throw err; }));
  return weeksCache.get(key);
};

const PersonDetail = ({ person, entries, projects, onOpenProject, onClose }) => {
  const months = useMemo(() => personMonths(entries, person), [entries, person]);
  const latest = months[months.length - 1];
  const prev = months.length > 1 && months[months.length - 2].month === previousMonth(latest.month) ? months[months.length - 2] : null;
  const e = latest?.entry;

  const myProjects = useMemo(() => {
    if (!e) return [];
    const colleagues = [...new Set(entries.filter(x => x.month === e.month).map(x => x.employee))];
    return projectsForPerson(projects, e.employee, colleagues);
  }, [projects, entries, e]);

  // Semanas del trimestre del último mes cargado (null mientras carga).
  const [weekRow, setWeekRow] = useState(null);
  const quarter = e ? quarterOf(e.month) : null;
  useEffect(() => {
    if (!e) return undefined;
    let live = true;
    entriesWithWeeks(entries)
      .then(all => {
        if (!live) return;
        const mine = all.filter(x => quarter.months.includes(x.month) && samePerson(x, person));
        const weeks = quarterWeeks(quarter.months);
        setWeekRow({ weeks, row: buildWeeklyRows(mine, weeks)[0] || null });
      })
      .catch(() => live && setWeekRow({ weeks: [], row: null, error: true }));
    return () => { live = false; };
  // quarter sale de e.month; person y entries identifican la consulta.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entries, person, e?.month]);

  useEffect(() => {
    const onKey = (ev) => { if (ev.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const chart = months.slice(-12).map(m => ({
    month: m.month.slice(2), Utilization: m.util == null ? null : Number(m.util.toFixed(1)),
    Attainment: m.attainment == null ? null : Number(m.attainment.toFixed(1)), Target: m.targetUtil,
  }));
  const cellsWithData = weekRow?.row ? weekRow.weeks.filter(w => weekRow.row.cells[w]) : [];
  const incomplete = cellsWithData.filter(w => isIncomplete(weekRow.row.cells[w]));

  return (
    <>
      <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(10,14,51,0.25)', zIndex: 60 }} />
      <aside role="dialog" aria-label={`Person ${person.employee}`} className="animate-in" style={{
        position: 'fixed', top: 0, right: 0, bottom: 0, width: 'min(540px, 100vw)', zIndex: 61,
        background: 'var(--bg-card)', boxShadow: '-12px 0 40px rgba(10,14,51,0.18)', overflowY: 'auto', fontFamily: 'Outfit, sans-serif',
      }}>
        <header style={{ padding: '22px 24px 18px', position: 'sticky', top: 0, background: 'var(--bg-card)', zIndex: 1, borderBottom: '1px solid var(--border)' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
            <div style={{ width: 38, height: 38, borderRadius: 9, background: '#0A0A0A', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, flexShrink: 0 }}>
              {person.employee.charAt(0)}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <h3 style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-1)', margin: 0, letterSpacing: '-0.02em' }}>{person.employee}</h3>
              {e && (
                <p style={{ fontSize: 12, color: 'var(--text-2)', margin: '3px 0 0' }}>
                  {e.manager} · {e.region}{e.department ? ` · ${e.department}` : ''}
                </p>
              )}
              {e && (
                <p style={{ fontSize: 11, color: 'var(--text-3)', margin: '3px 0 0' }}>
                  {[e.workerCategory, latest.targetUtil ? `utilization target ${latest.targetUtil.toFixed(0)}%` : null, e.isNonBillableTeam ? 'Non-billable team' : null].filter(Boolean).join(' · ')}
                </p>
              )}
            </div>
            <button onClick={onClose} aria-label="Close" style={{ border: 'none', background: '#F3F4F6', borderRadius: 8, width: 30, height: 30, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: 'var(--text-2)', flexShrink: 0 }}>
              <X size={15} />
            </button>
          </div>
        </header>

        {!latest ? (
          <p style={{ padding: 24, fontSize: 12, color: 'var(--text-3)' }}>No utilization data for this person.</p>
        ) : (
          <>
            <Section title={`Latest month · ${latest.month}`} note={prev ? `▲▼ vs ${prev.month}` : null}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
                {[
                  ['Utilization', pctText(latest.util), prev && <Delta now={latest.util} prev={prev.util} month={prev.month} />, null],
                  ['Attainment', pctText(latest.attainment), prev && <Delta now={latest.attainment} prev={prev.attainment} month={prev.month} />, attainmentColor(latest.attainment)],
                  ['Billable', `${hrs(latest.billable)} h`, prev && <Delta now={latest.billable} prev={prev.billable} unit="h" month={prev.month} />, null],
                  ['Logged', `${hrs(latest.total)} h`, prev && <Delta now={latest.total} prev={prev.total} unit="h" month={prev.month} />, null],
                ].map(([label, value, delta, color]) => (
                  <div key={label} style={{ background: '#F8F7F4', borderRadius: 8, padding: '8px 6px', textAlign: 'center' }}>
                    <div style={{ fontSize: 9, fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 3 }}>{label}</div>
                    <div className="font-data" style={{ fontSize: 14, fontWeight: 700, color: color || 'var(--text-1)' }}>{value}</div>
                    {delta}
                  </div>
                ))}
              </div>
            </Section>

            <Section title="Trend" note={months.length < 2 ? '(only one month loaded)' : `(last ${chart.length} months)`}>
              <div style={{ height: 190 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chart} margin={{ top: 4, right: 8, left: -24, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="2 4" vertical={false} stroke="#F0EEE9" />
                    <XAxis dataKey="month" tick={{ fontSize: 10, fill: '#9CA3AF' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 10, fill: '#9CA3AF' }} axisLine={false} tickLine={false} tickFormatter={v => `${v}%`} />
                    <Tooltip formatter={v => (v == null ? '—' : `${v}%`)} contentStyle={{ fontSize: 11, borderRadius: 8 }} />
                    <Legend wrapperStyle={{ fontSize: 10 }} />
                    <Line type="monotone" dataKey="Utilization" stroke="#00bcff" strokeWidth={2} dot={{ r: 3 }} connectNulls />
                    <Line type="monotone" dataKey="Attainment" stroke="#0A0E33" strokeWidth={2} dot={{ r: 3 }} connectNulls />
                    <Line type="stepAfter" dataKey="Target" name="Util. target" stroke="#9CA3AF" strokeDasharray="4 4" dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Section>

            <Section title={`Weeks · ${quarter.label}`} note="(billable h · logged of a full week; red = incomplete)">
              {weekRow === null && <p style={{ fontSize: 11, color: 'var(--text-3)', margin: 0 }}>Loading…</p>}
              {weekRow?.error && <p style={{ fontSize: 11, color: '#991B1B', margin: 0 }}>Could not load the weekly detail.</p>}
              {weekRow && !weekRow.error && !cellsWithData.length && (
                <p style={{ fontSize: 11, color: 'var(--text-3)', margin: 0 }}>No weekly detail for this quarter (upload the month again to get it).</p>
              )}
              {incomplete.length > 0 && (
                <p style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 11, fontWeight: 600, color: '#991B1B', margin: '0 0 8px' }}>
                  <AlertTriangle size={12} /> {incomplete.length} incomplete {incomplete.length === 1 ? 'week' : 'weeks'}: {hrs(incomplete.reduce((s, w) => s + missingHours(weekRow.row.cells[w]), 0))} h not logged
                </p>
              )}
              {cellsWithData.length > 0 && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(70px, 1fr))', gap: 6 }}>
                  {cellsWithData.map(w => {
                    const c = weekRow.row.cells[w];
                    const bad = isIncomplete(c);
                    const att = c.target > 0 ? (c.b / c.target) * 100 : null;
                    return (
                      <div key={w} title={`Week of ${w}: billable ${hrs(c.b)} h of ${hrs(c.target)} h target · logged ${hrs(c.t)} of ${hrs(expectedHours(c))} h`}
                        style={{ borderRadius: 8, padding: '6px 4px', textAlign: 'center', background: '#F8F7F4', border: `1.5px solid ${bad ? '#DC2626' : 'transparent'}` }}>
                        <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-2)' }}>{weekLabel(w)}</div>
                        <div className="font-data" style={{ fontSize: 12, fontWeight: 700, color: e.isNonBillableTeam ? 'var(--text-1)' : attainmentColor(att) }}>{hrs(c.b)} h</div>
                        <div className="font-data" style={{ fontSize: 9, color: bad ? '#DC2626' : 'var(--text-3)', fontWeight: bad ? 700 : 500 }}>{hrs(c.t)}/{hrs(expectedHours(c))} logged</div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Section>

            <Section title={`Projects in the backlog (${myProjects.length})`} note="matched by name">
              {!myProjects.length && <p style={{ fontSize: 11, color: 'var(--text-3)', margin: 0 }}>No project in the current backlog lists this person.</p>}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {myProjects.map(({ project: p, roles }) => (
                  <button key={p.id} onClick={() => onOpenProject?.(p)} style={{
                    display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left', width: '100%', cursor: 'pointer',
                    border: '1px solid var(--border)', background: '#fff', borderRadius: 9, padding: '8px 10px', fontFamily: 'Outfit, sans-serif',
                  }}>
                    <span style={{ width: 8, height: 8, borderRadius: '50%', flexShrink: 0, background: HEALTH_COLOR[p.health] || '#9CA3AF' }} />
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--text-1)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.accountName || '—'}</span>
                      <span style={{ display: 'block', fontSize: 10, color: 'var(--text-3)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{roles.join(' · ')} · {p.projectName}</span>
                    </span>
                    <span style={{ textAlign: 'right', flexShrink: 0 }}>
                      <span style={{ display: 'block', fontSize: 10, fontWeight: 700, color: PHASE_COLOR[p.currentPhase] || 'var(--text-2)' }}>{p.projectState === 'Active' ? (p.currentPhase || 'Active') : p.projectState}</span>
                      <span className="font-data" style={{ display: 'block', fontSize: 10, color: 'var(--text-3)' }}>{hrs(p.contractedHoursRem)} h left</span>
                    </span>
                  </button>
                ))}
              </div>
            </Section>
          </>
        )}
      </aside>
    </>
  );
};

export default PersonDetail;
