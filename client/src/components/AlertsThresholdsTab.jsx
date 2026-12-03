import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCheck, RotateCcw, Save, Sliders } from 'lucide-react';
import { api } from '../api/client.js';

export default function AlertsThresholdsTab({
  user,
  patients,
  alerts,
  onReloadAlerts,
  onNotify
}) {
  const [ackFilter, setAckFilter] = useState('all');
  const [sevFilter, setSevFilter] = useState('all');
  const [scopePatientId, setScopePatientId] = useState('');
  const [limits, setLimits] = useState([]);
  const [busy, setBusy] = useState(false);

  const canEditThresholds = user.role === 'doctor' || user.role === 'admin';

  async function loadThresholds(pid = scopePatientId) {
    try {
      const data = await api.getThresholds(pid || undefined);
      setLimits(data.limits || []);
    } catch (err) {
      onNotify('error', err.message);
    }
  }

  useEffect(() => {
    loadThresholds(scopePatientId);
  }, [scopePatientId]);

  const filteredAlerts = alerts.filter((a) => {
    if (ackFilter === 'open' && a.acknowledged) return false;
    if (ackFilter === 'acknowledged' && !a.acknowledged) return false;
    if (sevFilter !== 'all' && a.severity !== sevFilter) return false;
    return true;
  });

  async function handleAcknowledge(alertItem) {
    setBusy(true);
    try {
      await api.acknowledgeAlert(alertItem.id, `Reviewed by ${user.full_name}; patient monitoring continues.`);
      await onReloadAlerts();
      onNotify('success', `Alert #${alertItem.id} acknowledged.`);
    } catch (err) {
      onNotify('error', err.message);
    } finally {
      setBusy(false);
    }
  }

  function handleLimitChange(index, field, value) {
    setLimits((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, [field]: value } : item))
    );
  }

  async function handleSaveLimits(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.updateThresholds({
        patient_id: scopePatientId ? Number(scopePatientId) : null,
        limits
      });
      await loadThresholds(scopePatientId);
      onNotify('success', 'Reference threshold limits saved and applied to future readings.');
    } catch (err) {
      onNotify('error', err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleResetOverrides() {
    if (!scopePatientId) return;
    setBusy(true);
    try {
      await api.resetPatientThresholds(Number(scopePatientId));
      await loadThresholds(scopePatientId);
      onNotify('success', 'Patient reference limits reset to global clinical defaults.');
    } catch (err) {
      onNotify('error', err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {/* Alerts Queue */}
      <div className="card">
        <div className="card-header" style={{ flexWrap: 'wrap' }}>
          <div>
            <h3 className="card-title">
              <AlertTriangle size={18} color="#dc2626" />
              Healthcare Professional Alerts Console
            </h3>
            <p className="card-sub">
              Automatic alerts generated when simulated or manual readings cross configured reference limits
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <div className="pill-bar">
              {[
                { id: 'all', label: 'All' },
                { id: 'open', label: 'Unacknowledged' },
                { id: 'acknowledged', label: 'Acknowledged' }
              ].map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`pill-btn ${ackFilter === p.id ? 'active' : ''}`}
                  onClick={() => setAckFilter(p.id)}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="pill-bar">
              {['all', 'critical', 'warning'].map((sev) => (
                <button
                  key={sev}
                  type="button"
                  className={`pill-btn ${sevFilter === sev ? 'active' : ''}`}
                  onClick={() => setSevFilter(sev)}
                >
                  {sev}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="table-wrap" style={{ maxHeight: 420, overflowY: 'auto' }}>
          <table>
            <thead>
              <tr>
                <th>Time</th>
                <th>Patient</th>
                <th>Severity</th>
                <th>Breach Details</th>
                <th>Reference Range</th>
                <th>Status</th>
                <th>Clinician Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredAlerts.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 24 }}>
                    No alerts match current filters.
                  </td>
                </tr>
              ) : (
                filteredAlerts.map((item) => (
                  <tr key={item.id} className={!item.acknowledged ? `row-${item.severity}` : ''}>
                    <td style={{ whiteSpace: 'nowrap' }}>{item.created_at}</td>
                    <td>
                      <strong>{item.patient_name}</strong>
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                        {item.assigned_doctor_name || 'Unassigned'}
                      </div>
                    </td>
                    <td>
                      <span className={`badge badge-${item.severity}`}>{item.severity}</span>
                    </td>
                    <td>
                      <div>{item.message}</div>
                      {item.acknowledged_by_name && (
                        <div style={{ fontSize: '0.76rem', color: '#15803d', marginTop: 3 }}>
                          Ack by {item.acknowledged_by_name}: {item.resolution_note}
                        </div>
                      )}
                    </td>
                    <td>{item.reference_range}</td>
                    <td>
                      <span className={`badge ${item.acknowledged ? 'badge-completed' : 'badge-warning'}`}>
                        {item.acknowledged ? 'Acknowledged' : 'Open'}
                      </span>
                    </td>
                    <td>
                      {item.acknowledged ? (
                        <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Resolved</span>
                      ) : canEditThresholds ? (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => handleAcknowledge(item)}
                          disabled={busy}
                        >
                          <CheckCheck size={14} />
                          Acknowledge
                        </button>
                      ) : (
                        <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Clinician Review Pending</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Configurable Reference Limits */}
      <div className="card">
        <div className="card-header" style={{ flexWrap: 'wrap' }}>
          <div>
            <h3 className="card-title">
              <Sliders size={18} color="#0d9488" />
              Configurable Clinical Reference Limits
            </h3>
            <p className="card-sub">
              {canEditThresholds
                ? 'Configure normal and critical threshold bounds globally or per patient'
                : 'Read-only view of your active clinical threshold bounds (editable by Doctors/Admins)'}
            </p>
          </div>

          {canEditThresholds && (
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <select
                value={scopePatientId}
                onChange={(e) => setScopePatientId(e.target.value)}
                style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border-strong)', fontSize: '0.85rem' }}
              >
                <option value="">Global Default Thresholds</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    Patient Override: {p.full_name}
                  </option>
                ))}
              </select>
              {scopePatientId && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleResetOverrides} disabled={busy}>
                  <RotateCcw size={14} />
                  Reset to Global
                </button>
              )}
            </div>
          )}
        </div>

        <form onSubmit={handleSaveLimits}>
          <div className="table-wrap" style={{ maxHeight: 420, overflowY: 'auto' }}>
            <table>
              <thead>
                <tr>
                  <th>Vital Metric</th>
                  <th>Unit</th>
                  <th>Min Critical</th>
                  <th>Min Normal</th>
                  <th>Max Normal</th>
                  <th>Max Critical</th>
                  <th>Scope</th>
                </tr>
              </thead>
              <tbody>
                {limits.map((l, idx) => (
                  <tr key={l.metric}>
                    <td><strong>{l.label}</strong></td>
                    <td>{l.unit}</td>
                    {['min_critical', 'min_normal', 'max_normal', 'max_critical'].map((field) => (
                      <td key={field}>
                        <input
                          type="number"
                          step={l.metric === 'temperature' ? '0.1' : '1'}
                          disabled={!canEditThresholds}
                          value={l[field]}
                          onChange={(e) => handleLimitChange(idx, field, e.target.value)}
                          style={{
                            width: 90,
                            padding: '6px 8px',
                            borderRadius: 6,
                            border: '1px solid var(--border-strong)'
                          }}
                        />
                      </td>
                    ))}
                    <td>
                      <span className={`badge ${l.scope === 'patient' ? 'badge-ai' : 'badge-info'}`}>
                        {l.scope || 'global'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {canEditThresholds && (
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 14 }}>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                <Save size={15} />
                Save Reference Limits
              </button>
            </div>
          )}
        </form>
      </div>
    </>
  );
}
