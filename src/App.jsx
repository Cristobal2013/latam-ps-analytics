import { useState, useEffect, useMemo, useCallback, lazy, Suspense } from 'react';
import {
  BarChart2, FolderKanban, Bot, LayoutDashboard, Upload, Users, Loader2,
  PanelLeftClose, PanelLeftOpen, History, LogOut, BellRing, CalendarDays, DatabaseBackup,
} from 'lucide-react';
import { api, CONNECTION_LOST_EVENT } from './lib/api';
import { backupIsStale } from './lib/backup';
import { todayStr, fmtDate } from './lib/format';
import { previousMonth } from './lib/utilization';
import ProjectAlertsView from './views/ProjectAlertsView';
import { FilterControl } from './components/common';
import ProjectDetail from './components/ProjectDetail';
import PersonDetail from './components/PersonDetail';
import SovosLogo from './components/SovosLogo';
import ProjectChangesView from './views/ProjectChangesView';
import LoginView from './views/LoginView';
import DashboardView from './views/DashboardView';
// Las pantallas de carga (y el lector de Excel que usan) solo se cargan para el admin, al abrirlas.
const UploadView = lazy(() => import('./views/UploadView'));
const UploadProjectsView = lazy(() => import('./views/UploadProjectsView'));
const BackupView = lazy(() => import('./views/BackupView'));
import TeamView from './views/TeamView';
import WeeklyView from './views/WeeklyView';
import ProjectsOverview from './views/ProjectsOverview';
import ProjectsByManagerView from './views/ProjectsByManagerView';
import AiAssistantView from './views/AiAssistantView';

const MODES = [
  { key: 'utilization', icon: <BarChart2 size={15} />,    label: 'Utilization' },
  { key: 'projects',    icon: <FolderKanban size={15} />, label: 'Projects' },
  { key: 'ai',          icon: <Bot size={15} />,          label: 'AI Assistant' },
];

const UTILIZATION_TABS = [
  { key: 'dashboard', icon: <LayoutDashboard size={15} />, label: 'Dashboard' },
  // Región, manager y persona en una sola vista con "Group by" y zoom.
  { key: 'team',      icon: <Users size={15} />,           label: 'Team' },
  { key: 'weekly',    icon: <CalendarDays size={15} />,    label: 'Weekly' },
  // La carga va siempre al final del menú (igual que en Projects).
  { key: 'upload',    icon: <Upload size={15} />,          label: 'Upload Report' },
];

const PROJECT_TABS = [
  { key: 'overview',  icon: <LayoutDashboard size={15} />, label: 'Overview' },
  { key: 'alerts',    icon: <BellRing size={15} />,        label: 'Alerts' },
  { key: 'bymanager', icon: <Users size={15} />,           label: 'By Manager' },
  { key: 'changes',   icon: <History size={15} />,         label: 'Changes' },
  { key: 'upload',    icon: <Upload size={15} />,          label: 'Upload Projects' },
];

const headerTitle = { fontSize: 18, fontWeight: 800, letterSpacing: '-0.03em', color: 'var(--text-1)', margin: 0 };
const headerSub   = { fontSize: 11, color: 'var(--text-3)', fontWeight: 500, margin: '2px 0 0', letterSpacing: '0.02em' };

const SIDEBAR_OPEN = 220;
const SIDEBAR_RAIL = 64;
// Tiempo fuera de la pestaña tras el cual se revisa la conexión al volver.
const IDLE_CHECK_MS = 15 * 60 * 1000;

const readPinned = () => {
  try { return localStorage.getItem('sidebarPinned') !== 'false'; } catch { return true; }
};

// Fecha de la carga más reciente, según la marca de tiempo que trae cada registro.
const lastUpload = (rows, key) => {
  const ts = rows.reduce((max, d) => Math.max(max, Number(d[key]) || 0), 0);
  return ts ? fmtDate(new Date(ts).toISOString()) : null;
};

// Una línea arriba de cada vista que dice contra qué mes son las flechas ▲▼ (o cómo verlas).
const CompareNote = ({ month, compare, multipleMonths }) => {
  let text = null;
  if (compare) text = <>▲▼ compared with <strong>{compare.month}</strong> (same filters) · percentages in points (pp)</>;
  else if (month === 'All' && multipleMonths) text = 'Pick a month to compare it with the previous one.';
  else if (month !== 'All') text = `No data for ${previousMonth(month)} to compare with.`;
  if (!text) return null;
  return <p style={{ fontSize: 11, color: 'var(--text-3)', margin: '0 0 14px', fontWeight: 500 }}>{text}</p>;
};

const NavList =({ items, active, onSelect }) => items.map(item => (
  <button key={item.key} onClick={() => onSelect(item.key)} title={item.label}
    className={`nav-item ${active === item.key ? 'active' : ''}`}
    style={{
      display: 'flex', alignItems: 'center', gap: 10, padding: '9px 13px', borderRadius: 8, border: 'none', cursor: 'pointer', whiteSpace: 'nowrap',
      width: '100%', textAlign: 'left', fontSize: 13, fontWeight: active === item.key ? 700 : 500, fontFamily: 'Outfit, sans-serif',
      background: active === item.key ? 'rgba(255,255,255,0.06)' : 'transparent',
      color: active === item.key ? '#fff' : 'var(--sidebar-text)', transition: 'all 0.15s',
    }}>
    <span style={{ color: active === item.key ? 'var(--accent)' : 'var(--sidebar-icon)' }}>{item.icon}</span>
    <span className="nav-label">{item.label}</span>
  </button>
));

const App = () => {
  const [authenticated, setAuthenticated] = useState(null);
  const [role,          setRole]          = useState(null);
  const isAdmin = role === 'admin';
  const [loading,       setLoading]       = useState(true);
  const [loadError,     setLoadError]     = useState(null);
  const [mode,          setMode]          = useState('utilization');
  const [activeTab,     setActiveTab]     = useState('dashboard');
  const [projectTab,    setProjectTab]    = useState('overview');
  const [hoursData,     setHoursData]     = useState([]);
  const [projectsData,  setProjectsData]  = useState([]);
  const [projectHistory, setProjectHistory] = useState([]);
  const [openProject,   setOpenProject]   = useState(null);
  const closeProject = useCallback(() => setOpenProject(null), []);
  // Ficha de persona: { employee, email }. Se abre desde By Employee y desde Weekly.
  const [openPerson, setOpenPerson] = useState(null);
  const closePerson = useCallback(() => setOpenPerson(null), []);
  const [sidebarPinned, setSidebarPinned] = useState(readPinned);
  const [sidebarHover,  setSidebarHover]  = useState(false);
  const sidebarOpen = sidebarPinned || sidebarHover;

  const toggleSidebar = () => {
    const next = !sidebarPinned;
    setSidebarPinned(next);
    setSidebarHover(false);
    try { localStorage.setItem('sidebarPinned', String(next)); } catch { /* modo privado */ }
  };

  const [selectedMonth,  setSelectedMonth]  = useState('All');
  const [filterRegion,   setFilterRegion]   = useState('All');
  const [filterManager,  setFilterManager]  = useState('All');
  const [filterEmployee, setFilterEmployee] = useState('All');

  useEffect(() => {
    api.session().then(s => { setRole(s.role || null); setAuthenticated(s.authenticated); }).catch(() => setAuthenticated(false));
  }, []);

  // Conexión perdida: se muestra un aviso con un botón para recargar la página.
  const [connectionLost, setConnectionLost] = useState(false);
  useEffect(() => {
    const onLost = () => setConnectionLost(true);
    window.addEventListener(CONNECTION_LOST_EVENT, onLost);
    return () => window.removeEventListener(CONNECTION_LOST_EVENT, onLost);
  }, []);

  // Al volver a la pestaña después de un rato, se revisa la conexión antes de que falle una consulta.
  useEffect(() => {
    if (!authenticated) return;
    let hiddenAt = null;
    const onVisibility = () => {
      if (document.hidden) { hiddenAt = Date.now(); return; }
      if (hiddenAt && Date.now() - hiddenAt > IDLE_CHECK_MS) {
        api.session().then(s => { if (!s.authenticated) setAuthenticated(false); }).catch(() => {});
      }
      hiddenAt = null;
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [authenticated]);

  const logout = async () => {
    await api.logout().catch(() => {});
    window.location.reload();
  };

  // Las pestañas de carga solo existen para el admin; el servidor aplica la misma regla.
  const utilizationTabs = isAdmin ? UTILIZATION_TABS : UTILIZATION_TABS.filter(t => t.key !== 'upload');
  const projectTabs     = isAdmin ? PROJECT_TABS     : PROJECT_TABS.filter(t => t.key !== 'upload');

  // Sin el detalle semanal: la vista Weekly lo pide aparte cuando se abre.
  const loadHours    = useCallback(() => api.getDocs('ps_entries_v2', 'weeks').then(setHoursData), []);
  // El historial es secundario: si falla, el resto de la app carga igual.
  const loadHistory  = useCallback(() => api.getProjectHistory().then(setProjectHistory).catch(err => console.error(err)), []);
  const loadProjects = useCallback(
    () => Promise.all([api.getDocs('ps_projects_v1').then(setProjectsData), loadHistory()]),
    [loadHistory],
  );

  // Utilización y proyectos cargan en paralelo y cada sección se muestra apenas llegan sus
  // datos: un proyecto o historial lento no retrasa el panel de utilización.
  const [projectsLoading, setProjectsLoading] = useState(true);
  useEffect(() => {
    if (!authenticated) return;
    const onError = (err) => {
      if (err.status === 401) setAuthenticated(false);
      else setLoadError(err.message);
    };
    loadHours().catch(onError).finally(() => setLoading(false));
    loadProjects().catch(onError).finally(() => setProjectsLoading(false));
  }, [authenticated, loadHours, loadProjects]);

  // Respaldo (solo admin): la fecha del último decide si se marca el menú como pendiente.
  const [backupStatus, setBackupStatus] = useState(null);
  const loadBackupStatus = useCallback(() => api.backupStatus().then(setBackupStatus).catch(err => console.error(err)), []);
  useEffect(() => { if (authenticated && isAdmin) loadBackupStatus(); }, [authenticated, isAdmin, loadBackupStatus]);
  const lastUploadTs = useMemo(() => Math.max(
    0, ...hoursData.map(d => Number(d.timestamp) || 0), ...projectsData.map(d => Number(d.uploadedAt) || 0),
  ), [hoursData, projectsData]);
  const backupDue = isAdmin && backupStatus && backupIsStale(backupStatus.lastBackupAt, lastUploadTs);

  const hoursUpdated    = useMemo(() => lastUpload(hoursData, 'timestamp'), [hoursData]);
  const projectsUpdated = useMemo(() => lastUpload(projectsData, 'uploadedAt'), [projectsData]);

  const availableMonths = useMemo(() => {
    const m = [...new Set(hoursData.map(d => d.month))].filter(Boolean).sort().reverse();
    return ['All', ...m];
  }, [hoursData]);

  const regions = useMemo(() => {
    const base = selectedMonth === 'All' ? hoursData : hoursData.filter(d => d.month === selectedMonth);
    return ['All', ...new Set(base.map(d => d.region || 'N/A'))].sort();
  }, [hoursData, selectedMonth]);

  const managers = useMemo(() => {
    const base = hoursData
      .filter(d => selectedMonth === 'All' || d.month  === selectedMonth)
      .filter(d => filterRegion  === 'All' || d.region === filterRegion);
    return ['All', ...new Set(base.map(d => d.manager))].sort();
  }, [hoursData, selectedMonth, filterRegion]);

  const employees = useMemo(() => {
    const base = hoursData
      .filter(d => selectedMonth  === 'All' || d.month   === selectedMonth)
      .filter(d => filterRegion   === 'All' || d.region  === filterRegion)
      .filter(d => filterManager  === 'All' || d.manager === filterManager);
    return ['All', ...new Set(base.map(d => d.employee))].sort();
  }, [hoursData, selectedMonth, filterRegion, filterManager]);

  const matchesFilters = useCallback((d) => {
    if (filterRegion   !== 'All' && d.region   !== filterRegion)   return false;
    if (filterManager  !== 'All' && d.manager  !== filterManager)  return false;
    if (filterEmployee !== 'All' && d.employee !== filterEmployee) return false;
    return true;
  }, [filterRegion, filterManager, filterEmployee]);

  const filteredData = useMemo(
    () => hoursData.filter(d => (selectedMonth === 'All' || d.month === selectedMonth) && matchesFilters(d)),
    [hoursData, selectedMonth, matchesFilters],
  );

  // Con un mes elegido, el mes anterior con los mismos filtros, para mostrar ▲▼ en cada vista.
  const compare = useMemo(() => {
    if (selectedMonth === 'All') return null;
    const month = previousMonth(selectedMonth);
    const data = hoursData.filter(d => d.month === month && matchesFilters(d));
    return data.length ? { month, data } : null;
  }, [hoursData, selectedMonth, matchesFilters]);

  if (authenticated === false) return <LoginView onAuth={(r) => { setRole(r); setAuthenticated(true); }} />;

  if (authenticated === null || loading) return (
    <div className="flex h-screen items-center justify-center" style={{ background: '#000' }}>
      <div className="flex flex-col items-center gap-4">
        <div className="relative">
          <Loader2 className="h-8 w-8 animate-spin" style={{ color: '#00bcff' }} />
          <div className="absolute inset-0 blur-md" style={{ background: '#00bcff', opacity: 0.3 }} />
        </div>
        <p className="font-data text-xs tracking-widest uppercase" style={{ color: '#6B7280' }}>Connecting to database</p>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden" style={{ background: 'var(--bg-app)', fontFamily: 'Outfit, sans-serif' }}>

      {/* Sin fijar, el menú lateral se reduce a una franja de íconos y se despliega sobre el contenido al pasar el mouse. */}
      <div className="shrink-0" style={{ width: sidebarPinned ? SIDEBAR_OPEN : SIDEBAR_RAIL, position: 'relative', transition: 'width 0.2s ease' }}>
      <aside className={`flex flex-col overflow-y-auto overflow-x-hidden ${sidebarOpen ? '' : 'sidebar-rail'}`}
        onMouseEnter={() => !sidebarPinned && setSidebarHover(true)}
        onMouseLeave={() => setSidebarHover(false)}
        style={{
          position: 'absolute', top: 0, left: 0, bottom: 0, zIndex: 50,
          width: sidebarOpen ? SIDEBAR_OPEN : SIDEBAR_RAIL, background: 'var(--bg-sidebar)',
          transition: 'width 0.2s ease',
          boxShadow: !sidebarPinned && sidebarHover ? '8px 0 24px rgba(10,14,51,0.25)' : 'none',
        }}>
        {/* Marca: logo completo con el menú abierto, solo la "S" en la franja de íconos. */}
        <div title="Sovos · PS Analytics" style={{ height: 40, margin: '24px 12px 0', padding: '0 13px', display: 'flex', alignItems: 'center', gap: 10, whiteSpace: 'nowrap' }}>
          {sidebarOpen ? (
            <>
              <SovosLogo height={17} />
              <span className="nav-label" style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--sidebar-icon)', paddingLeft: 10, borderLeft: '1px solid rgba(255,255,255,0.18)' }}>PS Analytics</span>
            </>
          ) : <SovosLogo markOnly height={20} />}
        </div>
        <div style={{ padding: '16px 12px 16px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {MODES.map(m => (
              <button key={m.key} onClick={() => setMode(m.key)} title={m.label} style={{
                display: 'flex', alignItems: 'center', gap: 10, padding: '10px 13px', borderRadius: 9, border: 'none', cursor: 'pointer', whiteSpace: 'nowrap',
                fontFamily: 'Outfit, sans-serif', fontSize: 13, fontWeight: mode === m.key ? 700 : 500,
                background: mode === m.key ? 'rgba(255,255,255,0.10)' : 'transparent',
                color: mode === m.key ? '#fff' : 'var(--sidebar-text)', transition: 'all 0.15s', textAlign: 'left', width: '100%',
              }}>
                <span style={{ color: mode === m.key ? 'var(--accent)' : 'var(--sidebar-icon)' }}>{m.icon}</span>
                <span className="nav-label">{m.label}</span>
              </button>
            ))}
          </div>
        </div>

        <nav style={{ flex: 1, padding: '0 12px', display: 'flex', flexDirection: 'column', gap: 2 }}>
          {mode === 'utilization' && <NavList items={utilizationTabs} active={activeTab} onSelect={setActiveTab} />}
          {mode === 'projects'    && <NavList items={projectTabs}     active={projectTab} onSelect={setProjectTab} />}
        </nav>

        {isAdmin && (
          <div style={{ padding: '12px 12px 0' }}>
            <button onClick={() => setMode('backup')} title={backupDue ? 'Backup (a new one is due)' : 'Backup'} style={{
              display: 'flex', alignItems: 'center', gap: 10, padding: '9px 13px', borderRadius: 8, border: 'none', cursor: 'pointer',
              width: '100%', whiteSpace: 'nowrap', fontSize: 12, fontFamily: 'Outfit, sans-serif', fontWeight: mode === 'backup' ? 700 : 500,
              background: mode === 'backup' ? 'rgba(255,255,255,0.06)' : 'transparent', color: mode === 'backup' ? '#fff' : 'var(--sidebar-text)',
            }}>
              <span style={{ color: mode === 'backup' ? 'var(--accent)' : 'var(--sidebar-icon)', display: 'flex', position: 'relative' }}>
                <DatabaseBackup size={15} />
                {backupDue && <span style={{ position: 'absolute', top: -2, right: -3, width: 7, height: 7, borderRadius: '50%', background: '#F59E0B' }} />}
              </span>
              <span className="nav-label">Backup{backupDue && <span style={{ marginLeft: 8, fontSize: 9, fontWeight: 700, color: '#F59E0B', letterSpacing: '0.06em', textTransform: 'uppercase' }}>Due</span>}</span>
            </button>
          </div>
        )}

        <div style={{ padding: isAdmin ? '0 12px' : '12px 12px 0' }}>
          <button onClick={logout} title={`Log out (${isAdmin ? 'admin' : 'viewer'})`} style={{
            display: 'flex', alignItems: 'center', gap: 10, padding: '9px 13px', borderRadius: 8, border: 'none', cursor: 'pointer',
            width: '100%', whiteSpace: 'nowrap', fontSize: 12, fontWeight: 500, fontFamily: 'Outfit, sans-serif',
            background: 'transparent', color: 'var(--sidebar-text)',
          }}>
            <span style={{ color: 'var(--sidebar-icon)', display: 'flex' }}><LogOut size={15} /></span>
            <span className="nav-label">
              Log out
              <span style={{
                marginLeft: 8, fontSize: 9, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', padding: '2px 6px', borderRadius: 10,
                background: isAdmin ? 'rgba(0,188,255,0.15)' : 'rgba(255,255,255,0.06)', color: isAdmin ? 'var(--accent)' : 'var(--sidebar-text)',
              }}>{isAdmin ? 'Admin' : 'Viewer'}</span>
            </span>
          </button>
        </div>

        <div style={{ padding: '0 12px 12px' }}>
          <button onClick={toggleSidebar} title={sidebarPinned ? 'Hide menu' : 'Pin menu'} style={{
            display: 'flex', alignItems: 'center', gap: 10, padding: '9px 13px', borderRadius: 8, border: 'none', cursor: 'pointer',
            width: '100%', whiteSpace: 'nowrap', fontSize: 12, fontWeight: 500, fontFamily: 'Outfit, sans-serif',
            background: 'transparent', color: 'var(--sidebar-text)',
          }}>
            <span style={{ color: 'var(--sidebar-icon)', display: 'flex' }}>
              {sidebarPinned ? <PanelLeftClose size={15} /> : <PanelLeftOpen size={15} />}
            </span>
            <span className="nav-label">{sidebarPinned ? 'Hide menu' : 'Pin menu'}</span>
          </button>
        </div>
      </aside>
      </div>

      <main className="flex flex-col flex-1 min-w-0">
        <header style={{
          background: 'rgba(245,244,240,0.85)', backdropFilter: 'blur(12px)', borderBottom: '1px solid var(--border)',
          padding: '14px 32px', position: 'sticky', top: 0, zIndex: 30,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12,
        }}>
          {mode === 'utilization' && (
            <>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <h2 style={headerTitle}>Control Panel</h2>
                  {filteredData.length !== hoursData.length && (
                    <span className="font-data" style={{ fontSize: 10, fontWeight: 600, color: 'var(--accent)', background: 'var(--accent-dim)', padding: '2px 8px', borderRadius: 20 }}>
                      {filteredData.length} filtered
                    </span>
                  )}
                </div>
                <p style={headerSub}>
                  PS Utilization · LATAM Overview
                  {availableMonths.length > 1 && ` · Latest month ${availableMonths[1]}`}
                  {hoursUpdated && ` · Uploaded ${hoursUpdated}`}
                </p>
              </div>
              {/* La vista semanal tiene sus propios filtros (trimestre, varios managers y personas). */}
              {activeTab !== 'weekly' && <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                <FilterControl label="Month"    value={selectedMonth}  options={availableMonths} onChange={v => { setSelectedMonth(v); setFilterRegion('All'); setFilterManager('All'); setFilterEmployee('All'); }} />
                <FilterControl label="Region"   value={filterRegion}   options={regions}         onChange={v => { setFilterRegion(v); setFilterManager('All'); setFilterEmployee('All'); }} />
                <FilterControl label="Manager"  value={filterManager}  options={managers}        onChange={v => { setFilterManager(v); setFilterEmployee('All'); }} />
                <FilterControl label="Employee" value={filterEmployee} options={employees}       onChange={setFilterEmployee} />
              </div>}
            </>
          )}
          {mode === 'projects' && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <h2 style={headerTitle}>Project Status</h2>
                <span className="font-data" style={{ fontSize: 10, fontWeight: 600, color: '#A78BFA', background: 'rgba(167,139,250,0.12)', padding: '2px 8px', borderRadius: 20 }}>
                  {projectsData.length} projects
                </span>
              </div>
              <p style={headerSub}>PS Projects · Portfolio Overview{projectsUpdated && ` · Salesforce export uploaded ${projectsUpdated}`}</p>
            </div>
          )}
          {mode === 'backup' && (
            <div>
              <h2 style={headerTitle}>Backup</h2>
              <p style={headerSub}>Download or restore all the data</p>
            </div>
          )}
          {mode === 'ai' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 32, height: 32, borderRadius: 8, background: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Bot size={17} color="#fff" />
              </div>
              <div>
                <h2 style={headerTitle}>AI Assistant</h2>
                <p style={{ ...headerSub, letterSpacing: undefined }}>Pregunta sobre tus datos</p>
              </div>
            </div>
          )}
        </header>

        <div style={{ flex: 1, overflowY: 'auto', padding: '28px 32px' }}>
          <div style={{ maxWidth: sidebarPinned ? 1280 : 1600, margin: '0 auto' }}>
            <Suspense fallback={<Loader2 className="animate-spin" size={20} style={{ color: 'var(--accent)', margin: '60px auto', display: 'block' }} />}>
            {connectionLost && (
              <div role="alert" style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 16,
                color: '#92400E', background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: 10, padding: '10px 14px', fontSize: 12, fontWeight: 700,
              }}>
                <span>Connection to the server was lost (the session may have been idle for a while). Reload to reconnect.</span>
                <button onClick={() => window.location.reload()} style={{
                  background: 'var(--accent)', color: '#fff', border: 'none', borderRadius: 8, padding: '6px 14px', fontSize: 12, fontWeight: 700, cursor: 'pointer',
                }}>Reload</button>
              </div>
            )}
            {loadError && (
              <p style={{ color: '#991B1B', background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 10, padding: '12px 14px', fontSize: 12, fontWeight: 700 }}>
                Error loading data: {loadError}
              </p>
            )}
            {mode === 'utilization' && (
              <>
                {['dashboard', 'team'].includes(activeTab) && (
                  <CompareNote month={selectedMonth} compare={compare} multipleMonths={availableMonths.length > 2} />
                )}
                {activeTab === 'dashboard' && <DashboardView data={filteredData} compare={compare} />}
                {activeTab === 'upload' && isAdmin && <UploadView existing={hoursData} setActiveTab={setActiveTab} onUploaded={loadHours} />}
                {activeTab === 'team'      && <TeamView data={filteredData} compare={compare} onOpenPerson={setOpenPerson} />}
                {activeTab === 'weekly'    && <WeeklyView refreshKey={hoursData} onOpenPerson={setOpenPerson} />}
              </>
            )}
            {mode === 'projects' && projectsLoading && (
              <Loader2 className="animate-spin" size={20} style={{ color: '#A78BFA', margin: '60px auto', display: 'block' }} />
            )}
            {mode === 'projects' && !projectsLoading && (
              <>
                {projectTab === 'overview'  && <ProjectsOverview data={projectsData} onOpenProject={setOpenProject} />}
                {projectTab === 'alerts'    && <ProjectAlertsView data={projectsData} onOpenProject={setOpenProject} />}
                {projectTab === 'bymanager' && <ProjectsByManagerView data={projectsData} onOpenProject={setOpenProject} />}
                {projectTab === 'changes'   && <ProjectChangesView data={projectsData} history={projectHistory} onOpenProject={setOpenProject} />}
                {projectTab === 'upload' && isAdmin && <UploadProjectsView existing={projectsData} setActiveTab={setProjectTab} onUploaded={loadProjects} />}
              </>
            )}
            {mode === 'ai' && <AiAssistantView />}
            {mode === 'backup' && isAdmin && (
              <BackupView status={backupStatus} lastUploadTs={lastUploadTs} onBackedUp={loadBackupStatus}
                onRestored={async () => { await Promise.all([loadHours(), loadProjects(), loadBackupStatus()]); }} />
            )}
            </Suspense>
          </div>
        </div>
      </main>

      {openPerson && (
        <PersonDetail key={openPerson.email || openPerson.employee} person={openPerson} entries={hoursData} projects={projectsData}
          onOpenProject={setOpenProject} onClose={closePerson} />
      )}
      {openProject && <ProjectDetail key={openProject.id} project={openProject} today={todayStr()} onClose={closeProject} />}
    </div>
  );
};

export default App;
