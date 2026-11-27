import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Activity, BarChart2, FolderKanban, Sparkles, LayoutDashboard, Upload, Earth, Users, FileText, Loader2,
} from 'lucide-react';
import { api } from './lib/api';
import { FilterControl } from './components/common';
import LoginView from './views/LoginView';
import DashboardView from './views/DashboardView';
import UploadView from './views/UploadView';
import RegionView from './views/RegionView';
import GroupedView from './views/GroupedView';
import ProjectsOverview from './views/ProjectsOverview';
import ProjectsByManagerView from './views/ProjectsByManagerView';
import UploadProjectsView from './views/UploadProjectsView';
import AiAssistantView from './views/AiAssistantView';

const MODES = [
  { key: 'utilization', icon: <BarChart2 size={15} />,    label: 'Utilization' },
  { key: 'projects',    icon: <FolderKanban size={15} />, label: 'Projects' },
  { key: 'ai',          icon: <Sparkles size={15} />,     label: 'AI Assistant' },
];

const UTILIZATION_TABS = [
  { key: 'dashboard', icon: <LayoutDashboard size={15} />, label: 'Dashboard' },
  { key: 'upload',    icon: <Upload size={15} />,          label: 'Upload Report' },
  { key: 'regions',   icon: <Earth size={15} />,           label: 'By Region' },
  { key: 'managers',  icon: <Users size={15} />,           label: 'By Manager' },
  { key: 'employees', icon: <FileText size={15} />,        label: 'By Employee' },
];

const PROJECT_TABS = [
  { key: 'overview',  icon: <LayoutDashboard size={15} />, label: 'Overview' },
  { key: 'bymanager', icon: <Users size={15} />,           label: 'By Manager' },
  { key: 'upload',    icon: <Upload size={15} />,          label: 'Upload Projects' },
];

const headerTitle = { fontSize: 18, fontWeight: 800, letterSpacing: '-0.03em', color: 'var(--text-1)', margin: 0 };
const headerSub   = { fontSize: 11, color: 'var(--text-3)', fontWeight: 500, margin: '2px 0 0', letterSpacing: '0.02em' };

const NavList = ({ items, active, onSelect }) => items.map(item => (
  <button key={item.key} onClick={() => onSelect(item.key)}
    className={`nav-item ${active === item.key ? 'active' : ''}`}
    style={{
      display: 'flex', alignItems: 'center', gap: 10, padding: '9px 12px', borderRadius: 8, border: 'none', cursor: 'pointer',
      width: '100%', textAlign: 'left', fontSize: 13, fontWeight: active === item.key ? 700 : 500, fontFamily: 'Outfit, sans-serif',
      background: active === item.key ? 'rgba(255,255,255,0.06)' : 'transparent',
      color: active === item.key ? '#fff' : '#6B7280', transition: 'all 0.15s',
    }}>
    <span style={{ color: active === item.key ? 'var(--accent)' : '#4B5563' }}>{item.icon}</span>
    {item.label}
  </button>
));

const App = () => {
  const [authenticated, setAuthenticated] = useState(null);
  const [loading,       setLoading]       = useState(true);
  const [loadError,     setLoadError]     = useState(null);
  const [mode,          setMode]          = useState('utilization');
  const [activeTab,     setActiveTab]     = useState('dashboard');
  const [projectTab,    setProjectTab]    = useState('overview');
  const [hoursData,     setHoursData]     = useState([]);
  const [projectsData,  setProjectsData]  = useState([]);

  const [selectedMonth,  setSelectedMonth]  = useState('All');
  const [filterRegion,   setFilterRegion]   = useState('All');
  const [filterManager,  setFilterManager]  = useState('All');
  const [filterEmployee, setFilterEmployee] = useState('All');

  useEffect(() => {
    api.session().then(s => setAuthenticated(s.authenticated)).catch(() => setAuthenticated(false));
  }, []);

  const loadHours    = useCallback(() => api.getDocs('ps_entries_v2').then(setHoursData), []);
  const loadProjects = useCallback(() => api.getDocs('ps_projects_v1').then(setProjectsData), []);

  useEffect(() => {
    if (!authenticated) return;
    Promise.all([loadHours(), loadProjects()])
      .catch(err => {
        if (err.status === 401) setAuthenticated(false);
        else setLoadError(err.message);
      })
      .finally(() => setLoading(false));
  }, [authenticated, loadHours, loadProjects]);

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

  const filteredData = useMemo(() => hoursData.filter(d => {
    if (selectedMonth  !== 'All' && d.month    !== selectedMonth)  return false;
    if (filterRegion   !== 'All' && d.region   !== filterRegion)   return false;
    if (filterManager  !== 'All' && d.manager  !== filterManager)  return false;
    if (filterEmployee !== 'All' && d.employee !== filterEmployee) return false;
    return true;
  }), [hoursData, selectedMonth, filterRegion, filterManager, filterEmployee]);

  if (authenticated === false) return <LoginView onAuth={() => setAuthenticated(true)} />;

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

      <aside className="flex flex-col shrink-0 overflow-y-auto" style={{ width: 220, background: 'var(--bg-sidebar)' }}>
        <div style={{ padding: '28px 20px 20px' }}>
          <div className="flex items-center gap-2.5">
            <div style={{ width: 28, height: 28, background: 'var(--accent)', borderRadius: 6, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Activity size={15} color="#000" strokeWidth={2.5} />
            </div>
            <span style={{ fontWeight: 800, fontSize: 15, letterSpacing: '-0.02em', color: '#fff' }}>PS Analytics</span>
          </div>
          <div style={{ marginTop: 16, height: '1px', background: 'var(--border-dark)' }} />
        </div>

        <div style={{ padding: '0 12px 16px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {MODES.map(m => (
              <button key={m.key} onClick={() => setMode(m.key)} style={{
                display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderRadius: 9, border: 'none', cursor: 'pointer',
                fontFamily: 'Outfit, sans-serif', fontSize: 13, fontWeight: mode === m.key ? 700 : 500,
                background: mode === m.key ? 'rgba(255,255,255,0.10)' : 'transparent',
                color: mode === m.key ? '#fff' : '#6B7280', transition: 'all 0.15s', textAlign: 'left', width: '100%',
              }}>
                <span style={{ color: mode === m.key ? 'var(--accent)' : '#4B5563' }}>{m.icon}</span>
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <nav style={{ flex: 1, padding: '0 12px', display: 'flex', flexDirection: 'column', gap: 2 }}>
          {mode === 'utilization' && <NavList items={UTILIZATION_TABS} active={activeTab} onSelect={setActiveTab} />}
          {mode === 'projects'    && <NavList items={PROJECT_TABS}     active={projectTab} onSelect={setProjectTab} />}
        </nav>
      </aside>

      <main className="flex flex-col flex-1 min-w-0">
        <header style={{
          background: 'rgba(245,244,240,0.85)', backdropFilter: 'blur(12px)', borderBottom: '1px solid var(--border)',
          padding: '14px 32px', position: 'sticky', top: 0, zIndex: 30,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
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
                <p style={headerSub}>PS Utilization · LATAM Overview</p>
              </div>
              <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                <FilterControl label="Month"    value={selectedMonth}  options={availableMonths} onChange={v => { setSelectedMonth(v); setFilterRegion('All'); setFilterManager('All'); setFilterEmployee('All'); }} />
                <FilterControl label="Region"   value={filterRegion}   options={regions}         onChange={v => { setFilterRegion(v); setFilterManager('All'); setFilterEmployee('All'); }} />
                <FilterControl label="Manager"  value={filterManager}  options={managers}        onChange={v => { setFilterManager(v); setFilterEmployee('All'); }} />
                <FilterControl label="Employee" value={filterEmployee} options={employees}       onChange={setFilterEmployee} />
              </div>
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
              <p style={headerSub}>PS Projects · Portfolio Overview</p>
            </div>
          )}
          {mode === 'ai' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 32, height: 32, borderRadius: 8, background: 'linear-gradient(135deg, #A78BFA, #00bcff)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Sparkles size={16} color="#fff" />
              </div>
              <div>
                <h2 style={headerTitle}>AI Assistant</h2>
                <p style={{ ...headerSub, letterSpacing: undefined }}>Powered by Gemini · Pregunta sobre tus datos</p>
              </div>
            </div>
          )}
        </header>

        <div style={{ flex: 1, overflowY: 'auto', padding: '28px 32px' }}>
          <div style={{ maxWidth: 1280, margin: '0 auto' }}>
            {loadError && (
              <p style={{ color: '#991B1B', background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 10, padding: '12px 14px', fontSize: 12, fontWeight: 700 }}>
                Error loading data: {loadError}
              </p>
            )}
            {mode === 'utilization' && (
              <>
                {activeTab === 'dashboard' && <DashboardView data={filteredData} />}
                {activeTab === 'upload'    && <UploadView setActiveTab={setActiveTab} onUploaded={loadHours} />}
                {activeTab === 'regions'   && <RegionView data={filteredData} />}
                {activeTab === 'managers'  && <GroupedView data={filteredData} groupKey="manager" />}
                {activeTab === 'employees' && <GroupedView data={filteredData} groupKey="employee" showDetail />}
              </>
            )}
            {mode === 'projects' && (
              <>
                {projectTab === 'overview'  && <ProjectsOverview data={projectsData} />}
                {projectTab === 'bymanager' && <ProjectsByManagerView data={projectsData} />}
                {projectTab === 'upload'    && <UploadProjectsView setActiveTab={setProjectTab} onUploaded={loadProjects} />}
              </>
            )}
            {mode === 'ai' && <AiAssistantView />}
          </div>
        </div>
      </main>
    </div>
  );
};

export default App;
