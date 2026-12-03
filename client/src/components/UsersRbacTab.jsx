import React, { useState } from 'react';
import { Activity, Shield, UserPlus, Users } from 'lucide-react';
import { api } from '../api/client.js';

export default function UsersRbacTab({
  user,
  allUsers,
  doctors,
  patients,
  onReloadUsers,
  onInspectPatient,
  onNotify
}) {
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    password: '',
    role: 'patient',
    phone: '',
    specialization: 'Cardiology',
    age: '',
    gender: 'Male',
    assigned_doctor_id: doctors[0]?.id || ''
  });

  async function handleCreateUser(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.createUser({
        ...form,
        age: form.age ? Number(form.age) : null,
        assigned_doctor_id: form.assigned_doctor_id ? Number(form.assigned_doctor_id) : null
      });
      setForm({
        full_name: '',
        email: '',
        password: '',
        role: 'patient',
        phone: '',
        specialization: 'Cardiology',
        age: '',
        gender: 'Male',
        assigned_doctor_id: doctors[0]?.id || ''
      });
      await onReloadUsers();
      onNotify('success', 'New account registered successfully.');
    } catch (err) {
      onNotify('error', err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleStatus(targetUser) {
    const nextStatus = targetUser.status === 'active' ? 'inactive' : 'active';
    setBusy(true);
    try {
      await api.updateUserStatus(targetUser.id, nextStatus);
      await onReloadUsers();
      onNotify('success', `${targetUser.full_name} marked ${nextStatus}.`);
    } catch (err) {
      onNotify('error', err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleAssignDoctor(patientId, doctorId) {
    try {
      await api.assignDoctor(patientId, Number(doctorId));
      await onReloadUsers();
      onNotify('success', 'Assigned physician updated.');
    } catch (err) {
      onNotify('error', err.message);
    }
  }

  return (
    <>
      {/* Doctor/Admin Patient Roster */}
      <div className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">
              <Users size={18} color="#0d9488" />
              Monitored Patients Roster
            </h3>
            <p className="card-sub">
              Real-time overview of registered patients, latest wearable status, and assigned physician
            </p>
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Patient</th>
                <th>Demographics</th>
                <th>Assigned Doctor</th>
                <th>Latest Vitals (HR / Temp / SpO2)</th>
                <th>Open Alerts</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {patients.map((p) => (
                <tr key={p.id}>
                  <td>
                    <strong>{p.full_name}</strong>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>{p.email}</div>
                  </td>
                  <td>
                    {p.age || '--'} yrs · {p.gender || 'N/A'}
                  </td>
                  <td>
                    {user.role === 'admin' ? (
                      <select
                        value={p.assigned_doctor_id || ''}
                        onChange={(e) => handleAssignDoctor(p.id, e.target.value)}
                        style={{ padding: '5px 8px', borderRadius: 6, border: '1px solid var(--border-strong)' }}
                      >
                        <option value="">Unassigned</option>
                        {doctors.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.full_name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      p.assigned_doctor_name || 'Unassigned'
                    )}
                  </td>
                  <td>
                    {p.latest_reading ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span>
                          {p.latest_reading.heart_rate} bpm · {p.latest_reading.temperature}°C · {p.latest_reading.spo2}%
                        </span>
                        <span className={`badge badge-${p.latest_reading.status}`}>{p.latest_reading.status}</span>
                      </div>
                    ) : (
                      <span style={{ color: 'var(--text-muted)' }}>No readings</span>
                    )}
                  </td>
                  <td>
                    <span className={`badge ${p.open_alerts_count > 0 ? 'badge-critical' : 'badge-normal'}`}>
                      {p.open_alerts_count} open
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => onInspectPatient(p.id)}
                    >
                      <Activity size={13} />
                      Monitor Vitals
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Admin Only: Registration & Full User Directory + RBAC Matrix */}
      {user.role === 'admin' && (
        <>
          <div className="grid-2">
            <div className="card">
              <div className="card-header">
                <div>
                  <h3 className="card-title">
                    <UserPlus size={18} color="#2563eb" />
                    Register Patient or Healthcare Professional
                  </h3>
                  <p className="card-sub">Provision new accounts across Admin, Doctor, and Patient roles</p>
                </div>
              </div>

              <form onSubmit={handleCreateUser}>
                <div className="form-grid">
                  <div className="field">
                    <label>Role</label>
                    <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                      <option value="patient">Patient</option>
                      <option value="doctor">Healthcare Professional (Doctor)</option>
                      <option value="admin">Administrator</option>
                    </select>
                  </div>
                  <div className="field">
                    <label>Full Name</label>
                    <input
                      required
                      value={form.full_name}
                      onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                      placeholder="Full name"
                    />
                  </div>
                  <div className="field">
                    <label>Email</label>
                    <input
                      type="email"
                      required
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      placeholder="user@pulsecare.ai"
                    />
                  </div>
                  <div className="field">
                    <label>Temporary Password</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={form.password}
                      onChange={(e) => setForm({ ...form, password: e.target.value })}
                      placeholder="Min 6 chars"
                    />
                  </div>
                </div>

                {form.role === 'doctor' && (
                  <div className="form-grid">
                    <div className="field">
                      <label>Specialization</label>
                      <input
                        value={form.specialization}
                        onChange={(e) => setForm({ ...form, specialization: e.target.value })}
                      />
                    </div>
                    <div className="field">
                      <label>Phone</label>
                      <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                    </div>
                  </div>
                )}

                {form.role === 'patient' && (
                  <div className="form-grid">
                    <div className="field">
                      <label>Age</label>
                      <input type="number" value={form.age} onChange={(e) => setForm({ ...form, age: e.target.value })} />
                    </div>
                    <div className="field">
                      <label>Assigned Doctor</label>
                      <select
                        value={form.assigned_doctor_id}
                        onChange={(e) => setForm({ ...form, assigned_doctor_id: e.target.value })}
                      >
                        {doctors.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.full_name} ({d.specialization})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                <button type="submit" className="btn btn-primary" disabled={busy}>
                  <UserPlus size={15} />
                  Create Account
                </button>
              </form>
            </div>

            <div className="card">
              <div className="card-header">
                <div>
                  <h3 className="card-title">
                    <Shield size={18} color="#7c3aed" />
                    Role-Based Access Control (RBAC) Matrix
                  </h3>
                  <p className="card-sub">Enforced on both API middleware and UI navigation</p>
                </div>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Capability</th>
                      <th>Admin</th>
                      <th>Doctor</th>
                      <th>Patient</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>User & Role Management</td>
                      <td>Full</td>
                      <td>View Patients</td>
                      <td>Self Only</td>
                    </tr>
                    <tr>
                      <td>Book & Cancel Appointments</td>
                      <td>All</td>
                      <td>Assigned</td>
                      <td>Own Only</td>
                    </tr>
                    <tr>
                      <td>Live Telemetry & Simulator</td>
                      <td>All Patients</td>
                      <td>All Patients</td>
                      <td>Own Stream</td>
                    </tr>
                    <tr>
                      <td>Configure Reference Limits</td>
                      <td>Global + Patient</td>
                      <td>Global + Patient</td>
                      <td>Read-Only</td>
                    </tr>
                    <tr>
                      <td>Acknowledge Clinical Alerts</td>
                      <td>Yes</td>
                      <td>Yes</td>
                      <td>View Own</td>
                    </tr>
                    <tr>
                      <td>Generate Health Reports</td>
                      <td>All Patients</td>
                      <td>All Patients</td>
                      <td>Own Reports</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <div>
                <h3 className="card-title">All Registered System Accounts</h3>
                <p className="card-sub">Manage account activation state across Administrators, Doctors, and Patients</p>
              </div>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Specialization / Details</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {allUsers.map((u) => (
                    <tr key={u.id}>
                      <td><strong>{u.full_name}</strong></td>
                      <td>{u.email}</td>
                      <td><span className={`badge badge-${u.role}`}>{u.role}</span></td>
                      <td>{u.specialization || (u.age ? `${u.age} yrs, ${u.gender}` : u.department || '-')}</td>
                      <td><span className={`badge badge-${u.status}`}>{u.status}</span></td>
                      <td>
                        {u.id !== user.id ? (
                          <button
                            type="button"
                            className={`btn btn-sm ${u.status === 'active' ? 'btn-danger' : 'btn-primary'}`}
                            onClick={() => handleToggleStatus(u)}
                            disabled={busy}
                          >
                            {u.status === 'active' ? 'Deactivate' : 'Activate'}
                          </button>
                        ) : (
                          <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Current Session</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </>
  );
}
