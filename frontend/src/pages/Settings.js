import { useState } from 'react';
import { useAuth } from '../App';
import toast from 'react-hot-toast';

function Row({ label, value }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
      <span style={{ fontSize: '12px', color: 'var(--text2)' }}>{label}</span>
      <span className="mono" style={{ fontSize: '11px', color: 'var(--text3)' }}>{value}</span>
    </div>
  );
}

export default function Settings() {
  const { user } = useAuth();
  const [copied, setCopied] = useState(false);

  const copyKey = () => {
    navigator.clipboard.writeText(user?.api_key || '');
    setCopied(true);
    toast.success('Copied to clipboard');
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">Settings</div>
          <div className="page-subtitle">Account and system configuration</div>
        </div>
      </div>

      <div style={{ display: 'grid', gap: '14px', maxWidth: '600px' }}>

        {/* Profile */}
        <div className="card">
          <div className="card-title">Profile</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div style={{
              width: '44px', height: '44px', borderRadius: '50%',
              background: 'linear-gradient(135deg, var(--accent), #7c3aed)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '16px', fontWeight: '700', color: '#fff', flexShrink: 0,
            }}>
              {user?.username?.[0]?.toUpperCase()}
            </div>
            <div>
              <div style={{ fontWeight: '600', fontSize: '14px' }}>{user?.username}</div>
              <div style={{ fontSize: '11px', color: 'var(--text2)', marginTop: '2px' }}>{user?.email}</div>
              <span className={`badge badge-${user?.role === 'admin' ? 'critical' : 'INFO'}`} style={{ marginTop: '6px' }}>
                {user?.role}
              </span>
            </div>
          </div>
        </div>

        {/* API Key */}
        <div className="card">
          <div className="card-title">API Key</div>
          <p style={{ fontSize: '12px', color: 'var(--text2)', marginBottom: '12px' }}>
            Use the <code style={{ background: 'var(--bg3)', padding: '1px 5px', borderRadius: '4px', fontSize: '11px' }}>X-API-Key</code> header to ingest logs without a JWT token.
          </p>
          <div style={{ display: 'flex', gap: '8px' }}>
            <input className="form-input mono" style={{ fontSize: '11px' }} value={user?.api_key || ''} readOnly />
            <button className="btn btn-secondary btn-sm" onClick={copyKey} style={{ flexShrink: 0 }}>
              {copied ? '✓ Copied' : 'Copy'}
            </button>
          </div>
        </div>

        {/* Curl example */}
        <div className="card">
          <div className="card-title">Ingestion example</div>
          <pre className="code-block">{`curl -X POST http://localhost:5000/api/logs \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: ${user?.api_key || '<api-key>'}" \\
  -d '{
    "level": "ERROR",
    "message": "Database connection failed",
    "service": "my-service",
    "metadata": { "error_code": "DB_001" }
  }'`}</pre>
        </div>

        {/* Notifications */}
        <div className="card">
          <div className="card-title">Notification channels</div>
          {[
            { label: 'Email (SMTP)', env: 'SMTP_HOST · SMTP_USER · SMTP_PASS', status: 'not configured' },
            { label: 'Slack Webhook', env: 'SLACK_WEBHOOK_URL', status: 'optional' },
          ].map(ch => (
            <div key={ch.label} style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              padding: '10px 12px', background: 'var(--bg3)', borderRadius: '7px', marginBottom: '8px',
            }}>
              <div>
                <div style={{ fontSize: '12px', fontWeight: '500' }}>{ch.label}</div>
                <div className="mono" style={{ fontSize: '10px', color: 'var(--text2)', marginTop: '2px' }}>{ch.env}</div>
              </div>
              <span className="badge badge-DEBUG">{ch.status}</span>
            </div>
          ))}
          <p style={{ fontSize: '11px', color: 'var(--text2)', marginTop: '4px' }}>
            Configure in <code style={{ background: 'var(--bg3)', padding: '1px 4px', borderRadius: '3px' }}>backend/.env</code>
          </p>
        </div>

        {/* System info */}
        <div className="card">
          <div className="card-title">System</div>
          <Row label="Backend" value="Node.js 18 + Express" />
          <Row label="Database" value="PostgreSQL 15" />
          <Row label="Cache" value="Redis 7" />
          <Row label="Real-time" value="WebSocket (ws)" />
          <Row label="Auth" value="JWT + API Key" />
          <Row label="Cloud mode" value="CLOUD_SIMULATION=true" />
        </div>

      </div>
    </div>
  );
}
