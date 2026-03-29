import { useState, useEffect, useCallback } from 'react';
import { logsAPI } from '../services/api';
import { format } from 'date-fns';
import toast from 'react-hot-toast';

const LEVELS = ['', 'ERROR', 'WARNING', 'INFO', 'DEBUG'];

function LogDetailModal({ log, onClose }) {
  if (!log) return null;
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <span className="modal-title">Log Entry</span>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '18px' }}>
          <span className={`badge badge-${log.level}`}>{log.level}</span>
          <span style={{ fontSize: '11px', color: 'var(--text2)' }}>{format(new Date(log.timestamp), 'PPpp')}</span>
        </div>

        {[
          ['Service', log.service],
          ['Source IP', log.source_ip || '—'],
          ['Log ID', log.id],
        ].map(([label, val]) => (
          <div key={label} style={{ marginBottom: '12px' }}>
            <div className="form-label">{label}</div>
            <div className="mono" style={{ fontSize: '12px', color: 'var(--text3)' }}>{val}</div>
          </div>
        ))}

        <div style={{ marginBottom: '12px' }}>
          <div className="form-label">Message</div>
          <div style={{
            background: 'var(--bg3)', border: '1px solid var(--border)',
            borderRadius: '7px', padding: '10px 12px',
            fontSize: '12px', fontFamily: 'monospace', wordBreak: 'break-all',
            color: 'var(--text)',
          }}>{log.message}</div>
        </div>

        <div>
          <div className="form-label">Metadata</div>
          <pre className="code-block">{JSON.stringify(log.metadata, null, 2)}</pre>
        </div>
      </div>
    </div>
  );
}

export default function Logs() {
  const [logs, setLogs] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 50, total: 0, pages: 1 });
  const [filters, setFilters] = useState({ level: '', service: '', search: '' });
  const [loading, setLoading] = useState(true);
  const [selectedLog, setSelectedLog] = useState(null);
  const [showIngest, setShowIngest] = useState(false);
  const [ingestForm, setIngestForm] = useState({ level: 'INFO', message: '', service: 'demo-app' });

  const fetchLogs = useCallback(async (page = 1) => {
    setLoading(true);
    try {
      const params = { page, limit: pagination.limit, ...filters };
      Object.keys(params).forEach(k => !params[k] && delete params[k]);
      const { data } = await logsAPI.getLogs(params);
      setLogs(data.data);
      setPagination(data.pagination);
    } catch {
      toast.error('Failed to load logs');
    } finally {
      setLoading(false);
    }
  }, [filters, pagination.limit]);

  useEffect(() => { fetchLogs(1); }, [filters]);

  const handleIngest = async (e) => {
    e.preventDefault();
    try {
      await logsAPI.ingestLog(ingestForm);
      toast.success('Log ingested');
      setShowIngest(false);
      setIngestForm({ level: 'INFO', message: '', service: 'demo-app' });
      fetchLogs(1);
    } catch (err) {
      toast.error(err.response?.data?.error || 'Ingest failed');
    }
  };

  const handleExport = async (fmt) => {
    try {
      const params = { format: fmt, ...filters };
      Object.keys(params).forEach(k => !params[k] && delete params[k]);
      const { data } = await logsAPI.exportLogs(params);
      const url = URL.createObjectURL(new Blob([data]));
      const a = document.createElement('a');
      a.href = url; a.download = `logs.${fmt}`; a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error('Export failed');
    }
  };

  const pages = Math.min(5, pagination.pages);
  const startPage = Math.max(1, pagination.page - 2);

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">Log Explorer</div>
          <div className="page-subtitle">{pagination.total.toLocaleString()} entries</div>
        </div>
        <div className="page-actions">
          <button className="btn btn-secondary btn-sm" onClick={() => handleExport('csv')}>Export CSV</button>
          <button className="btn btn-secondary btn-sm" onClick={() => handleExport('json')}>Export JSON</button>
          <button className="btn btn-primary btn-sm" onClick={() => setShowIngest(true)}>+ Ingest</button>
        </div>
      </div>

      {/* Filters */}
      <div className="filters-bar">
        <input
          className="form-input"
          placeholder="Search messages or services..."
          value={filters.search}
          onChange={e => setFilters(f => ({ ...f, search: e.target.value }))}
        />
        <select
          className="form-select"
          style={{ maxWidth: '140px' }}
          value={filters.level}
          onChange={e => setFilters(f => ({ ...f, level: e.target.value }))}
        >
          {LEVELS.map(l => <option key={l} value={l}>{l || 'All levels'}</option>)}
        </select>
        <input
          className="form-input"
          style={{ maxWidth: '180px' }}
          placeholder="Service name..."
          value={filters.service}
          onChange={e => setFilters(f => ({ ...f, service: e.target.value }))}
        />
        {(filters.level || filters.service || filters.search) && (
          <button className="btn btn-ghost btn-sm" onClick={() => setFilters({ level: '', service: '', search: '' })}>
            Clear filters
          </button>
        )}
      </div>

      <div className="card" style={{ padding: 0 }}>
        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: '48px' }}>
            <span className="spinner" />
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th style={{ paddingLeft: '16px' }}>Timestamp</th>
                  <th>Level</th>
                  <th>Service</th>
                  <th>Message</th>
                  <th>Source IP</th>
                </tr>
              </thead>
              <tbody>
                {logs.length === 0 ? (
                  <tr><td colSpan={5}>
                    <div className="empty-state">
                      <div className="empty-icon">○</div>
                      <div className="empty-text">No logs match your filters</div>
                    </div>
                  </td></tr>
                ) : logs.map(log => (
                  <tr
                    key={log.id}
                    className={`log-row-${log.level}`}
                    style={{ cursor: 'pointer' }}
                    onClick={() => setSelectedLog(log)}
                  >
                    <td className="mono" style={{ fontSize: '11px', color: 'var(--text2)', whiteSpace: 'nowrap', paddingLeft: '16px' }}>
                      {format(new Date(log.timestamp), 'MM/dd HH:mm:ss')}
                    </td>
                    <td><span className={`badge badge-${log.level}`}>{log.level}</span></td>
                    <td style={{ fontSize: '11px', color: 'var(--text2)' }}>{log.service}</td>
                    <td className="mono" style={{ fontSize: '11px', maxWidth: '480px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {log.message}
                    </td>
                    <td style={{ fontSize: '11px', color: 'var(--text2)' }}>{log.source_ip}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div style={{ padding: '0 16px 4px' }}>
          <div className="pagination">
            <span className="page-info">Page {pagination.page} of {pagination.pages}</span>
            <button className="page-btn" disabled={pagination.page <= 1} onClick={() => fetchLogs(pagination.page - 1)}>‹</button>
            {Array.from({ length: pages }, (_, i) => {
              const p = startPage + i;
              if (p > pagination.pages) return null;
              return (
                <button key={p} className={`page-btn${p === pagination.page ? ' active' : ''}`} onClick={() => fetchLogs(p)}>
                  {p}
                </button>
              );
            })}
            <button className="page-btn" disabled={pagination.page >= pagination.pages} onClick={() => fetchLogs(pagination.page + 1)}>›</button>
          </div>
        </div>
      </div>

      <LogDetailModal log={selectedLog} onClose={() => setSelectedLog(null)} />

      {showIngest && (
        <div className="modal-overlay" onClick={() => setShowIngest(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <span className="modal-title">Ingest Test Log</span>
              <button className="modal-close" onClick={() => setShowIngest(false)}>×</button>
            </div>
            <form onSubmit={handleIngest}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div className="form-group">
                  <label className="form-label">Level</label>
                  <select className="form-select" value={ingestForm.level} onChange={e => setIngestForm(f => ({ ...f, level: e.target.value }))}>
                    {['ERROR', 'WARNING', 'INFO', 'DEBUG'].map(l => <option key={l}>{l}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Service</label>
                  <input className="form-input" value={ingestForm.service} onChange={e => setIngestForm(f => ({ ...f, service: e.target.value }))} />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Message</label>
                <textarea className="form-textarea" value={ingestForm.message} onChange={e => setIngestForm(f => ({ ...f, message: e.target.value }))} placeholder="Log message..." required />
              </div>
              <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowIngest(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Ingest</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
