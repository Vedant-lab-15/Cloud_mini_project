import { useState, useEffect } from 'react';
import { alertsAPI } from '../services/api';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import { useAlertBadge } from '../App';

const SEVERITIES = ['critical', 'high', 'medium', 'low'];
const CHANNELS = ['email', 'slack', 'sms'];
const DEFAULT_FORM = { name: '', pattern: '', time_window_seconds: 300, threshold: 5, severity: 'medium', notification_channels: ['email'] };

function AlertFormModal({ initial, onSave, onClose }) {
  const [form, setForm] = useState(initial || DEFAULT_FORM);

  const toggleChannel = ch => setForm(f => ({
    ...f,
    notification_channels: f.notification_channels.includes(ch)
      ? f.notification_channels.filter(c => c !== ch)
      : [...f.notification_channels, ch],
  }));

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <span className="modal-title">{initial?.id ? 'Edit rule' : 'New alert rule'}</span>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>
        <form onSubmit={e => { e.preventDefault(); onSave(form); }}>
          <div className="form-group">
            <label className="form-label">Rule name</label>
            <input className="form-input" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. High Error Rate" required />
          </div>
          <div className="form-group">
            <label className="form-label">Pattern (regex or keyword)</label>
            <input className="form-input mono" value={form.pattern} onChange={e => setForm(f => ({ ...f, pattern: e.target.value }))} placeholder="e.g. ERROR or Database.*failed" required />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px' }}>
            <div className="form-group">
              <label className="form-label">Window (sec)</label>
              <input className="form-input" type="number" min="30" value={form.time_window_seconds} onChange={e => setForm(f => ({ ...f, time_window_seconds: +e.target.value }))} />
            </div>
            <div className="form-group">
              <label className="form-label">Threshold</label>
              <input className="form-input" type="number" min="1" value={form.threshold} onChange={e => setForm(f => ({ ...f, threshold: +e.target.value }))} />
            </div>
            <div className="form-group">
              <label className="form-label">Severity</label>
              <select className="form-select" value={form.severity} onChange={e => setForm(f => ({ ...f, severity: e.target.value }))}>
                {SEVERITIES.map(s => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}
              </select>
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Notification channels</label>
            <div style={{ display: 'flex', gap: '16px', marginTop: '6px' }}>
              {CHANNELS.map(ch => (
                <label key={ch} style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '12px', color: 'var(--text3)' }}>
                  <input type="checkbox" checked={form.notification_channels.includes(ch)} onChange={() => toggleChannel(ch)} />
                  {ch[0].toUpperCase() + ch.slice(1)}
                </label>
              ))}
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '4px' }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn btn-primary">Save rule</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function Alerts() {
  const [alerts, setAlerts] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editAlert, setEditAlert] = useState(null);
  const [tab, setTab] = useState('rules');
  const { clear: clearBadge } = useAlertBadge();

  // Clear the sidebar badge when this page is visited
  useEffect(() => { clearBadge(); }, [clearBadge]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [ar, hr] = await Promise.all([alertsAPI.getAlerts(), alertsAPI.getHistory()]);
      setAlerts(ar.data);
      setHistory(hr.data);
    } catch { toast.error('Failed to load alerts'); }
    finally { setLoading(false); }
  };

  useEffect(() => { fetchData(); }, []);

  const handleSave = async (form) => {
    try {
      editAlert?.id ? await alertsAPI.updateAlert(editAlert.id, form) : await alertsAPI.createAlert(form);
      toast.success(editAlert?.id ? 'Rule updated' : 'Rule created');
      setShowForm(false); setEditAlert(null); fetchData();
    } catch (err) { toast.error(err.response?.data?.error || 'Save failed'); }
  };

  const handleToggle = async (alert) => {
    try {
      await alertsAPI.updateAlert(alert.id, { enabled: !alert.enabled });
      fetchData();
    } catch { toast.error('Update failed'); }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this rule?')) return;
    try { await alertsAPI.deleteAlert(id); toast.success('Deleted'); fetchData(); }
    catch { toast.error('Delete failed'); }
  };

  const handleAck = async (id) => {
    try { await alertsAPI.acknowledge(id); toast.success('Acknowledged'); fetchData(); }
    catch { toast.error('Failed'); }
  };

  const activeCount = alerts.filter(a => a.enabled).length;
  const pendingCount = history.filter(h => h.status === 'pending').length;

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">Alert Rules</div>
          <div className="page-subtitle">{activeCount} active · {pendingCount} pending acknowledgment</div>
        </div>
        <button className="btn btn-primary btn-sm" onClick={() => { setEditAlert(null); setShowForm(true); }}>
          + New rule
        </button>
      </div>

      <div className="tabs">
        <button className={`tab-btn${tab === 'rules' ? ' active' : ''}`} onClick={() => setTab('rules')}>
          Rules <span style={{ color: 'var(--text2)', marginLeft: '4px' }}>({alerts.length})</span>
        </button>
        <button className={`tab-btn${tab === 'history' ? ' active' : ''}`} onClick={() => setTab('history')}>
          History <span style={{ color: 'var(--text2)', marginLeft: '4px' }}>({history.length})</span>
        </button>
      </div>

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '48px' }}><span className="spinner" /></div>
      ) : tab === 'rules' ? (
        <div className="card" style={{ padding: 0 }}>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th style={{ paddingLeft: '16px' }}>Rule</th>
                  <th>Pattern</th>
                  <th>Condition</th>
                  <th>Severity</th>
                  <th>Triggers</th>
                  <th>Active</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {alerts.length === 0 ? (
                  <tr><td colSpan={7}><div className="empty-state"><div className="empty-icon">○</div><div className="empty-text">No rules configured</div></div></td></tr>
                ) : alerts.map(a => (
                  <tr key={a.id}>
                    <td style={{ fontWeight: '500', paddingLeft: '16px' }}>{a.name}</td>
                    <td><code style={{ fontSize: '11px', background: 'var(--bg3)', padding: '2px 6px', borderRadius: '4px', color: 'var(--text3)' }}>{a.pattern}</code></td>
                    <td style={{ fontSize: '11px', color: 'var(--text2)' }}>{a.threshold}× in {a.time_window_seconds}s</td>
                    <td><span className={`badge badge-${a.severity}`}>{a.severity}</span></td>
                    <td style={{ fontSize: '11px', color: 'var(--text2)' }}>{a.trigger_count || 0}</td>
                    <td>
                      <label className="toggle">
                        <input type="checkbox" checked={a.enabled} onChange={() => handleToggle(a)} />
                        <span className="toggle-slider" />
                      </label>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button className="btn btn-ghost btn-xs" onClick={() => { setEditAlert(a); setShowForm(true); }}>Edit</button>
                        <button className="btn btn-danger btn-xs" onClick={() => handleDelete(a.id)}>Delete</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="card" style={{ padding: 0 }}>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th style={{ paddingLeft: '16px' }}>Alert</th>
                  <th>Severity</th>
                  <th>Triggered</th>
                  <th>Status</th>
                  <th>Acknowledged by</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {history.length === 0 ? (
                  <tr><td colSpan={6}><div className="empty-state"><div className="empty-icon">○</div><div className="empty-text">No alert history</div></div></td></tr>
                ) : history.map(h => (
                  <tr key={h.id}>
                    <td style={{ fontWeight: '500', paddingLeft: '16px' }}>{h.alert_name}</td>
                    <td><span className={`badge badge-${h.severity}`}>{h.severity}</span></td>
                    <td style={{ fontSize: '11px', color: 'var(--text2)' }}>{format(new Date(h.triggered_at), 'MM/dd HH:mm:ss')}</td>
                    <td><span className={`badge badge-${h.status}`}>{h.status}</span></td>
                    <td style={{ fontSize: '11px', color: 'var(--text2)' }}>{h.acknowledged_by_name || '—'}</td>
                    <td>
                      {h.status === 'pending' && (
                        <button className="btn btn-ghost btn-xs" onClick={() => handleAck(h.id)}>Acknowledge</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showForm && (
        <AlertFormModal
          initial={editAlert}
          onSave={handleSave}
          onClose={() => { setShowForm(false); setEditAlert(null); }}
        />
      )}
    </div>
  );
}
