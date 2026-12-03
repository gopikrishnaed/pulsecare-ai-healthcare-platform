import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Calendar,
  FileBarChart,
  HeartPulse,
  LayoutDashboard,
  LogOut,
  RefreshCw,
  Shield,
  Users
} from 'lucide-react';
import { api, getStoredToken, setStoredToken } from './api/client.js';
import AuthView from './components/AuthView.jsx';
import OverviewTab from './components/OverviewTab.jsx';
import MonitoringTab from './components/MonitoringTab.jsx';
import AppointmentsTab from './components/AppointmentsTab.jsx';
import AlertsThresholdsTab from './components/AlertsThresholdsTab.jsx';
import HistoryReportsTab from './components/HistoryReportsTab.jsx';
import UsersRbacTab from './components/UsersRbacTab.jsx';

export default function App() {
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');
  const [banner, setBanner] = useState(null);

  const [summary, setSummary] = useState(null);
  const [doctors, setDoctors] = useState([]);
  const [patients, setPatients] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [selectedPatientId, setSelectedPatientId] = useState(null);
  const [appointments, setAppointments] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [openAlertsCount, setOpenAlertsCount] = useState(0);
  const [latestVitals, setLatestVitals] = useState(null);
  const [apiHealth, setApiHealth] = useState(null);

  function notify(type, message) {
    setBanner({ type, message });
    setTimeout(() => {
      setBanner((current) => (current?.message === message ? null : current));
    }, 5500);
  }

  async function loadAllData(currentUser, patientOverrideId = selectedPatientId) {
    if (!currentUser) return;
    try {
      const [sumRes, docRes, apptRes, alertRes, healthRes] = await Promise.all([
        api.getDashboardSummary(),
        api.getDoctors(),
        api.getAppointments(),
        api.getAlerts(),
        api.health().catch(() => null)
      ]);

      setSummary(sumRes);
      setDoctors(docRes.doctors || []);
      setAppointments(apptRes.appointments || []);
      setAlerts(alertRes.alerts || []);
      setOpenAlertsCount(alertRes.openCount || 0);
      setApiHealth(healthRes);

      let targetPid = currentUser.role === 'patient' ? currentUser.id : patientOverrideId;

      if (currentUser.role === 'doctor' || currentUser.role === 'admin') {
        const patRes = await api.getPatients();
        const patList = patRes.patients || [];
        setPatients(patList);
        if (!targetPid && patList.length > 0) {
          targetPid = patList[0].id;
        }
        setSelectedPatientId(targetPid);
      }

      if (currentUser.role === 'admin') {
        const allRes = await api.getAllUsers();
        setAllUsers(allRes.users || []);
      }

      const vitalsRes = await api.getLatestVitals(currentUser.role === 'patient' ? undefined : targetPid);
      setLatestVitals(vitalsRes);
    } catch (err) {
      notify('error', err.message);
    }
  }

  useEffect(() => {
    async function restoreSession() {
      const token = getStoredToken();
      if (!token) {
        setBooting(false);
        return;
      }
      try {
        const res = await api.me();
        setUser(res.user);
        await loadAllData(res.user);
      } catch {
        setStoredToken(null);
      } finally {
        setBooting(false);
      }
    }
    restoreSession();
  }, []);

  async function handleAuthSuccess(token, authenticatedUser) {
    setStoredToken(token);
    setUser(authenticatedUser);
    setActiveTab('overview');
    setSelectedPatientId(authenticatedUser.role === 'patient' ? authenticatedUser.id : null);
    await loadAllData(authenticatedUser, authenticatedUser.role === 'patient' ? authenticatedUser.id : null);
  }

  function handleLogout() {
    setStoredToken(null);
    setUser(null);
    setSelectedPatientId(null);
    setBanner(null);
  }

  async function handleSelectPatient(patientId) {
    setSelectedPatientId(patientId);
    await loadAllData(user, patientId);
  }

  if (booting) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: 'var(--text-muted)' }}>
        Loading PulseCare AI clinical workspace...
      </div>
    );
  }

  if (!user) {
    return <AuthView onAuthSuccess={handleAuthSuccess} />;
  }

  const navItems = [
    { id: 'overview', label: 'Dashboard Overview', icon: LayoutDashboard },
    { id: 'monitoring', label: 'Live Vitals & Simulator', icon: HeartPulse },
    { id: 'appointments', label: 'Appointments & AI Triage', icon: Calendar },
    { id: 'alerts', label: 'Alerts & Thresholds', icon: AlertTriangle, badge: openAlertsCount },
    { id: 'reports', label: 'History & Health Reports', icon: FileBarChart }
  ];

  if (user.role === 'admin' || user.role === 'doctor') {
    navItems.push({
      id: 'users',
      label: user.role === 'admin' ? 'Users & RBAC Admin' : 'Patient Roster',
      icon: user.role === 'admin' ? Shield : Users
    });
  }

  const activeNav = navItems.find((item) => item.id === activeTab) || navItems[0];

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div>
          <div className="sidebar-brand">
            <div className="brand-icon" style={{ width: 36, height: 36 }}>
              <Activity size={20} />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: '1.02rem', color: '#fff' }}>PulseCare AI</div>
              <div style={{ fontSize: '0.7rem', color: '#94a3b8' }}>RPM & Scheduling</div>
            </div>
          </div>

          <nav className="nav-list">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`nav-item ${activeTab === item.id ? 'active' : ''}`}
                  onClick={() => setActiveTab(item.id)}
                >
                  <span className="nav-item-left">
                    <Icon size={17} />
                    <span>{item.label}</span>
                  </span>
                  {item.badge > 0 && <span className="nav-badge">{item.badge}</span>}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="sidebar-user">
          <div className="user-chip">
            <div className="user-chip-name">{user.full_name}</div>
            <div style={{ fontSize: '0.74rem', color: '#94a3b8' }}>{user.email}</div>
            <span className="user-chip-role">{user.role}</span>
          </div>
          <button type="button" className="btn btn-ghost-dark" onClick={handleLogout}>
            <LogOut size={15} />
            Sign Out
          </button>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="topbar-title">
            <h2>{activeNav.label}</h2>
            <p>
              Signed in as <strong>{user.full_name}</strong> ({user.role.toUpperCase()})
              {user.specialization ? ` · ${user.specialization}` : ''}
            </p>
          </div>
          <div className="topbar-actions">
            {apiHealth && (
              <span className="badge badge-normal" title="Backend & SQLite Health Status">
                API: {apiHealth.status.toUpperCase()} · DB Connected
              </span>
            )}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => loadAllData(user)}
            >
              <RefreshCw size={14} />
              Refresh
            </button>
          </div>
        </header>

        <div className="content-wrap">
          {banner && (
            <div className={`banner ${banner.type === 'error' ? 'banner-error' : 'banner-success'}`}>
              <span>{banner.message}</span>
              <button
                type="button"
                onClick={() => setBanner(null)}
                style={{ background: 'transparent', border: 'none', cursor: 'pointer', fontWeight: 700 }}
              >
                ×
              </button>
            </div>
          )}

          {activeTab === 'overview' && (
            <OverviewTab
              user={user}
              summary={summary}
              alerts={alerts}
              appointments={appointments}
              latestVitals={latestVitals}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'monitoring' && (
            <MonitoringTab
              user={user}
              patients={patients}
              selectedPatientId={selectedPatientId}
              onSelectPatient={handleSelectPatient}
              latestVitals={latestVitals}
              onDataUpdated={(pid) => loadAllData(user, pid)}
              onNotify={notify}
            />
          )}

          {activeTab === 'appointments' && (
            <AppointmentsTab
              user={user}
              doctors={doctors}
              patients={patients}
              appointments={appointments}
              onReload={() => loadAllData(user)}
              onNotify={notify}
            />
          )}

          {activeTab === 'alerts' && (
            <AlertsThresholdsTab
              user={user}
              patients={patients}
              alerts={alerts}
              onReloadAlerts={() => loadAllData(user)}
              onNotify={notify}
            />
          )}

          {activeTab === 'reports' && (
            <HistoryReportsTab
              user={user}
              patients={patients}
              selectedPatientId={selectedPatientId}
              onSelectPatient={handleSelectPatient}
              onNotify={notify}
            />
          )}

          {activeTab === 'users' && (user.role === 'admin' || user.role === 'doctor') && (
            <UsersRbacTab
              user={user}
              allUsers={allUsers}
              doctors={doctors}
              patients={patients}
              onReloadUsers={() => loadAllData(user)}
              onInspectPatient={async (pid) => {
                await handleSelectPatient(pid);
                setActiveTab('monitoring');
              }}
              onNotify={notify}
            />
          )}
        </div>
      </main>
    </div>
  );
}
