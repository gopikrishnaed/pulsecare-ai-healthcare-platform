import React, { useState } from 'react';
import { Activity, ShieldCheck, UserPlus, LogIn } from 'lucide-react';
import { api } from '../api/client.js';

export default function AuthView({ onAuthSuccess }) {
  const [mode, setMode] = useState('login');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Login state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Register state
  const [regForm, setRegForm] = useState({
    full_name: '',
    email: '',
    password: '',
    role: 'patient',
    phone: '',
    age: '',
    gender: 'Male',
    specialization: 'Cardiology',
    department: '',
    license_no: ''
  });

  async function handleLogin(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await api.login({ email, password });
      onAuthSuccess(data.token, data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleDemoLogin(demoEmail, demoPassword) {
    setError('');
    setLoading(true);
    try {
      const data = await api.login({ email: demoEmail, password: demoPassword });
      onAuthSuccess(data.token, data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleRegister(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const payload = {
        ...regForm,
        age: regForm.age ? Number(regForm.age) : null
      };
      const data = await api.register(payload);
      onAuthSuccess(data.token, data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-shell">
      <div className="auth-hero">
        <div>
          <div className="brand-lockup">
            <div className="brand-icon">
              <Activity size={24} />
            </div>
            <div>
              <div className="brand-name">PulseCare AI</div>
              <div className="brand-sub">Healthcare Appointment & Remote Patient Monitoring</div>
            </div>
          </div>

          <h1>Continuous Wearable Telemetry & Smart Clinical Scheduling</h1>
          <p>
            A unified role-based platform enabling patients, physicians, and hospital administrators
            to manage appointments, stream simulated wearable vitals, enforce configurable clinical
            thresholds, and generate AI-powered monitoring reports.
          </p>

          <div className="feature-grid">
            <div className="feature-pill">
              <strong>Wearable Vitals Simulator</strong>
              Real-time Heart Rate, Body Temperature, SpO2 & Blood Pressure telemetry streams.
            </div>
            <div className="feature-pill">
              <strong>AI Triage & Risk Engine</strong>
              Automated symptom specialty routing and early-warning clinical risk scoring.
            </div>
            <div className="feature-pill">
              <strong>Configurable Thresholds & Alerts</strong>
              Customizable reference bounds that trigger real-time alerts for clinicians.
            </div>
            <div className="feature-pill">
              <strong>Role-Based Access Control</strong>
              Dedicated dashboards and permissions for Administrators, Doctors, and Patients.
            </div>
          </div>
        </div>

        <div className="demo-box">
          <div className="demo-box-title">
            <ShieldCheck size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            One-Click Demo Access (All 3 Roles)
          </div>
          <div className="demo-buttons">
            <button
              type="button"
              className="demo-btn"
              onClick={() => handleDemoLogin('admin@pulsecare.ai', 'Admin@123')}
              disabled={loading}
            >
              <strong>Admin Portal</strong>
              <span>admin@pulsecare.ai</span>
            </button>
            <button
              type="button"
              className="demo-btn"
              onClick={() => handleDemoLogin('doctor@pulsecare.ai', 'Doctor@123')}
              disabled={loading}
            >
              <strong>Doctor Portal</strong>
              <span>doctor@pulsecare.ai</span>
            </button>
            <button
              type="button"
              className="demo-btn"
              onClick={() => handleDemoLogin('patient@pulsecare.ai', 'Patient@123')}
              disabled={loading}
            >
              <strong>Patient Portal</strong>
              <span>patient@pulsecare.ai</span>
            </button>
          </div>
        </div>
      </div>

      <div className="auth-panel">
        <div className="auth-card">
          <div className="tab-switch">
            <button
              type="button"
              className={mode === 'login' ? 'active' : ''}
              onClick={() => {
                setMode('login');
                setError('');
              }}
            >
              Sign In
            </button>
            <button
              type="button"
              className={mode === 'register' ? 'active' : ''}
              onClick={() => {
                setMode('register');
                setError('');
              }}
            >
              Register Account
            </button>
          </div>

          {error && <div className="banner banner-error" style={{ marginBottom: 14 }}>{error}</div>}

          {mode === 'login' ? (
            <form onSubmit={handleLogin}>
              <h2 style={{ margin: '0 0 4px', fontSize: '1.25rem' }}>Welcome back</h2>
              <p style={{ margin: '0 0 18px', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                Sign in with your Patient, Doctor, or Administrator credentials.
              </p>

              <div className="field">
                <label>Email Address</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="e.g. doctor@pulsecare.ai"
                />
              </div>

              <div className="field">
                <label>Password</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                />
              </div>

              <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: 6 }} disabled={loading}>
                <LogIn size={16} />
                {loading ? 'Signing in...' : 'Sign In to Dashboard'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegister}>
              <h2 style={{ margin: '0 0 4px', fontSize: '1.25rem' }}>Create Account</h2>
              <p style={{ margin: '0 0 16px', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                Register a new Patient or Healthcare Professional profile.
              </p>

              <div className="field">
                <label>Account Role</label>
                <select
                  value={regForm.role}
                  onChange={(e) => setRegForm({ ...regForm, role: e.target.value })}
                >
                  <option value="patient">Patient</option>
                  <option value="doctor">Healthcare Professional (Doctor)</option>
                </select>
              </div>

              <div className="form-grid">
                <div className="field">
                  <label>Full Name</label>
                  <input
                    required
                    value={regForm.full_name}
                    onChange={(e) => setRegForm({ ...regForm, full_name: e.target.value })}
                    placeholder={regForm.role === 'doctor' ? 'Dr. Kavya Menon' : 'Ananya Suresh'}
                  />
                </div>
                <div className="field">
                  <label>Phone Number</label>
                  <input
                    value={regForm.phone}
                    onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                    placeholder="+91-98400-00000"
                  />
                </div>
              </div>

              <div className="form-grid">
                <div className="field">
                  <label>Email Address</label>
                  <input
                    type="email"
                    required
                    value={regForm.email}
                    onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                    placeholder="user@example.com"
                  />
                </div>
                <div className="field">
                  <label>Password (min 6 chars)</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={regForm.password}
                    onChange={(e) => setRegForm({ ...regForm, password: e.target.value })}
                    placeholder="Create password"
                  />
                </div>
              </div>

              {regForm.role === 'patient' ? (
                <div className="form-grid">
                  <div className="field">
                    <label>Age</label>
                    <input
                      type="number"
                      min="1"
                      max="120"
                      value={regForm.age}
                      onChange={(e) => setRegForm({ ...regForm, age: e.target.value })}
                      placeholder="32"
                    />
                  </div>
                  <div className="field">
                    <label>Gender</label>
                    <select
                      value={regForm.gender}
                      onChange={(e) => setRegForm({ ...regForm, gender: e.target.value })}
                    >
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                </div>
              ) : (
                <div className="form-grid">
                  <div className="field">
                    <label>Specialization</label>
                    <input
                      required
                      value={regForm.specialization}
                      onChange={(e) => setRegForm({ ...regForm, specialization: e.target.value })}
                      placeholder="Cardiology"
                    />
                  </div>
                  <div className="field">
                    <label>Medical License No.</label>
                    <input
                      value={regForm.license_no}
                      onChange={(e) => setRegForm({ ...regForm, license_no: e.target.value })}
                      placeholder="MED-IN-77410"
                    />
                  </div>
                </div>
              )}

              <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: 4 }} disabled={loading}>
                <UserPlus size={16} />
                {loading ? 'Creating account...' : 'Register & Enter Platform'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
