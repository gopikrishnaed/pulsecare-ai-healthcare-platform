import React, { useEffect, useState } from 'react';
import { Activity, Cpu, HeartPulse, Play, Pause, PlusCircle, Thermometer, Wind } from 'lucide-react';
import { api } from '../api/client.js';
import VitalsChart from './VitalsChart.jsx';

const SIM_PROFILES = [
  { id: 'normal', label: 'Normal Baseline' },
  { id: 'tachycardia', label: 'Tachycardia Spike' },
  { id: 'fever', label: 'Fever Episode' },
  { id: 'hypoxia', label: 'Hypoxia / Low SpO2' },
  { id: 'hypertensive', label: 'Hypertensive Surge' },
  { id: 'random', label: 'Random Fluctuation' }
];

export default function MonitoringTab({
  user,
  patients,
  selectedPatientId,
  onSelectPatient,
  latestVitals,
  onDataUpdated,
  onNotify
}) {
  const [profile, setProfile] = useState('normal');
  const [activeMetric, setActiveMetric] = useState('heart_rate');
  const [autoStream, setAutoStream] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const [manual, setManual] = useState({
    heart_rate: 76,
    temperature: 36.8,
    spo2: 98,
    bp_systolic: 120,
    bp_diastolic: 78
  });

  const targetPatientId = user.role === 'patient' ? user.id : selectedPatientId;

  useEffect(() => {
    if (!autoStream || !targetPatientId) return undefined;
    const timer = setInterval(async () => {
      try {
        await api.simulateVital({ patient_id: targetPatientId, profile });
        await onDataUpdated(targetPatientId);
      } catch (err) {
        onNotify('error', err.message);
        setAutoStream(false);
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [autoStream, targetPatientId, profile]);

  async function handleSimulate(chosenProfile = profile) {
    if (!targetPatientId) return;
    setBusy(true);
    try {
      const res = await api.simulateVital({ patient_id: targetPatientId, profile: chosenProfile });
      await onDataUpdated(targetPatientId);
      if (res.alertsCreated?.length > 0) {
        onNotify(
          'error',
          `Simulated ${chosenProfile} reading breached limits: ${res.alertsCreated.length} clinical alert(s) generated!`
        );
      } else {
        onNotify('success', `Simulated ${chosenProfile} reading recorded within reference limits.`);
      }
    } catch (err) {
      onNotify('error', err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleManualSubmit(e) {
    e.preventDefault();
    if (!targetPatientId) return;
    setBusy(true);
    try {
      const res = await api.submitManualVital({
        patient_id: targetPatientId,
        ...manual
      });
      await onDataUpdated(targetPatientId);
      setShowManual(false);
      if (res.alertsCreated?.length > 0) {
        onNotify('error', `Reading recorded — ${res.alertsCreated.length} threshold alert(s) triggered!`);
      } else {
        onNotify('success', 'Manual vital reading recorded cleanly.');
      }
    } catch (err) {
      onNotify('error', err.message);
    } finally {
      setBusy(false);
    }
  }

  const reading = latestVitals?.reading;
  const risk = latestVitals?.risk;
  const limits = latestVitals?.limits || [];
  const limitMap = Object.fromEntries(limits.map((l) => [l.metric, l]));

  const metricBreached = (metric) =>
    reading?.breached_metrics?.find((b) => b.metric === metric)?.severity || 'normal';

  const riskColor =
    risk?.level === 'Critical'
      ? '#dc2626'
      : risk?.level === 'High'
        ? '#ea580c'
        : risk?.level === 'Moderate'
          ? '#d97706'
          : '#16a34a';

  return (
    <>
      {/* Simulator Control Bar */}
      <div className="card">
        <div className="card-header" style={{ marginBottom: 12 }}>
          <div>
            <h3 className="card-title">
              <Activity size={18} color="#0d9488" />
              Wearable Device Telemetry Simulator
            </h3>
            <p className="card-sub">
              Simulate continuous wearable readings or inject anomaly scenarios to test reference limit alerts
            </p>
          </div>
          {user.role !== 'patient' && (
            <div style={{ minWidth: 220 }}>
              <select
                value={selectedPatientId || ''}
                onChange={(e) => onSelectPatient(Number(e.target.value))}
                style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border-strong)' }}
              >
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name} ({p.age || '--'}y)
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <select
              value={profile}
              onChange={(e) => setProfile(e.target.value)}
              style={{ padding: '8px 11px', borderRadius: 8, border: '1px solid var(--border-strong)', fontSize: '0.86rem' }}
            >
              {SIM_PROFILES.map((p) => (
                <option key={p.id} value={p.id}>
                  Profile: {p.label}
                </option>
              ))}
            </select>

            <button type="button" className="btn btn-primary" onClick={() => handleSimulate(profile)} disabled={busy}>
              <PlusCircle size={15} />
              Simulate Reading
            </button>

            <button
              type="button"
              className={`btn ${autoStream ? 'btn-danger' : 'btn-secondary'}`}
              onClick={() => setAutoStream((prev) => !prev)}
            >
              {autoStream ? <Pause size={15} /> : <Play size={15} />}
              {autoStream ? 'Stop Auto-Stream (5s)' : 'Start Auto-Stream'}
            </button>
          </div>

          <button type="button" className="btn btn-secondary" onClick={() => setShowManual((s) => !s)}>
            {showManual ? 'Hide Manual Entry' : 'Manual Custom Reading'}
          </button>
        </div>

        {showManual && (
          <form onSubmit={handleManualSubmit} style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 10 }}>
              <div className="field" style={{ marginBottom: 0 }}>
                <label>Heart Rate (bpm)</label>
                <input
                  type="number"
                  required
                  value={manual.heart_rate}
                  onChange={(e) => setManual({ ...manual, heart_rate: Number(e.target.value) })}
                />
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label>Temp (°C)</label>
                <input
                  type="number"
                  step="0.1"
                  required
                  value={manual.temperature}
                  onChange={(e) => setManual({ ...manual, temperature: Number(e.target.value) })}
                />
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label>SpO2 (%)</label>
                <input
                  type="number"
                  step="0.1"
                  required
                  value={manual.spo2}
                  onChange={(e) => setManual({ ...manual, spo2: Number(e.target.value) })}
                />
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label>BP Systolic</label>
                <input
                  type="number"
                  required
                  value={manual.bp_systolic}
                  onChange={(e) => setManual({ ...manual, bp_systolic: Number(e.target.value) })}
                />
              </div>
              <div className="field" style={{ marginBottom: 0 }}>
                <label>BP Diastolic</label>
                <input
                  type="number"
                  required
                  value={manual.bp_diastolic}
                  onChange={(e) => setManual({ ...manual, bp_diastolic: Number(e.target.value) })}
                />
              </div>
            </div>
            <div style={{ marginTop: 10, display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
                Submit Custom Reading
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Live Vitals KPI Row */}
      {reading && (
        <div className="grid-4">
          <div className="kpi-card">
            <div className="kpi-top">
              <span>Heart Rate</span>
              <HeartPulse size={17} color="#dc2626" />
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
              <span className="kpi-value">{reading.heart_rate} bpm</span>
              <span className={`badge badge-${metricBreached('heart_rate')}`}>{metricBreached('heart_rate')}</span>
            </div>
            <div className="kpi-meta">
              Ref: {limitMap.heart_rate ? `${limitMap.heart_rate.min_normal}–${limitMap.heart_rate.max_normal} bpm` : '60–100 bpm'}
            </div>
          </div>

          <div className="kpi-card">
            <div className="kpi-top">
              <span>Body Temperature</span>
              <Thermometer size={17} color="#d97706" />
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
              <span className="kpi-value">{reading.temperature} °C</span>
              <span className={`badge badge-${metricBreached('temperature')}`}>{metricBreached('temperature')}</span>
            </div>
            <div className="kpi-meta">
              Ref: {limitMap.temperature ? `${limitMap.temperature.min_normal}–${limitMap.temperature.max_normal} °C` : '36.1–37.5 °C'}
            </div>
          </div>

          <div className="kpi-card">
            <div className="kpi-top">
              <span>Oxygen Saturation</span>
              <Wind size={17} color="#0d9488" />
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
              <span className="kpi-value">{reading.spo2}%</span>
              <span className={`badge badge-${metricBreached('spo2')}`}>{metricBreached('spo2')}</span>
            </div>
            <div className="kpi-meta">
              Ref: {limitMap.spo2 ? `${limitMap.spo2.min_normal}–${limitMap.spo2.max_normal}%` : '95–100%'}
            </div>
          </div>

          <div className="kpi-card">
            <div className="kpi-top">
              <span>Blood Pressure</span>
              <Activity size={17} color="#2563eb" />
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
              <span className="kpi-value">
                {reading.bp_systolic}/{reading.bp_diastolic}
              </span>
              <span className={`badge badge-${metricBreached('bp_systolic') !== 'normal' ? metricBreached('bp_systolic') : metricBreached('bp_diastolic')}`}>
                {metricBreached('bp_systolic') !== 'normal' ? metricBreached('bp_systolic') : metricBreached('bp_diastolic')}
              </span>
            </div>
            <div className="kpi-meta">Respiratory Rate: {reading.respiratory_rate} br/min</div>
          </div>
        </div>
      )}

      {/* Telemetry Chart + AI Risk Engine */}
      <div className="grid-2-1">
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Telemetry Trend & Reference Thresholds</h3>
              <p className="card-sub">
                Patient: {latestVitals?.patient?.full_name || 'N/A'} · Device: {reading?.device_id || 'N/A'}
              </p>
            </div>
            <div className="pill-bar">
              {[
                { id: 'heart_rate', label: 'Heart Rate' },
                { id: 'temperature', label: 'Temperature' },
                { id: 'spo2', label: 'SpO2' }
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={`pill-btn ${activeMetric === tab.id ? 'active' : ''}`}
                  onClick={() => setActiveMetric(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <VitalsChart
            readings={latestVitals?.recent || []}
            limits={limits}
            activeMetric={activeMetric}
          />
        </div>

        <div className="ai-panel">
          <div className="card-header">
            <div>
              <h3 className="card-title">
                <Cpu size={18} color="#0d9488" />
                AI Clinical Risk Engine
              </h3>
              <p className="card-sub">Early-warning score & physiological trend assessment</p>
            </div>
            <span className={`badge badge-${(risk?.level || 'low').toLowerCase()}`}>
              {risk?.level || 'Low'} Risk
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
            <span style={{ fontSize: '2.2rem', fontWeight: 800, color: riskColor }}>
              {risk?.score ?? 0}
            </span>
            <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>/ 100 Composite Risk Index</span>
          </div>

          <div className="risk-meter">
            <div
              className="risk-meter-fill"
              style={{ width: `${risk?.score ?? 0}%`, background: riskColor }}
            />
          </div>

          <div style={{ marginTop: 12 }}>
            <div style={{ fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 6 }}>
              Detected Factors
            </div>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
              {(risk?.factors || []).map((f, i) => (
                <li key={i} style={{ marginBottom: 4 }}>{f}</li>
              ))}
            </ul>
          </div>

          <div
            style={{
              marginTop: 14,
              background: '#ffffff',
              border: '1px solid var(--border)',
              borderRadius: 9,
              padding: '10px 12px',
              fontSize: '0.83rem'
            }}
          >
            <strong style={{ display: 'block', marginBottom: 3, color: 'var(--text-primary)' }}>
              AI Recommended Action
            </strong>
            <span style={{ color: 'var(--text-secondary)' }}>{risk?.recommendation}</span>
          </div>
        </div>
      </div>
    </>
  );
}
