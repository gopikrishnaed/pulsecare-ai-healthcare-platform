import {
  computeAiRiskScore,
  evaluateThresholds,
  generatePeriodicNarrative,
  resolveActiveLimits
} from './aiEngine.js';

/**
 * Record a vital reading, evaluate configurable reference limits,
 * compute AI clinical risk score, and generate alerts if limits are breached.
 */
export function recordVitalReading(db, patientId, payload, recordedAt = null) {
  const patient = db.get('SELECT * FROM users WHERE id = ? AND role = ?', [patientId, 'patient']);
  if (!patient) {
    throw new Error('Patient not found');
  }

  const recentReadings = db.all(
    'SELECT * FROM vital_readings WHERE patient_id = ? ORDER BY recorded_at DESC, id DESC LIMIT 10',
    [patientId]
  );

  const limitsMap = resolveActiveLimits(db, patientId);
  const reading = {
    heart_rate: Number(payload.heart_rate),
    temperature: Number(payload.temperature),
    spo2: Number(payload.spo2),
    bp_systolic: Number(payload.bp_systolic ?? 118),
    bp_diastolic: Number(payload.bp_diastolic ?? 76),
    respiratory_rate: Number(payload.respiratory_rate ?? 16),
    device_id: payload.device_id || 'WEARABLE-SIM-01',
    simulation_profile: payload.simulation_profile || 'manual'
  };

  const { status, breaches } = evaluateThresholds(reading, limitsMap);
  const risk = computeAiRiskScore(reading, recentReadings, breaches);

  const timestampSql = recordedAt || new Date().toISOString().replace('T', ' ').slice(0, 19);

  const insertResult = db.run(
    `INSERT INTO vital_readings (
      patient_id, device_id, heart_rate, temperature, spo2,
      bp_systolic, bp_diastolic, respiratory_rate, simulation_profile,
      status, breached_metrics, ai_risk_score, ai_risk_level, recorded_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      patientId,
      reading.device_id,
      reading.heart_rate,
      reading.temperature,
      reading.spo2,
      reading.bp_systolic,
      reading.bp_diastolic,
      reading.respiratory_rate,
      reading.simulation_profile,
      status,
      JSON.stringify(breaches),
      risk.score,
      risk.level,
      timestampSql
    ]
  );

  const readingId = insertResult.lastInsertRowid;
  const createdAlerts = [];

  for (const breach of breaches) {
    const alertResult = db.run(
      `INSERT INTO alerts (
        patient_id, reading_id, doctor_id, severity, metric,
        metric_value, reference_range, message, acknowledged, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      [
        patientId,
        readingId,
        patient.assigned_doctor_id || null,
        breach.severity,
        breach.metric,
        breach.value,
        breach.expectedRange,
        breach.message,
        timestampSql
      ]
    );

    const createdAlert = db.get('SELECT * FROM alerts WHERE id = ?', [alertResult.lastInsertRowid]);
    createdAlerts.push(createdAlert);
  }

  const savedReading = db.get('SELECT * FROM vital_readings WHERE id = ?', [readingId]);
  return {
    reading: {
      ...savedReading,
      breached_metrics: breaches
    },
    risk,
    alertsCreated: createdAlerts
  };
}

/**
 * Generate and persist a periodic health monitoring report for a patient.
 */
export function createMonitoringReport(db, { patientId, generatedBy, periodLabel, startDate, endDate }) {
  const patient = db.get(
    'SELECT id, full_name, email, age, gender, assigned_doctor_id FROM users WHERE id = ? AND role = ?',
    [patientId, 'patient']
  );
  if (!patient) {
    throw new Error('Patient not found');
  }

  const readings = db.all(
    `SELECT * FROM vital_readings
     WHERE patient_id = ?
       AND date(recorded_at) >= date(?)
       AND date(recorded_at) <= date(?)
     ORDER BY recorded_at DESC, id DESC`,
    [patientId, startDate, endDate]
  );

  const alerts = db.all(
    `SELECT * FROM alerts
     WHERE patient_id = ?
       AND date(created_at) >= date(?)
       AND date(created_at) <= date(?)
     ORDER BY created_at DESC, id DESC`,
    [patientId, startDate, endDate]
  );

  const appointments = db.all(
    `SELECT * FROM appointments
     WHERE patient_id = ?
       AND date(appointment_date) >= date(?)
       AND date(appointment_date) <= date(?)
     ORDER BY appointment_date DESC`,
    [patientId, startDate, endDate]
  );

  const summary = generatePeriodicNarrative(patient, readings, alerts, appointments, periodLabel);

  const result = db.run(
    `INSERT INTO monitoring_reports (
      patient_id, generated_by, period_label, start_date, end_date,
      total_readings, out_of_range_count, critical_count,
      summary_metrics, ai_narrative, ai_recommendations
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      patientId,
      generatedBy,
      periodLabel,
      startDate,
      endDate,
      summary.totalReadings,
      summary.outOfRangeCount,
      summary.criticalCount,
      JSON.stringify(summary.summaryMetrics),
      summary.narrative,
      JSON.stringify(summary.recommendations)
    ]
  );

  const row = db.get(
    `SELECT r.*, p.full_name AS patient_name, u.full_name AS generated_by_name
     FROM monitoring_reports r
     JOIN users p ON r.patient_id = p.id
     JOIN users u ON r.generated_by = u.id
     WHERE r.id = ?`,
    [result.lastInsertRowid]
  );

  return {
    ...row,
    summary_metrics: JSON.parse(row.summary_metrics),
    ai_recommendations: JSON.parse(row.ai_recommendations)
  };
}
