import { useState, useEffect, createContext, useContext } from 'react';
import { BrowserRouter, Routes, Route, Navigate, NavLink, useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import Dashboard from './pages/Dashboard';
import Logs from './pages/Logs';
import Alerts from './pages/Alerts';
import Settings from './pages/Settings';
import Login from './pages/Login';
import CloudDashboard from './pages/CloudDashboard';
import api from './services/api';
import './App.css';

export const AuthContext = createContext(null);
export const ThemeContext = createContext(null);
export const CloudModeContext = createContext('simulation');
export const AlertBadgeContext = createContext({ count: 0, increment: () => {} });

export const useAuth = () => useContext(AuthContext);
export const useTheme = () => useContext(ThemeContext);
export const useCloudMode = () => useContext(CloudModeContext);
export const useAlertBadge = () => useContext(AlertBadgeContext);

function PrivateRoute({ children }) {
  const { user } = useAuth();
  return user ? children : <Navigate to="/login" replace />;
}

const NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: <svg viewBox="0 0 16 16" fill="currentColor"><path d="M2 2h5v5H2V2zm0 7h5v5H2V9zm7-7h5v5H9V2zm0 7h5v5H9V9z"/></svg> },
  { to: '/logs',      label: 'Logs',      icon: <svg viewBox="0 0 16 16" fill="currentColor"><path d="M2 3h12v1.5H2V3zm0 3.5h12V8H2V6.5zm0 3.5h8v1.5H2V10zm0 3.5h5V15H2v-1.5z"/></svg> },
  { to: '/alerts',    label: 'Alerts',    icon: <svg viewBox="0 0 16 16" fill="currentColor"><path d="M8 1a5 5 0 00-5 5v3l-1.5 2H14.5L13 9V6a5 5 0 00-5-5zm0 14a2 2 0 01-2-2h4a2 2 0 01-2 2z"/></svg> },
  { to: '/cloud',     label: 'Cloud',     icon: <svg viewBox="0 0 16 16" fill="currentColor"><path d="M12.5 6.5a3.5 3.5 0 00-6.9-.8A2.5 2.5 0 104 11h8.5a2.5 2.5 0 000-5l-.5.5z"/></svg> },
  { to: '/settings',  label: 'Settings',  icon: <svg viewBox="0 0 16 16" fill="currentColor"><path d="M8 5a3 3 0 100 6A3 3 0 008 5zm0 1.5a1.5 1.5 0 110 3 1.5 1.5 0 010-3zM6.5 1l-.4 1.6a5.5 5.5 0 00-1.4.8L3 2.9 1.5 5.5l1.3 1a5.6 5.6 0 000 3l-1.3 1L3 13.1l1.7-.5a5.5 5.5 0 001.4.8L6.5 15h3l.4-1.6a5.5 5.5 0 001.4-.8l1.7.5 1.5-2.6-1.3-1a5.6 5.6 0 000-3l1.3-1L13 2.9l-1.7.5a5.5 5.5 0 00-1.4-.8L9.5 1h-3z"/></svg> },
];

const PAGE_TITLES = {
  '/dashboard': 'Overview',
  '/logs': 'Log Explorer',
  '/alerts': 'Alert Rules',
  '/cloud': 'Cloud Infrastructure',
  '/settings': 'Settings',
};

function Topbar({ cloudMode }) {
  const location = useLocation();
  const { theme, toggleTheme } = useTheme();
  const { logout, user } = useAuth();
  const title = PAGE_TITLES[location.pathname] || 'LogMonitor';

  return (
    <div className="topbar">
      <span className="topbar-title">{title}</span>
      <div className={`cloud-mode-pill ${cloudMode === 'simulation' ? 'sim' : 'live'}`}>
        <span className="dot" />
        {cloudMode === 'simulation' ? 'Simulated' : 'Live AWS'}
      </div>
      <button className="icon-btn" onClick={toggleTheme} title="Toggle theme">
        {theme === 'dark'
          ? <svg viewBox="0 0 16 16" fill="currentColor"><path d="M8 12a4 4 0 100-8 4 4 0 000 8zm0-10V1m0 14v-1M1 8H0m16 0h-1M3.05 3.05L2.34 2.34m11.32 11.32l-.71-.71M3.05 12.95l-.71.71M14.37 2.34l-.71.71"/></svg>
          : <svg viewBox="0 0 16 16" fill="currentColor"><path d="M6 1a7 7 0 100 14A7 7 0 006 1zm0 1.5a5.5 5.5 0 010 11 5.5 5.5 0 010-11z"/></svg>
        }
      </button>
      <button className="icon-btn" onClick={logout} title="Sign out">
        <svg viewBox="0 0 16 16" fill="currentColor"><path d="M6 2H3a1 1 0 00-1 1v10a1 1 0 001 1h3v-1.5H3.5v-9H6V2zm4.5 3.5L13 8l-2.5 2.5-1-1L11 8H6V6.5h5l-1.5-1.5 1-1z"/></svg>
      </button>
    </div>
  );
}

function Layout({ children, cloudMode }) {
  const { user } = useAuth();
  const { count: alertCount } = useAlertBadge();
  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="sidebar-logo">
          <div className="logo-mark">
            <svg viewBox="0 0 16 16"><path d="M3 8l3 3 7-7" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round"/></svg>
          </div>
          <div>
            <div className="logo-text">LogMonitor</div>
            <div className="logo-sub">Cloud Observability</div>
          </div>
        </div>

        <nav className="sidebar-nav">
          {NAV.map(({ to, label, icon }) => (
            <NavLink key={to} to={to} className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
              <span className="nav-icon">{icon}</span>
              <span className="nav-label">{label}</span>
              {to === '/alerts' && alertCount > 0 && (
                <span className="nav-badge">{alertCount > 9 ? '9+' : alertCount}</span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="user-avatar">{user?.username?.[0]?.toUpperCase()}</div>
          <div className="user-meta">
            <div className="user-name">{user?.username}</div>
            <div className="user-role">{user?.role}</div>
          </div>
        </div>
      </aside>

      <div className="main-wrap">
        <Topbar cloudMode={cloudMode} />
        <main className="main-content">{children}</main>
      </div>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('user')); } catch { return null; }
  });
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'dark');
  const [cloudMode, setCloudMode] = useState('simulation');
  const [alertBadge, setAlertBadge] = useState(0);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
  }, [theme]);

  useEffect(() => {
    if (!user) return;
    const check = () =>
      api.get('/cloud/stats').then(r => setCloudMode(r.data.mode)).catch(() => {});
    check();
    const t = setInterval(check, 60000);
    return () => clearInterval(t);
  }, [user]);

  // Listen for alert events globally to drive the sidebar badge
  useEffect(() => {
    if (!user) return;
    const wsUrl = (process.env.REACT_APP_WS_URL || 'ws://localhost:5000') + '/ws';
    const ws = new WebSocket(wsUrl);
    ws.onmessage = (e) => {
      try {
        const msg = JSON.parse(e.data);
        if (msg.type === 'ALERT_TRIGGERED') setAlertBadge(n => n + 1);
      } catch { /* ignore */ }
    };
    return () => ws.close();
  }, [user]);

  const login = (userData, token) => {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(userData));
    setUser(userData);
  };

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
  };

  const toggleTheme = () => setTheme(t => t === 'dark' ? 'light' : 'dark');

  // Clear badge when user visits /alerts
  const clearAlertBadge = () => setAlertBadge(0);

  return (
    <AuthContext.Provider value={{ user, login, logout }}>
      <ThemeContext.Provider value={{ theme, toggleTheme }}>
        <CloudModeContext.Provider value={cloudMode}>
          <AlertBadgeContext.Provider value={{ count: alertBadge, clear: clearAlertBadge }}>
            <BrowserRouter>
              <Toaster
                position="top-right"
                toastOptions={{
                  style: {
                    background: 'var(--bg2)', color: 'var(--text)',
                    border: '1px solid var(--border2)', fontSize: '12px',
                    borderRadius: '8px', boxShadow: '0 8px 24px rgba(0,0,0,0.3)',
                  },
                  duration: 3000,
                }}
              />
              <Routes>
                <Route path="/login" element={user ? <Navigate to="/dashboard" /> : <Login />} />
                <Route path="/" element={<Navigate to="/dashboard" />} />
                <Route path="/dashboard" element={<PrivateRoute><Layout cloudMode={cloudMode}><Dashboard /></Layout></PrivateRoute>} />
                <Route path="/logs"      element={<PrivateRoute><Layout cloudMode={cloudMode}><Logs /></Layout></PrivateRoute>} />
                <Route path="/alerts"    element={<PrivateRoute><Layout cloudMode={cloudMode}><Alerts clearBadge={clearAlertBadge} /></Layout></PrivateRoute>} />
                <Route path="/cloud"     element={<PrivateRoute><Layout cloudMode={cloudMode}><CloudDashboard /></Layout></PrivateRoute>} />
                <Route path="/settings"  element={<PrivateRoute><Layout cloudMode={cloudMode}><Settings /></Layout></PrivateRoute>} />
              </Routes>
            </BrowserRouter>
          </AlertBadgeContext.Provider>
        </CloudModeContext.Provider>
      </ThemeContext.Provider>
    </AuthContext.Provider>
  );
}
