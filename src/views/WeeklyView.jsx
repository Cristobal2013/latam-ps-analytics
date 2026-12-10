import { Fragment, useEffect, useMemo, useState } from 'react';
import { ChevronRight, Info, Loader2, AlertTriangle } from 'lucide-react';
import { api } from '../lib/api';
import { FilterControl, MultiSelect, ExportButton } from '../components/common';
import { COLOR_OK, COLOR_WARN, COLOR_BAD, COLOR_NONE, ATTAINMENT_OK, ATTAINMENT_WARN, attainmentColor } from '../lib/utilization';
import {
  quarterWeeks, weekLabel, buildWeeklyRows, weekColor, monthsWithoutDetail, quartersWithDetail, timeOffHours,
  HOURS_PER_DAY, COMPLETE_SHARE, isIncomplete, missingHours, incompleteWeeks,
} from '../lib/weekly';

const MONTH_NAME = (m) => new Date(`${m}-01T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const fmt = (n) => (n == null ? '—' : Number.isInteger(Math.round(n * 10) / 10) ? String(Math.round(n)) : n.toFixed(1));
const pct = (b, target) => (target > 0 ? (b / target) * 100 : null);
const fmtPct = (p) => (p == null ? '—' : `${Math.round(p)}%`);
// Total Q va siempre en horas: en % repetiría Attain. (facturables) y las horas son el dato que falta.
// Desde 100 h se redondea a horas enteras para que el total del equipo quepa en la columna.
const fmtTotal = (h, asPct) => `${h >= 100 ? Math.round(h).toLocaleString('en-US') : fmt(h)}${asPct ? ' h' : ''}`;
const INCOMPLETE = '#DC2626';
// Base del porcentaje: los facturables contra la meta semanal; todo lo registrado contra la
// jornada completa de la semana (días hábiles × 8 h).
const base = (cell, metric) => (!cell ? 0 : metric === 'b' ? cell.target : cell.days * HOURS_PER_DAY);
const sumBase = (cells, metric) => cells.reduce((s, c) => s + base(c, metric), 0);

const th = { fontSize: 9, fontWeight: 700, color: 'var(--text-3)', textTransform: 'uppercase', letterSpacing: '0.06em', padding: '10px 6px', textAlign: 'center', whiteSpace: 'nowrap', background: '#F8F7F4' };
const td = { fontSize: 12, padding: '0 4px', textAlign: 'center', borderTop: '1px solid var(--border)', height: 38 };
const sticky = { position: 'sticky', left: 0, zIndex: 2 };
// Un trimestre tiene 14 semanas y no siempre cabe: el nombre queda fijo a la izquierda y
// Total Q / Util. / Attainment fijos a la derecha, para que nunca queden cortados al desplazarse.
const NAME_W = 200, WEEK_W = 50, TOTAL_W = 64, UTIL_W = 58, ATT_W = 70;
const stickyTotal = { position: 'sticky', right: ATT_W + UTIL_W, zIndex: 2, width: TOTAL_W, minWidth: TOTAL_W, boxShadow: 'inset 1px 0 0 var(--border)' };
const stickyUtil = { position: 'sticky', right: ATT_W, zIndex: 2, width: UTIL_W, minWidth: UTIL_W };
const stickyAtt = { position: 'sticky', right: 0, zIndex: 2, width: ATT_W, minWidth: ATT_W };

const Toggle = ({ label, value, options, onChange }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
    <span style={{ fontSize: 9, fontWeight: 700, color: 'var(--text-3)', letterSpacing: '0.1em', textTransform: 'uppercase', paddingLeft: 2 }}>{label}</span>
    <div style={{ display: 'flex', background: '#fff', border: '1px solid var(--border)', borderRadius: 8, padding: 2 }}>
      {options.map(o => (
        <button key={o.key} onClick={() => onChange(o.key)} style={{
          fontFamily: 'Outfit, sans-serif', fontSize: 12, fontWeight: 700, border: 'none', borderRadius: 6, padding: '5px 12px', cursor: 'pointer',
          background: value === o.key ? 'var(--accent-dim)' : 'transparent', color: value === o.key ? 'var(--accent)' : 'var(--text-2)',
        }}>{o.label}</button>
      ))}
    </div>
  </div>
);

// Desglose de una persona: una fila por categoría, con sus horas por semana.
const detailCell = { ...td, height: 28, fontSize: 11, background: '#FBFAF7' };
// En modo % cada categoría se muestra como parte de la jornada de la semana (días × 8 h).
const personDetailRows = (row, weeks, asPct) => {
  const show = (h, cells) => (asPct ? fmtPct(pct(h, sumBase(cells, 't'))) : fmt(h));
  const cats = {};
  for (const wk of weeks) for (const [c, h] of Object.entries(row.cells[wk]?.cat || {})) cats[c] = (cats[c] || 0) + h;
  const order = Object.keys(cats).sort((a, b) => (a === 'Billable' ? -1 : b === 'Billable' ? 1 : cats[b] - cats[a]));
  if (!order.length) {
    return [<tr key="none"><td colSpan={weeks.length + 4} style={{ ...detailCell, textAlign: 'left', paddingLeft: 34, color: 'var(--text-3)' }}>No hours logged in this quarter.</td></tr>];
  }
  return order.map(c => (
    <tr key={c}>
      <td style={{ ...detailCell, ...sticky, textAlign: 'left', paddingLeft: 34, fontWeight: 600, color: c === 'Billable' ? 'var(--text-1)' : 'var(--text-2)' }}>{c}</td>
      {weeks.map(wk => {
        const h = row.cells[wk]?.cat?.[c];
        return <td key={wk} className="font-data" style={{ ...detailCell, color: h ? 'var(--text-2)' : '#D1D5DB' }}>{h ? show(h, [row.cells[wk]]) : '·'}</td>;
      })}
      <td className="font-data" style={{ ...detailCell, ...stickyTotal, fontWeight: 700 }}>{fmtTotal(cats[c], asPct)}</td>
      <td style={{ ...detailCell, ...stickyUtil }} />
      <td style={{ ...detailCell, ...stickyAtt }} />
    </tr>
  ));
};

// El resto de la app carga la utilización sin el detalle semanal (es lo que más pesa);
// esta vista lo pide completo al abrirse y otra vez cuando cambia `refreshKey` (una carga nueva).
const useEntriesWithWeeks = (refreshKey) => {
  const [state, setState] = useState({ key: null, data: [], error: null });
  useEffect(() => {
    let alive = true;
    api.getDocs('ps_entries_v2')
      .then(data => alive && setState({ key: refreshKey, data, error: null }))
      .catch(err => alive && setState(s => ({ ...s, key: refreshKey, error: err.message })));
    return () => { alive = false; };
  }, [refreshKey]);
  return { data: state.data, loading: state.key !== refreshKey && !state.data.length, error: state.error };
};

const WeeklyView = ({ refreshKey, onOpenPerson }) => {
  const { data, loading, error } = useEntriesWithWeeks(refreshKey);
  const [onlyIncomplete, setOnlyIncomplete] = useState(false);
  const quarters = useMemo(() => quartersWithDetail(data), [data]);
  const [quarterKey, setQuarterKey] = useState(null);
  const [region, setRegion] = useState('All');
  const [managers, setManagers] = useState([]);
  const [people, setPeople] = useState([]);
  const [metric, setMetric] = useState('b');
  const [unit, setUnit] = useState('pct');
  const asPct = unit === 'pct';
  const [open, setOpen] = useState(null);

  const quarter = quarters.find(q => q.key === quarterKey) || quarters[0];
  const months = useMemo(() => (quarter ? quarter.months : []), [quarter]);
  const weeks = useMemo(() => (quarter ? quarterWeeks(months) : []), [quarter, months]);
  const inQuarter = useMemo(() => data.filter(e => months.includes(e.month)), [data, months]);
  const allRows = useMemo(() => buildWeeklyRows(inQuarter, weeks), [inQuarter, weeks]);

  const regions = useMemo(() => ['All', ...new Set(allRows.map(r => r.region || 'N/A'))].sort(), [allRows]);
  const byRegion = allRows.filter(r => region === 'All' || r.region === region);
  const managerOptions = [...new Set(byRegion.map(r => r.manager))].sort();
  const byManager = byRegion.filter(r => !managers.length || managers.includes(r.manager));
  const peopleOptions = [...new Set(byManager.map(r => r.employee))].sort();
  const selected = byManager
    .filter(r => !people.length || people.includes(r.employee))
    .map(r => ({ ...r, incomplete: incompleteWeeks(r, weeks) }))
    .sort((a, b) => a.manager.localeCompare(b.manager) || a.employee.localeCompare(b.employee));
  const withIncomplete = selected.filter(r => r.incomplete.list.length);
  const rows = onlyIncomplete
    ? [...withIncomplete].sort((a, b) => b.incomplete.missing - a.incomplete.missing)
    : selected;

  if (loading) return <Loader2 className="animate-spin" size={20} style={{ color: 'var(--accent)', margin: '60px auto', display: 'block' }} />;
  if (error && !data.length) {
    return <p style={{ color: '#991B1B', background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 10, padding: '12px 14px', fontSize: 12, fontWeight: 700 }}>Could not load the weekly detail: {error}</p>;
  }

  if (!quarter) {
    return (
      <div className="animate-in" style={{ maxWidth: 560, margin: '60px auto', textAlign: 'center', color: 'var(--text-2)' }}>
        <h3 style={{ fontSize: 16, fontWeight: 800, margin: '0 0 8px' }}>No weekly detail loaded yet</h3>
        <p style={{ fontSize: 13, margin: 0, color: 'var(--text-3)' }}>
          Weekly hours come from the "Master_Data" sheet of the monthly utilization report. Upload the month again in Upload Report and its weeks will show up here.
        </p>
      </div>
    );
  }

  const loadedMonths = new Set(inQuarter.map(e => e.month));
  const noDetail = monthsWithoutDetail(inQuarter, months);
  const notLoaded = months.filter(m => !loadedMonths.has(m));
  // Días hábiles cargados por semana (cualquier persona), para marcar semanas parciales.
  const daysPerWeek = Object.fromEntries(weeks.map(w => [w, Math.max(0, ...allRows.map(r => r.cells[w]?.days || 0))]));

  // Valor que se muestra: horas, o porcentaje de horas sobre su base (meta o jornada).
  const show = (cells) => {
    const h = cells.reduce((s, c) => s + (c?.[metric] || 0), 0);
    return asPct ? fmtPct(pct(h, sumBase(cells.filter(Boolean), metric))) : fmt(h);
  };
  // En % de facturables el equipo no facturable (sin meta) queda fuera del total, como en Attain.
  const footRows = asPct && metric === 'b' ? rows.filter(r => !r.isNonBillableTeam) : rows;
  const total = (w) => show(footRows.map(r => r.cells[w]).filter(Boolean));
  const billTeam = rows.filter(r => !r.isNonBillableTeam);
  const teamCell = (w) => ({ b: billTeam.reduce((s, r) => s + (r.cells[w]?.b || 0), 0), target: billTeam.reduce((s, r) => s + (r.cells[w]?.target || 0), 0) });
  const tint = (color) => (metric === 'b' && color !== COLOR_NONE ? `${color}26` : 'transparent');

  const exportColumns = [
    ['Employee', r => r.employee], ['Manager', r => r.manager], ['Region', r => r.region],
    ...weeks.map(w => [`Week ${weekLabel(w)}${asPct ? ' %' : ''}`, r => {
      const c = r.cells[w];
      if (!c) return '';
      if (!asPct) return Math.round(c[metric] * 100) / 100;
      const p = pct(c[metric], base(c, metric));
      return p == null ? '' : Math.round(p * 10) / 10;
    }]),
    [metric === 'b' ? 'Billable Q' : 'Total Q', r => Math.round(r[metric] * 100) / 100],
    ['Target billable Q', r => Math.round(r.target * 100) / 100],
    ['Available hours Q', r => Math.round(r.avail * 100) / 100],
    ['Utilization Q %', r => { const p = pct(r.b, r.avail); return p == null ? '' : Math.round(p * 10) / 10; }],
    ['Attainment Q %', r => { const p = pct(r.b, r.target); return p == null ? '' : Math.round(p * 10) / 10; }],
    ['Incomplete weeks', r => r.incomplete.list.length],
    ['Missing hours', r => Math.round(r.incomplete.missing * 10) / 10],
  ];

  return (
    <div className="animate-in" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap' }}>
        <FilterControl label="Quarter" value={quarter.key} options={quarters.map(q => q.key)} onChange={v => { setQuarterKey(v); setOpen(null); }} />
        <FilterControl label="Region" value={region} options={regions} onChange={v => { setRegion(v); setManagers([]); setPeople([]); }} />
        <MultiSelect label="Manager" selected={managers} options={managerOptions} onChange={v => { setManagers(v); setPeople([]); }} />
        <MultiSelect label="Employee" selected={people} options={peopleOptions} onChange={setPeople} allLabel="All people" />
        <Toggle label="Hours" value={metric} onChange={setMetric} options={[{ key: 'b', label: 'Billable' }, { key: 't', label: 'All logged' }]} />
        <Toggle label="Show" value={unit} onChange={setUnit} options={[{ key: 'pct', label: '%' }, { key: 'h', label: 'Hours' }]} />
        <div style={{ marginLeft: 'auto' }}>
          <ExportButton name={`weekly-${quarter.key}`} rows={rows} columns={exportColumns} />
        </div>
      </div>

      <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap', fontSize: 11, color: 'var(--text-3)' }}>
        <span style={{ fontWeight: 800, color: 'var(--text-1)' }}>{quarter.label}</span>
        <span>{rows.length} people</span>
        {metric === 'b' && (
          <span style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            Billable vs weekly target:
            {[[COLOR_OK, `≥ ${ATTAINMENT_OK}%`], [COLOR_WARN, `${ATTAINMENT_WARN}–${ATTAINMENT_OK}%`], [COLOR_BAD, `< ${ATTAINMENT_WARN}%`]].map(([c, l]) => (
              <span key={l} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <span style={{ width: 10, height: 10, borderRadius: 3, background: `${c}40`, border: `1px solid ${c}` }} />{l}
              </span>
            ))}
          </span>
        )}
      </div>

      {withIncomplete.length > 0 && (
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 10, padding: '10px 12px', fontSize: 11, color: '#991B1B', fontWeight: 600 }}>
          <AlertTriangle size={14} style={{ flexShrink: 0 }} />
          <span style={{ flex: 1, minWidth: 220 }}>
            {withIncomplete.length} {withIncomplete.length === 1 ? 'person has' : 'people have'} weeks with less than {Math.round(COMPLETE_SHARE * 100)}% of the work week logged
            ({fmtTotal(withIncomplete.reduce((s, r) => s + r.incomplete.missing, 0), true)} missing in total). Those weeks have a red border.
            Time off and holidays count as logged when they are entered as Time Off.
          </span>
          <button onClick={() => setOnlyIncomplete(v => !v)} style={{
            fontFamily: 'Outfit, sans-serif', fontSize: 11, fontWeight: 700, borderRadius: 8, padding: '6px 12px', cursor: 'pointer',
            border: `1px solid ${INCOMPLETE}`, background: onlyIncomplete ? INCOMPLETE : '#fff', color: onlyIncomplete ? '#fff' : INCOMPLETE,
          }}>{onlyIncomplete ? 'Show everyone' : 'Show only them'}</button>
        </div>
      )}

      {(noDetail.length > 0 || notLoaded.length > 0) && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', background: '#EFF6FF', border: '1px solid #BFDBFE', borderRadius: 10, padding: '10px 12px', fontSize: 11, color: '#1E40AF', fontWeight: 600 }}>
          <Info size={14} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>
            {noDetail.length > 0 && <>{noDetail.map(MONTH_NAME).join(', ')} was uploaded before weekly detail existed: upload that month&apos;s report again to see its weeks. </>}
            {notLoaded.length > 0 && <>{notLoaded.map(MONTH_NAME).join(', ')} not uploaded yet.</>}
          </span>
        </div>
      )}

      <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', borderRadius: 14, overflow: 'auto', maxHeight: '70vh' }}>
        <table style={{ borderCollapse: 'separate', borderSpacing: 0, width: '100%', minWidth: NAME_W + weeks.length * WEEK_W + TOTAL_W + UTIL_W + ATT_W }}>
          <thead style={{ position: 'sticky', top: 0, zIndex: 3 }}>
            <tr>
              <th style={{ ...th, ...sticky, zIndex: 4, textAlign: 'left', paddingLeft: 14, minWidth: NAME_W, width: NAME_W }}>Employee · Manager</th>
              {weeks.map(w => (
                <th key={w} style={{ ...th, minWidth: WEEK_W, padding: '10px 2px' }} title={`Week starting ${w}`}>
                  <div style={{ color: 'var(--text-2)', fontSize: 11 }}>{weekLabel(w)}</div>
                  <div style={{ fontSize: 8, fontWeight: 600, color: daysPerWeek[w] && daysPerWeek[w] < 5 ? '#B45309' : 'var(--text-3)' }}>
                    {!daysPerWeek[w] ? '—' : daysPerWeek[w] < 5 ? `${daysPerWeek[w]}d loaded` : 'week'}
                  </div>
                </th>
              ))}
              <th style={{ ...th, ...stickyTotal, zIndex: 4 }} title="Hours in the quarter">Total Q</th>
              <th style={{ ...th, ...stickyUtil, zIndex: 4 }} title="Utilization: billable hours ÷ available hours (working days × 8 h × 85%)">Util.</th>
              <th style={{ ...th, ...stickyAtt, zIndex: 4 }} title="Attainment: billable hours ÷ the person's billable target (available hours × utilization target)">Attain.</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r => {
              const isOpen = open === r.key;
              const att = pct(r.b, r.target);
              return (
                <Fragment key={r.key}>
                  <tr onClick={() => setOpen(isOpen ? null : r.key)} style={{ cursor: 'pointer' }}>
                    <td style={{ ...td, ...sticky, background: 'var(--bg-card)', textAlign: 'left', paddingLeft: 10 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <ChevronRight size={12} style={{ color: 'var(--text-3)', transform: isOpen ? 'rotate(90deg)' : 'none', transition: 'transform 0.15s', flexShrink: 0 }} />
                        <div style={{ minWidth: 0 }}>
                          {/* El nombre abre la ficha de la persona; el resto de la fila despliega sus categorías. */}
                          <button className="person-link" title={`Open ${r.employee}'s profile`}
                            onClick={e => { e.stopPropagation(); onOpenPerson?.({ employee: r.employee, email: r.key.includes('@') ? r.key : '' }); }}
                            style={{ display: 'block', border: 'none', background: 'none', padding: 0, cursor: 'pointer', fontFamily: 'Outfit, sans-serif', fontSize: 12, textAlign: 'left', fontWeight: 700, color: 'var(--text-1)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: NAME_W - 30 }}>
                            {r.employee}
                          </button>
                          <div style={{ fontSize: 10, color: 'var(--text-3)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: NAME_W - 30 }}>
                            {r.manager}{r.isNonBillableTeam ? ' · Non-bill team' : ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    {weeks.map(w => {
                      const cell = r.cells[w];
                      const color = weekColor(cell, r.isNonBillableTeam);
                      const off = timeOffHours(cell);
                      const bad = isIncomplete(cell);
                      const title = cell
                        ? `Billable ${fmt(cell.b)} h · logged ${fmt(cell.t)} h · weekly target ${fmt(cell.target)} h (${cell.days} working days)${off ? ` · time off/leave ${fmt(off)} h` : ''}${bad ? ` · INCOMPLETE: ${fmt(missingHours(cell))} h not logged` : ''}`
                        : 'Month not loaded';
                      return (
                        <td key={w} className="font-data" title={title} style={{
                          ...td, background: cell ? tint(color) : 'transparent', color: cell ? 'var(--text-1)' : '#D1D5DB', fontWeight: 600,
                          boxShadow: bad ? `inset 0 0 0 2px ${INCOMPLETE}` : undefined,
                        }}>
                          {cell ? show([cell]) : '—'}
                        </td>
                      );
                    })}
                    <td className="font-data" style={{ ...td, ...stickyTotal, background: 'var(--bg-card)', fontWeight: 800 }}>{fmtTotal(r[metric], asPct)}</td>
                    <td className="font-data" title={`Billable ${fmt(r.b)} h ÷ available ${fmt(r.avail)} h`} style={{ ...td, ...stickyUtil, background: 'var(--bg-card)', fontWeight: 700, color: r.isNonBillableTeam ? 'var(--text-3)' : 'var(--text-1)' }}>
                      {r.isNonBillableTeam ? '—' : fmtPct(pct(r.b, r.avail))}
                    </td>
                    <td className="font-data" style={{ ...td, ...stickyAtt, background: 'var(--bg-card)', fontWeight: 800, color: r.isNonBillableTeam ? 'var(--text-3)' : attainmentColor(att) }}>
                      {r.isNonBillableTeam || att == null ? '—' : `${att.toFixed(0)}%`}
                    </td>
                  </tr>
                  {isOpen && personDetailRows(r, weeks, asPct)}
                </Fragment>
              );
            })}
          </tbody>
          {rows.length > 1 && (
            <tfoot style={{ position: 'sticky', bottom: 0, zIndex: 3 }}>
              <tr>
                <td style={{ ...td, ...sticky, background: '#F8F7F4', textAlign: 'left', paddingLeft: 28, fontWeight: 800, color: 'var(--text-1)' }}>Total ({rows.length})</td>
                {weeks.map(w => {
                  const tc = teamCell(w);
                  const has = rows.some(r => r.cells[w]);
                  return (
                    <td key={w} className="font-data" title={has ? `Team billable ${fmt(tc.b)} h vs target ${fmt(tc.target)} h` : ''} style={{ ...td, fontWeight: 800, background: has && metric === 'b' ? `linear-gradient(${attainmentColor(pct(tc.b, tc.target))}33, ${attainmentColor(pct(tc.b, tc.target))}33), #F8F7F4` : '#F8F7F4', color: has ? 'var(--text-1)' : '#D1D5DB' }}>
                      {has ? total(w) : '—'}
                    </td>
                  );
                })}
                <td className="font-data" style={{ ...td, ...stickyTotal, fontWeight: 800, background: '#F8F7F4' }}>{fmtTotal(rows.reduce((s, r) => s + r[metric], 0), asPct)}</td>
                <td className="font-data" style={{ ...td, ...stickyUtil, fontWeight: 800, background: '#F8F7F4' }}>
                  {fmtPct(pct(billTeam.reduce((s, r) => s + r.b, 0), billTeam.reduce((s, r) => s + r.avail, 0)))}
                </td>
                <td className="font-data" style={{ ...td, ...stickyAtt, fontWeight: 800, background: '#F8F7F4', color: attainmentColor(pct(billTeam.reduce((s, r) => s + r.b, 0), billTeam.reduce((s, r) => s + r.target, 0))) }}>
                  {(() => { const p = pct(billTeam.reduce((s, r) => s + r.b, 0), billTeam.reduce((s, r) => s + r.target, 0)); return p == null ? '—' : `${p.toFixed(0)}%`; })()}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      <p style={{ fontSize: 10, color: 'var(--text-3)', margin: 0 }}>
        Util. = billable hours ÷ available hours (working days × 8 h × 85%). Attain. = billable hours ÷ the person&apos;s billable target
        (available hours × their utilization target, e.g. 75%). Example: 164 billable h out of 150 available is 109% utilization and, with a 75% target, 146% attainment.
      </p>
      <p style={{ fontSize: 10, color: 'var(--text-3)', margin: 0 }}>
        Weekly target = the person&apos;s monthly billable target spread over the month&apos;s working days (Mon–Fri), so the weeks add up to the official monthly target.
        Like the monthly report, it does not discount each person&apos;s time off. In %, billable hours are shown against the weekly target and all logged hours
        (and each category when you click a row) against a full week of {HOURS_PER_DAY} h per working day. Click a name to open the person&apos;s profile.
      </p>
    </div>
  );
};

export default WeeklyView;
