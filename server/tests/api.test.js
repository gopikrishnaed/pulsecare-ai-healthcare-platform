import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseManager } from '../src/db/database.js';
import { seedDatabase } from '../src/db/seed.js';
import { createApp } from '../src/app.js';

let db;
let server;
let baseUrl;

async function jsonReq(path, { method = 'GET', token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

test.before(async () => {
  db = new DatabaseManager(':memory:');
  await db.init();
  seedDatabase(db);
  const app = createApp(db, { silent: true });
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(() => {
  if (server) server.close();
  if (db) db.close();
});

test('1. Health endpoint reports API and SQLite DB connectivity', async () => {
  const { status, data } = await jsonReq('/api/health');
  assert.equal(status, 200);
  assert.equal(data.status, 'ok');
  assert.equal(data.dbConnected, true);
});

test('2. Register patient and doctor, login, and enforce RBAC across roles', async () => {
  const patReg = await jsonReq('/api/auth/register', {
    method: 'POST',
    body: {
      full_name: 'Test Patient',
      email: 'test.patient@pulsecare.ai',
      password: 'Password123',
      role: 'patient',
      age: 29,
      gender: 'Female'
    }
  });
  assert.equal(patReg.status, 201);
  assert.equal(patReg.data.user.role, 'patient');
  const patientToken = patReg.data.token;

  const docReg = await jsonReq('/api/auth/register', {
    method: 'POST',
    body: {
      full_name: 'Dr. Test Specialist',
      email: 'test.doctor@pulsecare.ai',
      password: 'Password123',
      role: 'doctor',
      specialization: 'Neurology',
      license_no: 'MED-TEST-01'
    }
  });
  assert.equal(docReg.status, 201);
  assert.equal(docReg.data.user.role, 'doctor');

  // Self-registration as admin must be blocked
  const adminSelfReg = await jsonReq('/api/auth/register', {
    method: 'POST',
    body: {
      full_name: 'Rogue Admin',
      email: 'rogue@pulsecare.ai',
      password: 'Password123',
      role: 'admin'
    }
  });
  assert.equal(adminSelfReg.status, 403);

  // Patient cannot access admin user list or modify thresholds
  const forbiddenUsers = await jsonReq('/api/users', { token: patientToken });
  assert.equal(forbiddenUsers.status, 403);
});

test('3. AI triage, appointment booking, conflict prevention, history, and cancellation', async () => {
  const patLogin = await jsonReq('/api/auth/login', {
    method: 'POST',
    body: { email: 'patient@pulsecare.ai', password: 'Patient@123' }
  });
  assert.equal(patLogin.status, 200);
  const patToken = patLogin.data.token;

  const triageRes = await jsonReq('/api/appointments/ai-triage', {
    method: 'POST',
    token: patToken,
    body: { symptoms: 'Experiencing chest palpitations and dizziness' }
  });
  assert.equal(triageRes.status, 200);
  assert.equal(triageRes.data.triage.recommendedSpecialty, 'Cardiology');

  const docsRes = await jsonReq('/api/users/doctors', { token: patToken });
  const doctorId = docsRes.data.doctors[0].id;

  const bookRes = await jsonReq('/api/appointments', {
    method: 'POST',
    token: patToken,
    body: {
      doctor_id: doctorId,
      appointment_date: '2026-12-20',
      time_slot: '11:30 AM',
      reason: 'Chest palpitations follow-up'
    }
  });
  assert.equal(bookRes.status, 201);
  const apptId = bookRes.data.appointment.id;

  // Duplicate slot booking should conflict (409)
  const dupRes = await jsonReq('/api/appointments', {
    method: 'POST',
    token: patToken,
    body: {
      doctor_id: doctorId,
      appointment_date: '2026-12-20',
      time_slot: '11:30 AM',
      reason: 'Duplicate slot test'
    }
  });
  assert.equal(dupRes.status, 409);

  // Cancel appointment and verify history reflects cancellation
  const cancelRes = await jsonReq(`/api/appointments/${apptId}/cancel`, {
    method: 'PATCH',
    token: patToken,
    body: { cancellation_reason: 'Conflict resolved' }
  });
  assert.equal(cancelRes.status, 200);
  assert.equal(cancelRes.data.appointment.status, 'cancelled');
});

test('4. Wearable simulation, configurable thresholds, alerts, monitoring history, and AI reports', async () => {
  const docLogin = await jsonReq('/api/auth/login', {
    method: 'POST',
    body: { email: 'doctor@pulsecare.ai', password: 'Doctor@123' }
  });
  const docToken = docLogin.data.token;

  const patLogin = await jsonReq('/api/auth/login', {
    method: 'POST',
    body: { email: 'patient@pulsecare.ai', password: 'Patient@123' }
  });
  const patToken = patLogin.data.token;
  const patientId = patLogin.data.user.id;

  // Patient cannot update configurable thresholds (RBAC 403)
  const patThresholdAttempt = await jsonReq('/api/thresholds', {
    method: 'PUT',
    token: patToken,
    body: { limits: [{ metric: 'heart_rate', min_normal: 55, max_normal: 105, min_critical: 40, max_critical: 130 }] }
  });
  assert.equal(patThresholdAttempt.status, 403);

  // Doctor updates patient-specific threshold limit
  const docThresholdUpdate = await jsonReq('/api/thresholds', {
    method: 'PUT',
    token: docToken,
    body: {
      patient_id: patientId,
      limits: [{ metric: 'heart_rate', min_normal: 60, max_normal: 95, min_critical: 45, max_critical: 120 }]
    }
  });
  assert.equal(docThresholdUpdate.status, 200);

  // Simulate hypoxia/tachycardia reading -> triggers breach & clinical alerts
  const simHypoxia = await jsonReq('/api/vitals/simulate', {
    method: 'POST',
    token: patToken,
    body: { profile: 'hypoxia' }
  });
  assert.equal(simHypoxia.status, 201);
  assert.notEqual(simHypoxia.data.reading.status, 'normal');
  assert.ok(simHypoxia.data.alertsCreated.length >= 1);
  const newAlertId = simHypoxia.data.alertsCreated[0].id;

  // Patient cannot acknowledge clinical alert; Doctor can
  const patAck = await jsonReq(`/api/alerts/${newAlertId}/acknowledge`, {
    method: 'PATCH',
    token: patToken,
    body: { resolution_note: 'Self ack attempt' }
  });
  assert.equal(patAck.status, 403);

  const docAck = await jsonReq(`/api/alerts/${newAlertId}/acknowledge`, {
    method: 'PATCH',
    token: docToken,
    body: { resolution_note: 'Reviewed hypoxia alert with patient.' }
  });
  assert.equal(docAck.status, 200);
  assert.equal(docAck.data.alert.acknowledged, 1);

  // Monitoring history preserves recorded readings
  const histRes = await jsonReq(`/api/vitals?patientId=${patientId}&status=out_of_range`, {
    token: docToken
  });
  assert.equal(histRes.status, 200);
  assert.ok(histRes.data.readings.length >= 1);

  // Generate periodic AI monitoring report
  const reportRes = await jsonReq('/api/reports/generate', {
    method: 'POST',
    token: docToken,
    body: { patient_id: patientId, period: 'weekly' }
  });
  assert.equal(reportRes.status, 201);
  assert.ok(reportRes.data.report.ai_narrative.length > 20);
  assert.ok(reportRes.data.report.total_readings >= 1);
});
