import React from 'react';
import {
  Activity,
  AlertTriangle,
  Calendar,
  FileText,
  HeartPulse,
  Shield,
  Users
} from 'lucide-react';

export default function OverviewTab({ user, summary, alerts, appointments, latestVitals, onNavigate }) {
  const m = summary?.metrics || {};
  const recentAlerts = alerts.slice(0, 5);
  const upcomingAppts = appointments.filter((a) => a.status === 'scheduled').slice(0, 5);

  return (
    <>
      {/* Role KPI Row */}
      <div className="grid-4">
        <div className="kpi-card">
          <div className="kpi-top">
            <span>{user.role === 'patient' ? 'Scheduled Visits' : 'Active Patients'}</span>
            {user.role === 'patient' ? <Calendar size={17} color="#2563eb" /> : <Users size={17} color="#0d9488" />}
          </div>
          <div className="kpi-value">
            {user.role === 'patient' ? m.scheduledAppointments ?? 0 : m.patientsCount ?? 0}
          </div>
          <div className="kpi-meta">
            {user.role === 'patient'
              ? `${m.totalAppointments ?? 0} total appointments logged`
              : `${m.doctorsCount ?? 0} registered healthcare professionals`}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>Open Clinical Alerts</span>
            <AlertTriangle size={17} color={m.openAlerts > 0 ? '#dc2626' : '#16a34a'} />
          </div>
          <div className="kpi-value" style={{ color: m.openAlerts > 0 ? 'var(--red)' : 'var(--green)' }}>
            {m.openAlerts ?? 0}
          </div>
          <div className="kpi-meta">{m.criticalAlerts ?? 0} critical threshold breaches</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>Wearable Readings</span>
            <HeartPulse size={17} color="#0d9488" />
          </div>
          <div className="kpi-value">{m.totalReadings ?? 0}</div>
          <div className="kpi-meta">Continuous telemetry & threshold evaluation</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>Health Reports</span>
            <FileText size={17} color="#7c3aed" />
          </div>
          <div className="kpi-value">{m.reportsCount ?? 0}</div>
          <div className="kpi-meta">{m.scheduledAppointments ?? 0} upcoming scheduled visits</div>
        </div>
      </div>

      {/* Live Vitals Banner + AI Summary */}
      {latestVitals?.reading && (
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">
                <Activity size={18} color="#0d9488" />
                Live Telemetry Snapshot — {latestVitals.patient?.full_name}
              </h3>
              <p className="card-sub">
                Device: {latestVitals.reading.device_id} · Last updated: {latestVitals.reading.recorded_at}
              </p>
            </div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <span className={`badge badge-${latestVitals.reading.status}`}>{latestVitals.reading.status}</span>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate('monitoring')}>
                Open Live Monitor
              </button>
            </div>
          </div>

          <div className="grid-4">
            <div style={{ background: 'var(--bg-subtle)', borderRadius: 10, padding: '12px 14px' }}>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Heart Rate</div>
              <div style={{ fontSize: '1.45rem', fontWeight: 800 }}>{latestVitals.reading.heart_rate} bpm</div>
            </div>
            <div style={{ background: 'var(--bg-subtle)', borderRadius: 10, padding: '12px 14px' }}>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Temperature</div>
              <div style={{ fontSize: '1.45rem', fontWeight: 800 }}>{latestVitals.reading.temperature} °C</div>
            </div>
            <div style={{ background: 'var(--bg-subtle)', borderRadius: 10, padding: '12px 14px' }}>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Oxygen Saturation</div>
              <div style={{ fontSize: '1.45rem', fontWeight: 800 }}>{latestVitals.reading.spo2}%</div>
            </div>
            <div style={{ background: 'var(--bg-subtle)', borderRadius: 10, padding: '12px 14px' }}>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>AI Risk Score</div>
              <div style={{ fontSize: '1.45rem', fontWeight: 800 }}>
                {latestVitals.risk?.score ?? 0}/100{' '}
                <span className={`badge badge-${(latestVitals.risk?.level || 'low').toLowerCase()}`}>
                  {latestVitals.risk?.level || 'Low'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="grid-2">
        {/* Recent Alerts */}
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Recent Threshold Alerts</h3>
              <p className="card-sub">Out-of-range wearable telemetry events</p>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('alerts')}>
              View All Alerts
            </button>
          </div>
          {recentAlerts.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>No alerts recorded.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {recentAlerts.map((a) => (
                <div
                  key={a.id}
                  style={{
                    border: '1px solid var(--border)',
                    borderRadius: 9,
                    padding: '10px 12px',
                    background: a.acknowledged ? 'var(--bg-subtle)' : a.severity === 'critical' ? '#fef2f2' : '#fffbeb'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                    <strong style={{ fontSize: '0.86rem' }}>{a.patient_name}</strong>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <span className={`badge badge-${a.severity}`}>{a.severity}</span>
                      <span className={`badge ${a.acknowledged ? 'badge-completed' : 'badge-warning'}`}>
                        {a.acknowledged ? 'Acknowledged' : 'Pending'}
                      </span>
                    </div>
                  </div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>{a.message}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Upcoming Appointments */}
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Upcoming Appointments</h3>
              <p className="card-sub">AI-triaged clinical consultations</p>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('appointments')}>
              Manage Schedule
            </button>
          </div>
          {upcomingAppts.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>No upcoming scheduled appointments.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {upcomingAppts.map((appt) => (
                <div
                  key={appt.id}
                  style={{
                    border: '1px solid var(--border)',
                    borderRadius: 9,
                    padding: '10px 12px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.87rem' }}>
                      {user.role === 'patient' ? appt.doctor_name : appt.patient_name}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      {appt.appointment_date} · {appt.time_slot} · {appt.reason}
                    </div>
                  </div>
                  <span className={`badge badge-${appt.ai_triage_level.toLowerCase()}`}>{appt.ai_triage_level}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Admin System Audit Log */}
      {user.role === 'admin' && summary?.auditLogs?.length > 0 && (
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">
                <Shield size={17} color="#7c3aed" />
                Administrator Audit & Compliance Trail
              </h3>
              <p className="card-sub">Recent clinical, RBAC, and threshold governance actions</p>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Actor</th>
                  <th>Role</th>
                  <th>Action</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {summary.auditLogs.slice(0, 8).map((log) => (
                  <tr key={log.id}>
                    <td>{log.created_at}</td>
                    <td>{log.actor_name || 'System'}</td>
                    <td>{log.actor_role ? <span className={`badge badge-${log.actor_role}`}>{log.actor_role}</span> : '-'}</td>
                    <td><code>{log.action}</code></td>
                    <td>{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
