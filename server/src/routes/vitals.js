import express from 'express';
import {
  computeAiRiskScore,
  evaluateThresholds,
  resolveActiveLimits,
  simulateWearableReading
} from '../services/aiEngine.js';
import { recordVitalReading } from '../services/monitoringService.js';

export function createVitalsRouter(db, { requireAuth }) {
  const router = express.Router();

  // Monitoring history (filtered by role, patient, status, date range)
  router.get('/', requireAuth, (req, res) => {
    const { patientId, status, from, to, limit = 50 } = req.query;
    const conditions = [];
    const params = [];

    if (req.user.role === 'patient') {
      conditions.push('v.patient_id = ?');
      params.push(req.user.id);
    } else if (patientId) {
      conditions.push('v.patient_id = ?');
      params.push(Number(patientId));
    }

    if (status && ['normal', 'warning', 'critical'].includes(status)) {
      conditions.push('v.status = ?');
      params.push(status);
    } else if (status === 'out_of_range') {
      conditions.push("v.status IN ('warning', 'critical')");
    }

    if (from) {
      conditions.push('date(v.recorded_at) >= date(?)');
      params.push(from);
    }
    if (to) {
      conditions.push('date(v.recorded_at) <= date(?)');
      params.push(to);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const safeLimit = Math.min(200, Math.max(1, Number(limit) || 50));

    const rows = db.all(
      `SELECT v.*, u.full_name AS patient_name
       FROM vital_readings v
       JOIN users u ON v.patient_id = u.id
       ${whereClause}
       ORDER BY v.recorded_at DESC, v.id DESC
       LIMIT ?`,
      [...params, safeLimit]
    );

    const readings = rows.map((r) => ({
      ...r,
      breached_metrics: JSON.parse(r.breached_metrics || '[]')
    }));

    return res.json({ readings });
  });

  // Latest vitals + active limits + AI risk summary for a patient
  router.get('/latest', requireAuth, (req, res) => {
    let targetPatientId = req.user.role === 'patient' ? req.user.id : Number(req.query.patientId);
    if (!targetPatientId) {
      const firstPatient = db.get("SELECT id FROM users WHERE role = 'patient' ORDER BY id ASC LIMIT 1");
      targetPatientId = firstPatient ? firstPatient.id : null;
    }

    if (!targetPatientId) {
      return res.json({ reading: null, risk: null, limits: [] });
    }

    const patient = db.get(
      'SELECT id, full_name, email, age, gender, assigned_doctor_id FROM users WHERE id = ? AND role = ?',
      [targetPatientId, 'patient']
    );
    if (!patient) {
      return res.status(404).json({ error: 'Patient not found' });
    }

    const recent = db.all(
      'SELECT * FROM vital_readings WHERE patient_id = ? ORDER BY recorded_at DESC, id DESC LIMIT 20',
      [targetPatientId]
    );

    const limitsMap = resolveActiveLimits(db, targetPatientId);
    const limits = Array.from(limitsMap.values());

    if (recent.length === 0) {
      return res.json({ patient, reading: null, recent: [], risk: null, limits });
    }

    const latest = recent[0];
    const { breaches } = evaluateThresholds(latest, limitsMap);
    const risk = computeAiRiskScore(latest, recent.slice(1), breaches);

    return res.json({
      patient,
      reading: {
        ...latest,
        breached_metrics: JSON.parse(latest.breached_metrics || '[]')
      },
      recent: recent
        .map((r) => ({ ...r, breached_metrics: JSON.parse(r.breached_metrics || '[]') }))
        .reverse(),
      risk,
      limits
    });
  });

  // Submit manual vital reading
  router.post('/', requireAuth, (req, res) => {
    const { patient_id, heart_rate, temperature, spo2, bp_systolic, bp_diastolic, respiratory_rate, device_id } =
      req.body || {};

    const targetPatientId =
      req.user.role === 'patient' ? req.user.id : Number(patient_id);

    if (!targetPatientId || heart_rate === undefined || temperature === undefined || spo2 === undefined) {
      return res.status(400).json({
        error: 'Patient, heart_rate, temperature, and spo2 are required'
      });
    }

    try {
      const result = recordVitalReading(db, targetPatientId, {
        heart_rate,
        temperature,
        spo2,
        bp_systolic,
        bp_diastolic,
        respiratory_rate,
        device_id: device_id || 'MANUAL-ENTRY',
        simulation_profile: 'manual'
      });
      return res.status(201).json(result);
    } catch (err) {
      return res.status(404).json({ error: err.message });
    }
  });

  // Simulate wearable reading for a patient
  router.post('/simulate', requireAuth, (req, res) => {
    const { patient_id, profile = 'normal', device_id } = req.body || {};
    let targetPatientId =
      req.user.role === 'patient' ? req.user.id : Number(patient_id);

    if (!targetPatientId && req.user.role !== 'patient') {
      const firstPatient = db.get("SELECT id FROM users WHERE role = 'patient' ORDER BY id ASC LIMIT 1");
      targetPatientId = firstPatient ? firstPatient.id : null;
    }

    if (!targetPatientId) {
      return res.status(400).json({ error: 'Target patient_id is required' });
    }

    const previous = db.get(
      'SELECT * FROM vital_readings WHERE patient_id = ? ORDER BY recorded_at DESC, id DESC LIMIT 1',
      [targetPatientId]
    );

    const simulated = simulateWearableReading(profile, previous);

    try {
      const result = recordVitalReading(db, targetPatientId, {
        ...simulated,
        device_id: device_id || previous?.device_id || 'WEARABLE-SIM-01'
      });
      return res.status(201).json(result);
    } catch (err) {
      return res.status(404).json({ error: err.message });
    }
  });

  return router;
}
