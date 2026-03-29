import { useState, useEffect, useCallback } from 'react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import api from '../services/api';
import { format } from 'date-fns';
import toast from 'react-hot-toast';

const RESOURCE_LABELS = {
  AWS_ECS: 'ECS Fargate', AWS_RDS: 'RDS Aurora',
  AWS_ELASTICACHE: 'ElastiCache', AWS_SNS: 'SNS',
  AWS_CLOUDWATCH: 'CloudWatch', AWS_LAMBDA: 'Lambda',
};

const TOOLTIP_STYLE = {
  background: 'var(--bg2)', border: '1px solid var(--border2)',
  borderRadius: '8px', fontSize: '11px', color: 'var(--text)',
  boxShadow: '0 8px 24px rgba(0,0,0,0.3)',
};

const ARCH = `
Internet / Users
      │
Route 53 + CloudFront (CDN)
      │
Application Load Balancer + WAF
      ├─────────────────────────┐
ECS/Fargate (Backend API)   Lambda (Log Ingestion)
Min: 1  Max: 10 tasks       Serverless, auto-scaling
      └─────────────────────────┘
                  │
    RDS Aurora PostgreSQL (Serverless v2)
    Multi-AZ  ·  0.5–2 ACU  ·  Auto-scaling
      ├──────────────────────────┐
ElastiCache (Redis)        CloudWatch + SNS
Session & stats cache      Metrics, alarms, alerts
                                │
                    S3 Glacier (Log Archive)
                    Lifecycle: 30 days → Glacier
`.trim();

export default function CloudDashboard() {
  const [stats, setStats] = useState(null);
  const [resources, setResources] = useState([]);
  const [metrics, setMetrics] = useState([]);
  const [deployment, setDeployment] = useState(null);
  const [deploying, setDeploying] = useState(false);
  const [loading, setLoading] = useState(true);

  const fetchAll = useCallback(async () => {
    try {
      const [sr, rr, mr] = await Promise.all([
        api.get('/cloud/stats'),
        api.get('/cloud/resources'),
        api.get('/cloud/metrics'),
      ]);
      setStats(sr.data);
      setResources(rr.data);

      const byHour = {};
      mr.data.forEach(m => {
        const h = format(new Date(m.timestamp), 'HH:mm');
        if (!byHour[h]) byHour[h] = { h };
        byHour[h][m.metric_name] = (byHour[h][m.metric_name] || 0) + parseFloat(m.metric_value);
      });
      setMetrics(Object.values(byHour).slice(-24));
    } catch { toast.error('Failed to load cloud data'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchAll(); const t = setInterval(fetchAll, 30000); return () => clearInterval(t); }, [fetchAll]);

  const simulateDeploy = async () => {
    setDeploying(true);
    try {
      const { data } = await api.post('/cloud/simulate-deploy');
      setDeployment(data);
      toast.success('Deployment simulation complete');
    } catch { toast.error('Simulation failed'); }
    finally { setDeploying(false); }
  };

  if (loading) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '60vh' }}>
      <span className="spinner" style={{ width: '24px', height: '24px' }} />
    </div>
  );

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">Cloud Infrastructure</div>
          <div className="page-subtitle">AWS architecture · {stats?.region}</div>
        </div>
        <button className="btn btn-primary btn-sm" onClick={simulateDeploy} disabled={deploying}>
          {deploying ? <><span className="spinner" /> Deploying…</> : 'Simulate Deploy'}
        </button>
      </div>

      {/* KPI row */}
      <div className="stat-grid" style={{ marginBottom: '20px' }}>
        <div className="stat-card" style={{ '--stat-color': 'var(--accent)' }}>
          <div className="stat-label">Metrics recorded</div>
          <div className="stat-value">{(stats?.metrics_count || 0).toLocaleString()}</div>
          <div className="stat-sub">CloudWatch (simulated)</div>
        </div>
        <div className="stat-card" style={{ '--stat-color': 'var(--warning)' }}>
          <div className="stat-label">SNS alerts fired</div>
          <div className="stat-value">{stats?.alerts_count || 0}</div>
          <div className="stat-sub">via alert engine</div>
        </div>
        <div className="stat-card" style={{ '--stat-color': 'var(--success)' }}>
          <div className="stat-label">Services deployed</div>
          <div className="stat-value">{resources.length}</div>
          <div className="stat-sub">cloud resources</div>
        </div>
        <div className="stat-card" style={{ '--stat-color': 'var(--accent2)' }}>
          <div className="stat-label">Est. monthly cost</div>
          <div className="stat-value" style={{ fontSize: '20px' }}>$63.75</div>
          <div className="stat-sub">production estimate</div>
        </div>
      </div>

      {/* Resources grid */}
      <div className="card" style={{ marginBottom: '16px' }}>
        <div className="card-title">AWS Resources</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: '10px' }}>
          {resources.map((r, i) => (
            <div key={i} style={{
              background: 'var(--bg3)', border: '1px solid var(--border)',
              borderRadius: '8px', padding: '12px 14px',
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                <div>
                  <div style={{ fontSize: '12px', fontWeight: '600' }}>{RESOURCE_LABELS[r.resource_type] || r.resource_type}</div>
                  <div style={{ fontSize: '10px', color: 'var(--text2)', marginTop: '1px' }}>{r.resource_name}</div>
                </div>
                <span className="badge badge-simulated" style={{ fontSize: '9px' }}>{r.status}</span>
              </div>
              <pre style={{ fontSize: '10px', color: 'var(--text2)', margin: 0, whiteSpace: 'pre-wrap', wordBreak: 'break-word', lineHeight: '1.5' }}>
                {JSON.stringify(r.configuration, null, 2)}
              </pre>
            </div>
          ))}
        </div>
      </div>

      {/* Metrics chart */}
      <div className="card" style={{ marginBottom: '16px' }}>
        <div className="card-title">CloudWatch metrics (24h)</div>
        <ResponsiveContainer width="100%" height={200}>
          <LineChart data={metrics} margin={{ top: 4, right: 4, bottom: 0, left: -20 }}>
            <XAxis dataKey="h" tick={{ fontSize: 10, fill: 'var(--text2)' }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
            <YAxis tick={{ fontSize: 10, fill: 'var(--text2)' }} axisLine={false} tickLine={false} />
            <Tooltip contentStyle={TOOLTIP_STYLE} />
            <Legend formatter={v => <span style={{ fontSize: '11px', color: 'var(--text2)' }}>{v}</span>} />
            <Line type="monotone" dataKey="LogsIngested" stroke="var(--accent)" strokeWidth={1.5} dot={false} />
            <Line type="monotone" dataKey="ErrorLogs" stroke="var(--error)" strokeWidth={1.5} dot={false} />
            <Line type="monotone" dataKey="ResponseTime" stroke="var(--warning)" strokeWidth={1.5} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Architecture diagram */}
      <div className="card" style={{ marginBottom: '16px' }}>
        <div className="card-title">Architecture diagram</div>
        <pre className="code-block mono" style={{ lineHeight: '1.8', fontSize: '12px' }}>{ARCH}</pre>
      </div>

      {/* Deployment result */}
      {deployment && (
        <div className="card">
          <div className="card-title">Deployment result — {format(new Date(deployment.timestamp), 'PPpp')}</div>
          <div style={{ display: 'grid', gap: '6px', marginBottom: '16px' }}>
            {deployment.services.map((s, i) => (
              <div key={i} style={{
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                padding: '8px 12px', background: 'var(--bg3)', borderRadius: '7px',
              }}>
                <div>
                  <span style={{ fontSize: '12px', fontWeight: '500' }}>{s.name}</span>
                  <span style={{ fontSize: '11px', color: 'var(--text2)', marginLeft: '8px' }}>{s.details}</span>
                </div>
                <span className="badge badge-INFO">{s.status}</span>
              </div>
            ))}
          </div>
          <div style={{ background: 'var(--bg3)', borderRadius: '8px', padding: '14px' }}>
            <div style={{ fontSize: '11px', fontWeight: '600', color: 'var(--text2)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '10px' }}>
              Monthly cost estimate
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: '6px' }}>
              {Object.entries(deployment.estimated_monthly_cost).filter(([k]) => k !== 'total').map(([k, v]) => (
                <div key={k} style={{ fontSize: '11px', display: 'flex', justifyContent: 'space-between', color: 'var(--text2)' }}>
                  <span>{k.replace(/_/g, ' ')}</span>
                  <span style={{ color: 'var(--text)' }}>${v.toFixed(2)}</span>
                </div>
              ))}
            </div>
            <div style={{ borderTop: '1px solid var(--border)', marginTop: '10px', paddingTop: '10px', display: 'flex', justifyContent: 'space-between', fontSize: '13px', fontWeight: '700' }}>
              <span>Total</span>
              <span style={{ color: 'var(--success)' }}>${deployment.estimated_monthly_cost.total}/mo</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
