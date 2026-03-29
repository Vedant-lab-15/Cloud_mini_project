import { useState } from 'react';
import toast from 'react-hot-toast';
import { authAPI } from '../services/api';
import { useAuth } from '../App';

export default function Login() {
  const { login } = useAuth();
  const [form, setForm] = useState({ email: 'admin@logmonitor.com', password: 'admin123' });
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { data } = await authAPI.login(form);
      login(data.user, data.token);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Invalid credentials');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      minHeight: '100vh', display: 'flex', alignItems: 'center',
      justifyContent: 'center', background: 'var(--bg)',
    }}>
      <div style={{ width: '100%', maxWidth: '360px', padding: '20px' }}>

        {/* Logo */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '32px' }}>
          <div style={{
            width: '36px', height: '36px', borderRadius: '9px',
            background: 'var(--accent)', display: 'flex',
            alignItems: 'center', justifyContent: 'center',
          }}>
            <svg width="18" height="18" viewBox="0 0 16 16" fill="none">
              <path d="M3 8l3 3 7-7" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </div>
          <div>
            <div style={{ fontSize: '15px', fontWeight: '700', letterSpacing: '-0.01em' }}>LogMonitor</div>
            <div style={{ fontSize: '11px', color: 'var(--text2)' }}>Cloud Observability Platform</div>
          </div>
        </div>

        {/* Card */}
        <div className="card" style={{ padding: '24px' }}>
          <div style={{ marginBottom: '20px' }}>
            <div style={{ fontSize: '16px', fontWeight: '700', marginBottom: '4px' }}>Sign in</div>
            <div style={{ fontSize: '12px', color: 'var(--text2)' }}>Enter your credentials to continue</div>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label">Email address</label>
              <input
                className="form-input"
                type="email"
                value={form.email}
                onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                placeholder="you@example.com"
                required
              />
            </div>
            <div className="form-group" style={{ marginBottom: '20px' }}>
              <label className="form-label">Password</label>
              <input
                className="form-input"
                type="password"
                value={form.password}
                onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                placeholder="••••••••"
                required
              />
            </div>
            <button
              className="btn btn-primary"
              type="submit"
              disabled={loading}
              style={{ width: '100%', justifyContent: 'center', padding: '9px' }}
            >
              {loading ? <span className="spinner" /> : 'Sign in'}
            </button>
          </form>

          <div style={{
            marginTop: '16px', padding: '10px 12px',
            background: 'var(--bg3)', borderRadius: '7px',
            fontSize: '11px', color: 'var(--text2)', lineHeight: '1.6',
          }}>
            <span style={{ color: 'var(--text3)', fontWeight: '500' }}>Demo credentials</span><br />
            admin@logmonitor.com / admin123
          </div>
        </div>
      </div>
    </div>
  );
}
