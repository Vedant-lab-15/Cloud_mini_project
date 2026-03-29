import { useState, useEffect, useCallback } from 'react';
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip, ResponsiveContainer, Legend,
} from 'recharts';
import { logsAPI } from '../services/api';
import { useWebSocket } from '../hooks/useWebSocket';
import { format } from 'date-fns';
import toast from 'react-hot-toast';

const LEVEL_COLORS = { ERROR: '#f87171', WARNING: '#fbbf24', INFO: '#34d399', DEBUG: '#6b7280' };

const TOOLTIP_STYLE = {
  background: 'var(--bg2)', border: '1px solid var(--border2)',
  borderRadius: '8px', fontSize: '11px', color: 'var(--text)',
  boxShadow: '0 8px 24px rgba(0,0,0,0.3)',
};

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [recentLogs, setRecentLogs] = useState([]);
  const [timeRange, setTimeRange] = useState('24h');
  const [loading, setLoading] = useState(true);
  const [liveCount, setLiveCount] = useState(0);

  const fetchStats = useCallback(async () => {
    try {
      const [statsRes, logsRes] = await Promise.all([
        logsAPI.getStats({ time_range: timeRange }),
        logsAPI.getLogs({ limit: 25, page: 1 }),
      ]);
      setStats(statsRes.data);
      setRecentLogs(logsRes.data.data);
    } catch {
      toast.error('Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, [timeRange]);

  useEffect(() => { fetchStats(); }, [fetchStats]);
  useEffect(() => {
    const t = setInterval(fetchStats, 30000);
    return () => clearInterval(t);
  }, [fetchStats]);

  const handleWsMessage = useCallback((msg) => {
    if (msg.type === 'NEW_LOG') {
      setRecentLogs(prev => [msg.data, ...prev.slice(0, 24)]);
      setLiveCount(c => c + 1);
    }
    if (msg.type === 'ALERT_TRIGGERED') {
      toast.error(`Alert fired: ${msg.data.alert.name}`, { duration: 6000 });
    }
  }, []);

  useWebSocket(handleWsMessage);

  if (loading) return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">Overview</div>
          <div className="page-subtitle">Real-time log monitoring</div>
        </div>
      </div>
      <div className="stat-grid">
        {[0,1,2,3].map(i => <div key={i} className="skeleton skeleton-stat" />)}
      </div>
      <div className="charts-grid">
        <div className="skeleton skeleton-chart" />
        <div className="skeleton skeleton-chart" />
        <div className="skeleton skeleton-chart" style={{ gridColumn: '1 / -1' }} />
      </div>
      <div className="card">
        {[0,1,2,3,4].map(i => <div key={i} className="skeleton skeleton-row" />)}
      </div>
    </div>
  );

  const total = parseInt(stats?.total_logs || 0);
  const errors = parseInt(stats?.error_count || 0);
  const warnings = parseInt(stats?.warning_count || 0);
  const infos = parseInt(stats?.info_count || 0);
  const errorRate = total > 0 ? ((errors / total) * 100).toFixed(1) : '0.0';

  const pieData = [
    { name: 'ERROR', value: errors },
    { name: 'WARNING', value: warnings },
    { name: 'INFO', value: infos },
    { name: 'DEBUG', value: parseInt(stats?.debug_count || 0) },
  ].filter(d => d.value > 0);

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">Overview</div>
          <div className="page-subtitle">Real-time log monitoring</div>
        </div>
        <div className="page-actions">
          <span className="live-dot" />
          <span style={{ fontSize: '11px', color: 'var(--text2)' }}>{liveCount} events</span>
          <select
            className="form-select"
            style={{ width: 'auto', padding: '6px 10px' }}
            value={timeRange}
            onChange={e => setTimeRange(e.target.value)}
          >
            <option value="1h">1 hour</option>
            <option value="24h">24 hours</option>
            <option value="7d">7 days</option>
          </select>
          <button className="btn btn-secondary btn-sm" onClick={fetchStats}>Refresh</button>
        </div>
      </div>

      {/* KPI cards */}
      <div className="stat-grid">
        <div className="stat-card" style={{ '--stat-color': 'var(--accent)' }}>
          <div className="stat-label">Total Logs</div>
          <div className="stat-value">{total.toLocaleString()}</div>
          <div className="stat-sub">in {timeRange}</div>
        </div>
        <div className="stat-card" style={{ '--stat-color': 'var(--error)' }}>
          <div className="stat-label">Errors</div>
          <div className="stat-value" style={{ color: 'var(--error)' }}>{errors.toLocaleString()}</div>
          <div className="stat-sub">{errorRate}% error rate</div>
        </div>
        <div className="stat-card" style={{ '--stat-color': 'var(--warning)' }}>
          <div className="stat-label">Warnings</div>
          <div className="stat-value" style={{ color: 'var(--warning)' }}>{warnings.toLocaleString()}</div>
          <div className="stat-sub">requires attention</div>
        </div>
        <div className="stat-card" style={{ '--stat-color': 'var(--success)' }}>
          <div className="stat-label">Info</div>
          <div className="stat-value" style={{ color: 'var(--success)' }}>{infos.toLocaleString()}</div>
          <div className="stat-sub">nominal events</div>
        </div>
      </div>

      {/* Charts */}
      <div className="charts-grid">
        <div className="card">
          <div className="card-title">Error rate over time</div>
          <ResponsiveContainer width="100%" height={190}>
            <LineChart data={stats?.timeline || []} margin={{ top: 4, right: 4, bottom: 0, left: -20 }}>
              <XAxis
                dataKey="hour"
                tickFormatter={v => format(new Date(v), 'HH:mm')}
                tick={{ fontSize: 10, fill: 'var(--text2)' }}
                axisLine={false} tickLine={false}
              />
              <YAxis tick={{ fontSize: 10, fill: 'var(--text2)' }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={TOOLTIP_STYLE} labelFormatter={v => format(new Date(v), 'MMM d, HH:mm')} />
              <Line type="monotone" dataKey="errors" stroke="#f87171" strokeWidth={1.5} dot={false} name="Errors" />
              <Line type="monotone" dataKey="total" stroke="var(--accent)" strokeWidth={1.5} dot={false} name="Total" strokeDasharray="4 2" />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className="card">
          <div className="card-title">Log distribution</div>
          <ResponsiveContainer width="100%" height={190}>
            <PieChart>
              <Pie
                data={pieData} cx="50%" cy="45%"
                innerRadius={52} outerRadius={76}
                dataKey="value" nameKey="name"
                strokeWidth={0}
              >
                {pieData.map(entry => <Cell key={entry.name} fill={LEVEL_COLORS[entry.name]} />)}
              </Pie>
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Legend
                iconType="circle" iconSize={7}
                formatter={v => <span style={{ fontSize: '11px', color: 'var(--text2)' }}>{v}</span>}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>

        <div className="card" style={{ gridColumn: '1 / -1' }}>
          <div className="card-title">Top services by volume</div>
          <ResponsiveContainer width="100%" height={160}>
            <BarChart data={stats?.services || []} layout="vertical" margin={{ top: 0, right: 16, bottom: 0, left: 0 }}>
              <XAxis type="number" tick={{ fontSize: 10, fill: 'var(--text2)' }} axisLine={false} tickLine={false} />
              <YAxis type="category" dataKey="name" tick={{ fontSize: 11, fill: 'var(--text3)' }} width={130} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Bar dataKey="count" fill="var(--accent)" radius={[0, 3, 3, 0]} maxBarSize={14} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Live log stream */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
          <div className="card-title" style={{ marginBottom: 0 }}>Live stream</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span className="live-dot" />
            <span style={{ fontSize: '11px', color: 'var(--text2)' }}>auto-updating</span>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th style={{ width: '80px' }}>Time</th>
                <th style={{ width: '90px' }}>Level</th>
                <th style={{ width: '140px' }}>Service</th>
                <th>Message</th>
              </tr>
            </thead>
            <tbody>
              {recentLogs.length === 0 ? (
                <tr><td colSpan={4}><div className="empty-state"><div className="empty-icon">○</div><div className="empty-text">No logs yet</div></div></td></tr>
              ) : recentLogs.map(log => (
                <tr key={log.id} className={`log-row-${log.level}`}>
                  <td className="mono" style={{ fontSize: '11px', color: 'var(--text2)', whiteSpace: 'nowrap' }}>
                    {format(new Date(log.timestamp), 'HH:mm:ss')}
                  </td>
                  <td><span className={`badge badge-${log.level}`}>{log.level}</span></td>
                  <td style={{ color: 'var(--text2)', fontSize: '11px' }}>{log.service}</td>
                  <td className="mono" style={{ fontSize: '11px', maxWidth: '500px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {log.message}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
