import express from 'express';
import { triageAppointment } from '../services/aiEngine.js';

export function createAppointmentsRouter(db, { requireAuth, requireRole }) {
  const router = express.Router();

  // List appointment history (scoped by user role)
  router.get('/', requireAuth, (req, res) => {
    const { status, search } = req.query;
    const conditions = [];
    const params = [];

    if (req.user.role === 'patient') {
      conditions.push('a.patient_id = ?');
      params.push(req.user.id);
    } else if (req.user.role === 'doctor') {
      conditions.push('a.doctor_id = ?');
      params.push(req.user.id);
    }

    if (status && ['scheduled', 'completed', 'cancelled'].includes(status)) {
      conditions.push('a.status = ?');
      params.push(status);
    }

    if (search) {
      const term = `%${String(search).trim()}%`;
      conditions.push('(p.full_name LIKE ? OR d.full_name LIKE ? OR a.reason LIKE ? OR d.specialization LIKE ?)');
      params.push(term, term, term, term);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const appointments = db.all(
      `SELECT a.*,
              p.full_name AS patient_name, p.email AS patient_email, p.age AS patient_age,
              d.full_name AS doctor_name, d.specialization AS doctor_specialization, d.department AS doctor_department
       FROM appointments a
       JOIN users p ON a.patient_id = p.id
       JOIN users d ON a.doctor_id = d.id
       ${whereClause}
       ORDER BY a.appointment_date DESC, a.id DESC`,
      params
    );

    return res.json({ appointments });
  });

  // AI symptom triage & specialist recommendation
  router.post('/ai-triage', requireAuth, (req, res) => {
    const { symptoms = '', patient_id } = req.body || {};
    const targetPatientId =
      req.user.role === 'patient' ? req.user.id : Number(patient_id || req.user.id);

    const latestReading = db.get(
      'SELECT * FROM vital_readings WHERE patient_id = ? ORDER BY recorded_at DESC, id DESC LIMIT 1',
      [targetPatientId]
    );
    const doctors = db.all(
      "SELECT id, full_name, specialization, department, status FROM users WHERE role = 'doctor' AND status = 'active'"
    );

    const triage = triageAppointment(symptoms, latestReading, doctors);
    return res.json({ triage });
  });

  // Book a new appointment
  router.post('/', requireAuth, (req, res) => {
    const {
      patient_id,
      doctor_id,
      appointment_date,
      time_slot,
      reason,
      ai_triage_level,
      ai_recommended_specialty
    } = req.body || {};

    const resolvedPatientId =
      req.user.role === 'patient' ? req.user.id : Number(patient_id);

    if (!resolvedPatientId || !doctor_id || !appointment_date || !time_slot || !reason) {
      return res.status(400).json({
        error: 'Patient, doctor, appointment date, time slot, and reason are required'
      });
    }

    const patient = db.get("SELECT * FROM users WHERE id = ? AND role = 'patient'", [resolvedPatientId]);
    if (!patient) {
      return res.status(404).json({ error: 'Patient account not found' });
    }

    const doctor = db.get("SELECT * FROM users WHERE id = ? AND role = 'doctor' AND status = 'active'", [Number(doctor_id)]);
    if (!doctor) {
      return res.status(404).json({ error: 'Selected healthcare professional not available' });
    }

    const conflict = db.get(
      `SELECT id FROM appointments
       WHERE doctor_id = ? AND appointment_date = ? AND time_slot = ? AND status = 'scheduled'`,
      [doctor.id, appointment_date, time_slot]
    );
    if (conflict) {
      return res.status(409).json({
        error: `Dr. ${doctor.full_name.replace(/^Dr\.\s*/i, '')} already has a scheduled appointment at ${time_slot} on ${appointment_date}`
      });
    }

    const latestReading = db.get(
      'SELECT * FROM vital_readings WHERE patient_id = ? ORDER BY recorded_at DESC, id DESC LIMIT 1',
      [resolvedPatientId]
    );
    const triage = triageAppointment(reason, latestReading, [doctor]);
    const finalTriageLevel = ['Routine', 'Priority', 'Urgent'].includes(ai_triage_level)
      ? ai_triage_level
      : triage.triageLevel;
    const finalSpecialty = ai_recommended_specialty || triage.recommendedSpecialty;

    const result = db.run(
      `INSERT INTO appointments (
        patient_id, doctor_id, appointment_date, time_slot, reason,
        ai_triage_level, ai_recommended_specialty, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'scheduled')`,
      [
        resolvedPatientId,
        doctor.id,
        appointment_date,
        time_slot,
        String(reason).trim(),
        finalTriageLevel,
        finalSpecialty
      ]
    );

    const created = db.get(
      `SELECT a.*,
              p.full_name AS patient_name, p.email AS patient_email,
              d.full_name AS doctor_name, d.specialization AS doctor_specialization
       FROM appointments a
       JOIN users p ON a.patient_id = p.id
       JOIN users d ON a.doctor_id = d.id
       WHERE a.id = ?`,
      [result.lastInsertRowid]
    );

    db.run(
      'INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)',
      [req.user.id, 'APPOINTMENT_BOOKED', `Booked #${created.id} for ${created.patient_name} with ${created.doctor_name}`]
    );

    return res.status(201).json({ appointment: created });
  });

  // Cancel an appointment
  router.patch('/:id/cancel', requireAuth, (req, res) => {
    const appointmentId = Number(req.params.id);
    const { cancellation_reason = 'Cancelled by user' } = req.body || {};
    const appointment = db.get('SELECT * FROM appointments WHERE id = ?', [appointmentId]);
    if (!appointment) {
      return res.status(404).json({ error: 'Appointment not found' });
    }

    const isOwner =
      req.user.role === 'admin' ||
      (req.user.role === 'patient' && appointment.patient_id === req.user.id) ||
      (req.user.role === 'doctor' && appointment.doctor_id === req.user.id);

    if (!isOwner) {
      return res.status(403).json({ error: 'Not authorized to cancel this appointment' });
    }
    if (appointment.status !== 'scheduled') {
      return res.status(400).json({ error: `Cannot cancel an appointment that is already ${appointment.status}` });
    }

    db.run(
      `UPDATE appointments
       SET status = 'cancelled', cancellation_reason = ?, updated_at = datetime('now')
       WHERE id = ?`,
      [String(cancellation_reason).trim(), appointmentId]
    );

    const updated = db.get(
      `SELECT a.*,
              p.full_name AS patient_name,
              d.full_name AS doctor_name, d.specialization AS doctor_specialization
       FROM appointments a
       JOIN users p ON a.patient_id = p.id
       JOIN users d ON a.doctor_id = d.id
       WHERE a.id = ?`,
      [appointmentId]
    );

    db.run(
      'INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)',
      [req.user.id, 'APPOINTMENT_CANCELLED', `Cancelled appointment #${appointmentId}`]
    );

    return res.json({ appointment: updated });
  });

  // Mark appointment completed with clinical notes (doctor or admin)
  router.patch('/:id/complete', requireAuth, requireRole('doctor', 'admin'), (req, res) => {
    const appointmentId = Number(req.params.id);
    const { notes = 'Consultation completed.' } = req.body || {};
    const appointment = db.get('SELECT * FROM appointments WHERE id = ?', [appointmentId]);
    if (!appointment) {
      return res.status(404).json({ error: 'Appointment not found' });
    }
    if (req.user.role === 'doctor' && appointment.doctor_id !== req.user.id) {
      return res.status(403).json({ error: 'Only the assigned doctor or administrator can complete this appointment' });
    }
    if (appointment.status !== 'scheduled') {
      return res.status(400).json({ error: `Appointment is already ${appointment.status}` });
    }

    db.run(
      `UPDATE appointments
       SET status = 'completed', notes = ?, updated_at = datetime('now')
       WHERE id = ?`,
      [String(notes).trim(), appointmentId]
    );

    const updated = db.get(
      `SELECT a.*,
              p.full_name AS patient_name,
              d.full_name AS doctor_name, d.specialization AS doctor_specialization
       FROM appointments a
       JOIN users p ON a.patient_id = p.id
       JOIN users d ON a.doctor_id = d.id
       WHERE a.id = ?`,
      [appointmentId]
    );

    return res.json({ appointment: updated });
  });

  return router;
}
