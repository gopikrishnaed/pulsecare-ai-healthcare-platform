import React, { useEffect, useState } from 'react';
import { Cpu, Download, FileBarChart, FileText, Printer } from 'lucide-react';
import { api } from '../api/client.js';

export default function HistoryReportsTab({
  user,
  patients,
  selectedPatientId,
  onSelectPatient,
  onNotify
}) {
  const [history, setHistory] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [reports, setReports] = useState([]);
  const [activeReport, setActiveReport] = useState(null);
  const [period, setPeriod] = useState('weekly');
  const [busy, setBusy] = useState(false);

  const targetPatientId = user.role === 'patient' ? user.id : selectedPatientId;

  async function loadHistoryAndReports() {
    try {
      const [histRes, repRes] = await Promise.all([
        api.getVitalsHistory({
          patientId: user.role === 'patient' ? undefined : targetPatientId || '',
          status: statusFilter === 'all' ? '' : statusFilter,
          limit: 60
        }),
        api.getReports(user.role === 'patient' ? undefined : targetPatientId)
      ]);
      setHistory(histRes.readings || []);
      const repList = repRes.reports || [];
      setReports(repList);
      if (repList.length > 0 && (!activeReport || !repList.some((r) => r.id === activeReport.id))) {
        setActiveReport(repList[0]);
      }
    } catch (err) {
      onNotify('error', err.message);
    }
  }

  useEffect(() => {
    loadHistoryAndReports();
  }, [targetPatientId, statusFilter]);

  async function handleGenerateReport() {
    if (!targetPatientId) {
      onNotify('error', 'Select a patient first.');
      return;
    }
    setBusy(true);
    try {
      const data = await api.generateReport({
        patient_id: targetPatientId,
        period
      });
      await loadHistoryAndReports();
      setActiveReport(data.report);
      onNotify('success', `Generated ${data.report.period_label} monitoring report.`);
    } catch (err) {
      onNotify('error', err.message);
    } finally {
      setBusy(false);
    }
  }

  function exportCsv() {
    const headers = ['RecordedAt', 'Patient', 'Device', 'Profile', 'HeartRate', 'Temperature', 'SpO2', 'BPSystolic', 'BPDiastolic', 'AIRiskScore', 'Status'];
    const rows = history.map((r) => [
      r.recorded_at,
      `"${r.patient_name || ''}"`,
      r.device_id,
      r.simulation_profile,
      r.heart_rate,
      r.temperature,
      r.spo2,
      r.bp_systolic,
      r.bp_diastolic,
      r.ai_risk_score,
      r.status
    ]);
    const csv = [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `pulsecare-monitoring-history.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function downloadReportJson(report) {
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `pulsecare-report-${report.id}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      {/* Periodic Health Monitoring Reports */}
      <div className="card">
        <div className="card-header" style={{ flexWrap: 'wrap' }}>
          <div>
            <h3 className="card-title">
              <FileBarChart size={18} color="#7c3aed" />
              Periodic Health Monitoring Reports
            </h3>
            <p className="card-sub">
              Automated daily, weekly, and monthly clinical summaries with AI narrative analysis
            </p>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }} className="no-print">
            {user.role !== 'patient' && (
              <select
                value={selectedPatientId || ''}
                onChange={(e) => onSelectPatient(Number(e.target.value))}
                style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border-strong)', fontSize: '0.85rem' }}
              >
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name}
                  </option>
                ))}
              </select>
            )}

            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
              style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border-strong)', fontSize: '0.85rem' }}
            >
              <option value="daily">Daily (Last 24h)</option>
              <option value="weekly">Weekly (Last 7 Days)</option>
              <option value="monthly">Monthly (Last 30 Days)</option>
            </select>

            <button type="button" className="btn btn-ai" onClick={handleGenerateReport} disabled={busy}>
              <Cpu size={15} />
              Generate AI Health Report
            </button>
          </div>
        </div>

        <div className="grid-2-1">
          {/* Active Report Viewer */}
          <div>
            {activeReport ? (
              <div style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 18, background: 'var(--bg-subtle)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 14 }}>
                  <div>
                    <span className="badge badge-ai" style={{ marginBottom: 6 }}>
                      {activeReport.period_label}
                    </span>
                    <h4 style={{ margin: '4px 0 2px', fontSize: '1.08rem' }}>
                      Clinical Telemetry Report — {activeReport.patient_name}
                    </h4>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      Window: {activeReport.start_date} to {activeReport.end_date} · Generated by {activeReport.generated_by_name}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }} className="no-print">
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => window.print()}>
                      <Printer size={14} />
                      Print
                    </button>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => downloadReportJson(activeReport)}>
                      <Download size={14} />
                      JSON
                    </button>
                  </div>
                </div>

                <div className="grid-4" style={{ marginBottom: 14 }}>
                  <div style={{ background: '#fff', padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)' }}>
                    <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>Total Readings</div>
                    <div style={{ fontSize: '1.2rem', fontWeight: 800 }}>{activeReport.total_readings}</div>
                  </div>
                  <div style={{ background: '#fff', padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)' }}>
                    <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>Stability Index</div>
                    <div style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--green)' }}>
                      {activeReport.summary_metrics?.stabilityPct ?? 100}%
                    </div>
                  </div>
                  <div style={{ background: '#fff', padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)' }}>
                    <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>Out-of-Range</div>
                    <div style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--amber)' }}>
                      {activeReport.out_of_range_count}
                    </div>
                  </div>
                  <div style={{ background: '#fff', padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)' }}>
                    <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>Critical Events</div>
                    <div style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--red)' }}>
                      {activeReport.critical_count}
                    </div>
                  </div>
                </div>

                {activeReport.summary_metrics?.heart_rate && (
                  <div className="grid-3" style={{ marginBottom: 14 }}>
                    <div style={{ background: '#fff', padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', fontSize: '0.82rem' }}>
                      <strong>Heart Rate (bpm)</strong>
                      <div>Avg: {activeReport.summary_metrics.heart_rate.avg} · Min: {activeReport.summary_metrics.heart_rate.min} · Max: {activeReport.summary_metrics.heart_rate.max}</div>
                    </div>
                    <div style={{ background: '#fff', padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', fontSize: '0.82rem' }}>
                      <strong>Temperature (°C)</strong>
                      <div>Avg: {activeReport.summary_metrics.temperature.avg} · Min: {activeReport.summary_metrics.temperature.min} · Max: {activeReport.summary_metrics.temperature.max}</div>
                    </div>
                    <div style={{ background: '#fff', padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', fontSize: '0.82rem' }}>
                      <strong>SpO2 (%)</strong>
                      <div>Avg: {activeReport.summary_metrics.spo2.avg} · Min: {activeReport.summary_metrics.spo2.min} · Max: {activeReport.summary_metrics.spo2.max}</div>
                    </div>
                  </div>
                )}

                <div className="ai-panel" style={{ background: '#ffffff' }}>
                  <div style={{ fontWeight: 700, fontSize: '0.86rem', marginBottom: 6 }}>AI Clinical Narrative</div>
                  <p style={{ margin: '0 0 10px', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                    {activeReport.ai_narrative}
                  </p>
                  <div style={{ fontWeight: 700, fontSize: '0.83rem', marginBottom: 4 }}>Recommendations</div>
                  <ul style={{ margin: 0, paddingLeft: 18, fontSize: '0.83rem', color: 'var(--text-secondary)' }}>
                    {(activeReport.ai_recommendations || []).map((rec, idx) => (
                      <li key={idx}>{rec}</li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : (
              <p style={{ color: 'var(--text-muted)' }}>No periodic report selected. Click Generate AI Health Report.</p>
            )}
          </div>

          {/* Saved Reports History List */}
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.86rem', marginBottom: 10 }}>Generated Reports Archive</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 360, overflowY: 'auto' }}>
              {reports.map((rep) => (
                <button
                  key={rep.id}
                  type="button"
                  onClick={() => setActiveReport(rep)}
                  style={{
                    textAlign: 'left',
                    border: activeReport?.id === rep.id ? '1.5px solid var(--accent)' : '1px solid var(--border)',
                    background: activeReport?.id === rep.id ? 'rgba(13, 148, 136, 0.06)' : '#ffffff',
                    borderRadius: 10,
                    padding: '10px 12px',
                    cursor: 'pointer'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: '0.86rem', color: 'var(--text-primary)' }}>
                      <FileText size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                      {rep.period_label}
                    </strong>
                    <span className="badge badge-info">{rep.total_readings} pts</span>
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 4 }}>
                    {rep.patient_name} · {rep.start_date} → {rep.end_date}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Patient Monitoring History Table */}
      <div className="card">
        <div className="card-header" style={{ flexWrap: 'wrap' }}>
          <div>
            <h3 className="card-title">Patient Monitoring History</h3>
            <p className="card-sub">Full audit trail of recorded wearable telemetry readings and threshold status</p>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }} className="no-print">
            <div className="pill-bar">
              {[
                { id: 'all', label: 'All Readings' },
                { id: 'out_of_range', label: 'Out-of-Range Only' },
                { id: 'critical', label: 'Critical Only' },
                { id: 'normal', label: 'Normal' }
              ].map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`pill-btn ${statusFilter === p.id ? 'active' : ''}`}
                  onClick={() => setStatusFilter(p.id)}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={exportCsv}>
              <Download size={14} />
              Export CSV
            </button>
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>Patient</th>
                <th>Device / Profile</th>
                <th>HR (bpm)</th>
                <th>Temp (°C)</th>
                <th>SpO2 (%)</th>
                <th>BP (mmHg)</th>
                <th>AI Risk</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {history.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 24 }}>
                    No monitoring readings match the selected filters.
                  </td>
                </tr>
              ) : (
                history.map((r) => (
                  <tr key={r.id} className={r.status !== 'normal' ? `row-${r.status}` : ''}>
                    <td style={{ whiteSpace: 'nowrap' }}>{r.recorded_at}</td>
                    <td><strong>{r.patient_name}</strong></td>
                    <td>
                      <div>{r.device_id}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{r.simulation_profile}</div>
                    </td>
                    <td><strong>{r.heart_rate}</strong></td>
                    <td><strong>{r.temperature}</strong></td>
                    <td><strong>{r.spo2}%</strong></td>
                    <td>{r.bp_systolic}/{r.bp_diastolic}</td>
                    <td>
                      <span className={`badge badge-${r.ai_risk_level.toLowerCase()}`}>
                        {r.ai_risk_score} ({r.ai_risk_level})
                      </span>
                    </td>
                    <td>
                      <span className={`badge badge-${r.status}`}>{r.status}</span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
