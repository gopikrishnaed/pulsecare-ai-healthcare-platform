import express from 'express';
import { hashPassword } from '../utils/password.js';
import { sanitizeUser } from '../middleware/auth.js';

export function createUsersRouter(db, { requireAuth, requireRole }) {
  const router = express.Router();

  // List active healthcare professionals for appointment booking & assignment
  router.get('/doctors', requireAuth, (req, res) => {
    const doctors = db.all(
      `SELECT id, full_name, email, phone, specialization, department, license_no, status, created_at
       FROM users
       WHERE role = 'doctor'
       ORDER BY full_name ASC`
    );
    return res.json({ doctors });
  });

  // List patients with assigned doctor & latest telemetry snapshot (doctors & admins)
  router.get('/patients', requireAuth, requireRole('doctor', 'admin'), (req, res) => {
    const patients = db.all(
      `SELECT p.id, p.full_name, p.email, p.phone, p.age, p.gender, p.assigned_doctor_id, p.status, p.created_at,
              d.full_name AS assigned_doctor_name
       FROM users p
       LEFT JOIN users d ON p.assigned_doctor_id = d.id
       WHERE p.role = 'patient'
       ORDER BY p.full_name ASC`
    );

    const enriched = patients.map((patient) => {
      const latestReading = db.get(
        'SELECT * FROM vital_readings WHERE patient_id = ? ORDER BY recorded_at DESC, id DESC LIMIT 1',
        [patient.id]
      );
      const openAlerts = db.get(
        'SELECT COUNT(*) AS count FROM alerts WHERE patient_id = ? AND acknowledged = 0',
        [patient.id]
      );
      return {
        ...patient,
        latest_reading: latestReading
          ? {
              ...latestReading,
              breached_metrics: JSON.parse(latestReading.breached_metrics || '[]')
            }
          : null,
        open_alerts_count: openAlerts ? openAlerts.count : 0
      };
    });

    return res.json({ patients: enriched });
  });

  // List all system users (admin only)
  router.get('/', requireAuth, requireRole('admin'), (req, res) => {
    const users = db.all(
      `SELECT id, full_name, email, role, phone, specialization, department, license_no,
              age, gender, assigned_doctor_id, status, created_at
       FROM users
       ORDER BY CASE role WHEN 'admin' THEN 1 WHEN 'doctor' THEN 2 ELSE 3 END, id ASC`
    );
    return res.json({ users });
  });

  // Admin creates a patient, doctor, or admin account
  router.post('/', requireAuth, requireRole('admin'), (req, res) => {
    const {
      full_name,
      email,
      password,
      role,
      phone = '',
      specialization = '',
      department = '',
      license_no = '',
      age = null,
      gender = '',
      assigned_doctor_id = null
    } = req.body || {};

    if (!full_name || !email || !password || !['admin', 'doctor', 'patient'].includes(role)) {
      return res.status(400).json({ error: 'Valid full name, email, password, and role are required' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const existing = db.get('SELECT id FROM users WHERE email = ?', [normalizedEmail]);
    if (existing) {
      return res.status(409).json({ error: 'Email already registered' });
    }

    const result = db.run(
      `INSERT INTO users (
        full_name, email, password_hash, role, phone,
        specialization, department, license_no, age, gender, assigned_doctor_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        String(full_name).trim(),
        normalizedEmail,
        hashPassword(password),
        role,
        phone,
        specialization,
        department,
        license_no,
        age ? Number(age) : null,
        gender,
        assigned_doctor_id ? Number(assigned_doctor_id) : null
      ]
    );

    const created = db.get('SELECT * FROM users WHERE id = ?', [result.lastInsertRowid]);
    db.run(
      'INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)',
      [req.user.id, 'ADMIN_CREATE_USER', `Created ${role} account ${created.email}`]
    );

    return res.status(201).json({ user: sanitizeUser(created) });
  });

  router.patch('/:id/status', requireAuth, requireRole('admin'), (req, res) => {
    const userId = Number(req.params.id);
    const { status } = req.body || {};
    if (!['active', 'inactive'].includes(status)) {
      return res.status(400).json({ error: 'Status must be active or inactive' });
    }
    if (userId === req.user.id && status === 'inactive') {
      return res.status(400).json({ error: 'Cannot deactivate your own administrator account' });
    }

    const target = db.get('SELECT * FROM users WHERE id = ?', [userId]);
    if (!target) {
      return res.status(404).json({ error: 'User not found' });
    }

    db.run('UPDATE users SET status = ? WHERE id = ?', [status, userId]);
    db.run(
      'INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)',
      [req.user.id, 'USER_STATUS_CHANGED', `Set user #${userId} (${target.email}) to ${status}`]
    );

    const updated = db.get('SELECT * FROM users WHERE id = ?', [userId]);
    return res.json({ user: sanitizeUser(updated) });
  });

  router.patch('/:id/assign-doctor', requireAuth, requireRole('admin', 'doctor'), (req, res) => {
    const patientId = Number(req.params.id);
    const { doctor_id } = req.body || {};
    const patient = db.get("SELECT * FROM users WHERE id = ? AND role = 'patient'", [patientId]);
    if (!patient) {
      return res.status(404).json({ error: 'Patient not found' });
    }
    const doctor = db.get("SELECT * FROM users WHERE id = ? AND role = 'doctor'", [Number(doctor_id)]);
    if (!doctor) {
      return res.status(404).json({ error: 'Doctor not found' });
    }

    db.run('UPDATE users SET assigned_doctor_id = ? WHERE id = ?', [doctor.id, patientId]);
    const updated = db.get('SELECT * FROM users WHERE id = ?', [patientId]);
    return res.json({ user: sanitizeUser(updated) });
  });

  return router;
}
