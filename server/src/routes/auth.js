import express from 'express';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { sanitizeUser, signToken } from '../middleware/auth.js';

export function createAuthRouter(db, { requireAuth }) {
  const router = express.Router();

  router.post('/register', (req, res) => {
    const {
      full_name,
      email,
      password,
      role = 'patient',
      phone = '',
      specialization = '',
      department = '',
      license_no = '',
      age = null,
      gender = '',
      assigned_doctor_id = null
    } = req.body || {};

    if (!full_name || !email || !password) {
      return res.status(400).json({ error: 'Full name, email, and password are required' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long' });
    }
    if (!['patient', 'doctor'].includes(role)) {
      return res.status(403).json({
        error: 'Self-registration is available for patients and healthcare professionals only'
      });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const existing = db.get('SELECT id FROM users WHERE email = ?', [normalizedEmail]);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }

    if (role === 'doctor' && !specialization) {
      return res.status(400).json({ error: 'Specialization is required for healthcare professionals' });
    }

    let resolvedDoctorId = assigned_doctor_id ? Number(assigned_doctor_id) : null;
    if (role === 'patient' && !resolvedDoctorId) {
      const firstDoctor = db.get(
        "SELECT id FROM users WHERE role = 'doctor' AND status = 'active' ORDER BY id ASC LIMIT 1"
      );
      resolvedDoctorId = firstDoctor ? firstDoctor.id : null;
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
        role === 'doctor' ? specialization : '',
        role === 'doctor' ? department || specialization : '',
        role === 'doctor' ? license_no : '',
        age ? Number(age) : null,
        gender,
        role === 'patient' ? resolvedDoctorId : null
      ]
    );

    const newUser = db.get('SELECT * FROM users WHERE id = ?', [result.lastInsertRowid]);
    db.run(
      'INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)',
      [newUser.id, 'USER_REGISTERED', `${newUser.role} registered: ${newUser.email}`]
    );

    const token = signToken(newUser);
    return res.status(201).json({
      token,
      user: sanitizeUser(newUser)
    });
  });

  router.post('/login', (req, res) => {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const user = db.get('SELECT * FROM users WHERE email = ?', [normalizedEmail]);
    if (!user || !verifyPassword(password, user.password_hash)) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    if (user.status !== 'active') {
      return res.status(403).json({ error: 'Account is deactivated. Contact administrator.' });
    }

    db.run(
      'INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)',
      [user.id, 'USER_LOGIN', `${user.role} signed in`]
    );

    return res.json({
      token: signToken(user),
      user: sanitizeUser(user)
    });
  });

  router.get('/me', requireAuth, (req, res) => {
    return res.json({ user: req.user });
  });

  return router;
}
