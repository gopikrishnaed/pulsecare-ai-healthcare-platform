import { DEFAULT_REFERENCE_LIMITS } from '../config.js';
import { hashPassword } from '../utils/password.js';
import { createMonitoringReport, recordVitalReading } from '../services/monitoringService.js';

function isoDateOffset(daysOffset) {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return d.toISOString().slice(0, 10);
}

function sqlTimestampHoursAgo(hoursAgo) {
  const d = new Date(Date.now() - hoursAgo * 3600 * 1000);
  return d.toISOString().replace('T', ' ').slice(0, 19);
}

/**
 * Populate initial clinical demo accounts, reference limits, appointments,
 * wearable telemetry history, alerts, and reports if database is empty.
 */
export function seedDatabase(db) {
  const existingUsers = db.get('SELECT COUNT(*) AS count FROM users');
  if (existingUsers && existingUsers.count > 0) {
    return;
  }

  // 1. Seed default global reference limits
  for (const limit of DEFAULT_REFERENCE_LIMITS) {
    db.run(
      `INSERT INTO reference_limits (
        patient_id, metric, label, unit, min_normal, max_normal, min_critical, max_critical
      ) VALUES (NULL, ?, ?, ?, ?, ?, ?, ?)`,
      [
        limit.metric,
        limit.label,
        limit.unit,
        limit.min_normal,
        limit.max_normal,
        limit.min_critical,
        limit.max_critical
      ]
    );
  }

  // 2. Seed Admin
  const adminRes = db.run(
    `INSERT INTO users (full_name, email, password_hash, role, phone, department)
     VALUES (?, ?, ?, 'admin', ?, ?)`,
    ['Dr. Priya Nair', 'admin@pulsecare.ai', hashPassword('Admin@123'), '+91-98400-10001', 'Clinical Operations']
  );

  // 3. Seed Doctors
  const doc1 = db.run(
    `INSERT INTO users (full_name, email, password_hash, role, phone, specialization, department, license_no)
     VALUES (?, ?, ?, 'doctor', ?, ?, ?, ?)`,
    ['Dr. Arjun Mehta', 'doctor@pulsecare.ai', hashPassword('Doctor@123'), '+91-98400-20001', 'Cardiology', 'Cardiology & Telemetry', 'MED-IN-44102']
  );
  const doc2 = db.run(
    `INSERT INTO users (full_name, email, password_hash, role, phone, specialization, department, license_no)
     VALUES (?, ?, ?, 'doctor', ?, ?, ?, ?)`,
    ['Dr. Sneha Iyer', 'sneha.iyer@pulsecare.ai', hashPassword('Doctor@123'), '+91-98400-20002', 'Pulmonology', 'Respiratory Care', 'MED-IN-51209']
  );
  const doc3 = db.run(
    `INSERT INTO users (full_name, email, password_hash, role, phone, specialization, department, license_no)
     VALUES (?, ?, ?, 'doctor', ?, ?, ?, ?)`,
    ['Dr. Vikram Rao', 'vikram.rao@pulsecare.ai', hashPassword('Doctor@123'), '+91-98400-20003', 'General Medicine', 'Internal Medicine', 'MED-IN-38914']
  );

  // 4. Seed Patients
  const pat1 = db.run(
    `INSERT INTO users (full_name, email, password_hash, role, phone, age, gender, assigned_doctor_id)
     VALUES (?, ?, ?, 'patient', ?, ?, ?, ?)`,
    ['Rohan Sharma', 'patient@pulsecare.ai', hashPassword('Patient@123'), '+91-98400-30001', 42, 'Male', doc1.lastInsertRowid]
  );
  const pat2 = db.run(
    `INSERT INTO users (full_name, email, password_hash, role, phone, age, gender, assigned_doctor_id)
     VALUES (?, ?, ?, 'patient', ?, ?, ?, ?)`,
    ['Meera Krishnan', 'meera@pulsecare.ai', hashPassword('Patient@123'), '+91-98400-30002', 58, 'Female', doc2.lastInsertRowid]
  );
  const pat3 = db.run(
    `INSERT INTO users (full_name, email, password_hash, role, phone, age, gender, assigned_doctor_id)
     VALUES (?, ?, ?, 'patient', ?, ?, ?, ?)`,
    ['Karthik Verma', 'karthik@pulsecare.ai', hashPassword('Patient@123'), '+91-98400-30003', 34, 'Male', doc3.lastInsertRowid]
  );

  // 5. Seed Appointment History (past completed, cancelled, and upcoming scheduled)
  const appointmentsSeed = [
    [pat1.lastInsertRowid, doc1.lastInsertRowid, isoDateOffset(-9), '10:00 AM', 'Routine ECG and wearable baseline calibration', 'Routine', 'Cardiology', 'completed', 'Sinus rhythm normal. Continue smart band telemetry.', ''],
    [pat1.lastInsertRowid, doc1.lastInsertRowid, isoDateOffset(-3), '11:30 AM', 'Intermittent palpitations after evening jog', 'Priority', 'Cardiology', 'completed', 'Reviewed tachycardia spike. Adjusted hydration and rest target.', ''],
    [pat1.lastInsertRowid, doc1.lastInsertRowid, isoDateOffset(1), '10:30 AM', 'Follow-up cardiac telemetry review', 'Priority', 'Cardiology', 'scheduled', '', ''],
    [pat2.lastInsertRowid, doc2.lastInsertRowid, isoDateOffset(-6), '09:30 AM', 'Mild wheezing and nocturnal SpO2 dip review', 'Priority', 'Pulmonology', 'completed', 'Prescribed inhaled bronchodilator and daily oximetry tracking.', ''],
    [pat2.lastInsertRowid, doc2.lastInsertRowid, isoDateOffset(2), '02:00 PM', 'Pulmonary function & SpO2 trend assessment', 'Urgent', 'Pulmonology', 'scheduled', '', ''],
    [pat3.lastInsertRowid, doc3.lastInsertRowid, isoDateOffset(-4), '04:00 PM', 'Mild fever and seasonal fatigue', 'Routine', 'General Medicine', 'cancelled', '', 'Patient fever subsided; rescheduled for annual checkup.'],
    [pat3.lastInsertRowid, doc3.lastInsertRowid, isoDateOffset(3), '03:30 PM', 'Annual preventive metabolic & vitals screening', 'Routine', 'General Medicine', 'scheduled', '', '']
  ];

  for (const row of appointmentsSeed) {
    db.run(
      `INSERT INTO appointments (
        patient_id, doctor_id, appointment_date, time_slot, reason,
        ai_triage_level, ai_recommended_specialty, status, notes, cancellation_reason
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      row
    );
  }

  // 6. Seed realistic wearable telemetry series (older -> newer)
  const pat1Readings = [
    { hoursAgo: 72, hr: 72, temp: 36.6, spo2: 98.2, sys: 118, dia: 76, rr: 15, prof: 'normal' },
    { hoursAgo: 60, hr: 75, temp: 36.7, spo2: 98.0, sys: 120, dia: 78, rr: 16, prof: 'normal' },
    { hoursAgo: 48, hr: 78, temp: 36.8, spo2: 97.6, sys: 122, dia: 79, rr: 16, prof: 'normal' },
    { hoursAgo: 36, hr: 112, temp: 37.1, spo2: 96.4, sys: 138, dia: 86, rr: 20, prof: 'tachycardia' },
    { hoursAgo: 24, hr: 84, temp: 36.8, spo2: 97.8, sys: 124, dia: 80, rr: 16, prof: 'normal' },
    { hoursAgo: 16, hr: 79, temp: 36.7, spo2: 98.1, sys: 121, dia: 77, rr: 15, prof: 'normal' },
    { hoursAgo: 10, hr: 128, temp: 37.4, spo2: 94.2, sys: 146, dia: 92, rr: 22, prof: 'tachycardia' },
    { hoursAgo: 5, hr: 91, temp: 36.9, spo2: 97.1, sys: 126, dia: 82, rr: 17, prof: 'normal' },
    { hoursAgo: 2, hr: 77, temp: 36.7, spo2: 98.4, sys: 119, dia: 77, rr: 16, prof: 'normal' },
    { hoursAgo: 0.5, hr: 80, temp: 36.8, spo2: 98.0, sys: 121, dia: 78, rr: 16, prof: 'normal' }
  ];

  for (const r of pat1Readings) {
    recordVitalReading(
      db,
      pat1.lastInsertRowid,
      {
        device_id: 'PULSEBAND-X4-101',
        heart_rate: r.hr,
        temperature: r.temp,
        spo2: r.spo2,
        bp_systolic: r.sys,
        bp_diastolic: r.dia,
        respiratory_rate: r.rr,
        simulation_profile: r.prof
      },
      sqlTimestampHoursAgo(r.hoursAgo)
    );
  }

  const pat2Readings = [
    { hoursAgo: 64, hr: 82, temp: 36.8, spo2: 95.8, sys: 126, dia: 80, rr: 18, prof: 'normal' },
    { hoursAgo: 48, hr: 88, temp: 37.2, spo2: 93.4, sys: 129, dia: 82, rr: 21, prof: 'hypoxia' },
    { hoursAgo: 32, hr: 94, temp: 37.9, spo2: 92.1, sys: 132, dia: 84, rr: 23, prof: 'fever' },
    { hoursAgo: 14, hr: 108, temp: 38.6, spo2: 88.9, sys: 138, dia: 88, rr: 26, prof: 'hypoxia' },
    { hoursAgo: 4, hr: 90, temp: 37.4, spo2: 94.5, sys: 128, dia: 81, rr: 19, prof: 'normal' },
    { hoursAgo: 1, hr: 86, temp: 37.1, spo2: 95.4, sys: 124, dia: 79, rr: 18, prof: 'normal' }
  ];

  for (const r of pat2Readings) {
    recordVitalReading(
      db,
      pat2.lastInsertRowid,
      {
        device_id: 'OXIWATCH-PRO-204',
        heart_rate: r.hr,
        temperature: r.temp,
        spo2: r.spo2,
        bp_systolic: r.sys,
        bp_diastolic: r.dia,
        respiratory_rate: r.rr,
        simulation_profile: r.prof
      },
      sqlTimestampHoursAgo(r.hoursAgo)
    );
  }

  const pat3Readings = [
    { hoursAgo: 50, hr: 68, temp: 36.5, spo2: 99.0, sys: 114, dia: 72, rr: 14, prof: 'normal' },
    { hoursAgo: 26, hr: 71, temp: 36.6, spo2: 98.7, sys: 116, dia: 74, rr: 15, prof: 'normal' },
    { hoursAgo: 8, hr: 74, temp: 36.7, spo2: 98.5, sys: 115, dia: 73, rr: 15, prof: 'normal' },
    { hoursAgo: 1, hr: 70, temp: 36.6, spo2: 99.1, sys: 113, dia: 72, rr: 14, prof: 'normal' }
  ];

  for (const r of pat3Readings) {
    recordVitalReading(
      db,
      pat3.lastInsertRowid,
      {
        device_id: 'CARESENSE-LITE-309',
        heart_rate: r.hr,
        temperature: r.temp,
        spo2: r.spo2,
        bp_systolic: r.sys,
        bp_diastolic: r.dia,
        respiratory_rate: r.rr,
        simulation_profile: r.prof
      },
      sqlTimestampHoursAgo(r.hoursAgo)
    );
  }

  // Acknowledge older warning alerts for pat1 so the alerts queue shows a realistic mix of resolved & pending
  db.run(
    `UPDATE alerts SET acknowledged = 1, acknowledged_by = ?, resolution_note = ?, acknowledged_at = datetime('now', '-18 hours')
     WHERE patient_id = ? AND severity = 'warning'`,
    [doc1.lastInsertRowid, 'Reviewed with patient during tele-follow-up; resolved after hydration.', pat1.lastInsertRowid]
  );

  // 7. Seed two initial periodic health monitoring reports
  createMonitoringReport(db, {
    patientId: pat1.lastInsertRowid,
    generatedBy: doc1.lastInsertRowid,
    periodLabel: 'Weekly Summary',
    startDate: isoDateOffset(-7),
    endDate: isoDateOffset(0)
  });

  createMonitoringReport(db, {
    patientId: pat2.lastInsertRowid,
    generatedBy: doc2.lastInsertRowid,
    periodLabel: 'Weekly Summary',
    startDate: isoDateOffset(-7),
    endDate: isoDateOffset(0)
  });

  db.run(
    'INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)',
    [adminRes.lastInsertRowid, 'SYSTEM_SEED', 'Initialized PulseCare AI clinical baseline dataset']
  );
}
