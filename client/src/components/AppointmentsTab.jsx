import React, { useMemo, useState } from 'react';
import { CalendarPlus, CheckCircle, Cpu, Search, XCircle } from 'lucide-react';
import { api } from '../api/client.js';

const TIME_SLOTS = [
  '09:00 AM',
  '09:30 AM',
  '10:00 AM',
  '10:30 AM',
  '11:30 AM',
  '02:00 PM',
  '02:30 PM',
  '03:30 PM',
  '04:00 PM',
  '05:00 PM'
];

function tomorrowIso() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

export default function AppointmentsTab({
  user,
  doctors,
  patients,
  appointments,
  onReload,
  onNotify
}) {
  const [filterStatus, setFilterStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    patient_id: user.role === 'patient' ? user.id : patients[0]?.id || '',
    doctor_id: doctors[0]?.id || '',
    appointment_date: tomorrowIso(),
    time_slot: '10:30 AM',
    reason: ''
  });

  const [triageResult, setTriageResult] = useState(null);
  const [modalAction, setModalAction] = useState(null); // { type: 'cancel' | 'complete', appointment }
  const [modalText, setModalText] = useState('');

  const filteredAppointments = useMemo(() => {
    return appointments.filter((a) => {
      if (filterStatus !== 'all' && a.status !== filterStatus) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          a.patient_name?.toLowerCase().includes(q) ||
          a.doctor_name?.toLowerCase().includes(q) ||
          a.reason?.toLowerCase().includes(q) ||
          a.doctor_specialization?.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [appointments, filterStatus, search]);

  async function handleRunTriage() {
    if (!form.reason.trim()) {
      onNotify('error', 'Enter symptoms or consultation reason first for AI triage.');
      return;
    }
    setBusy(true);
    try {
      const data = await api.runAiTriage({
        symptoms: form.reason,
        patient_id: user.role === 'patient' ? user.id : Number(form.patient_id)
      });
      setTriageResult(data.triage);
      if (data.triage.recommendedDoctor) {
        setForm((prev) => ({
          ...prev,
          doctor_id: data.triage.recommendedDoctor.id,
          time_slot: data.triage.suggestedSlots?.[0] || prev.time_slot
        }));
      }
    } catch (err) {
      onNotify('error', err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleBook(e) {
    e.preventDefault();
    setBusy(true);
    try {
      await api.bookAppointment({
        patient_id: user.role === 'patient' ? user.id : Number(form.patient_id),
        doctor_id: Number(form.doctor_id),
        appointment_date: form.appointment_date,
        time_slot: form.time_slot,
        reason: form.reason,
        ai_triage_level: triageResult?.triageLevel,
        ai_recommended_specialty: triageResult?.recommendedSpecialty
      });
      setForm((prev) => ({ ...prev, reason: '' }));
      setTriageResult(null);
      await onReload();
      onNotify('success', 'Appointment booked and recorded in appointment history.');
    } catch (err) {
      onNotify('error', err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleModalConfirm(e) {
    e.preventDefault();
    if (!modalAction) return;
    setBusy(true);
    try {
      if (modalAction.type === 'cancel') {
        await api.cancelAppointment(modalAction.appointment.id, modalText || 'Cancelled by user');
        onNotify('success', `Appointment #${modalAction.appointment.id} cancelled.`);
      } else {
        await api.completeAppointment(modalAction.appointment.id, modalText || 'Consultation completed.');
        onNotify('success', `Appointment #${modalAction.appointment.id} marked completed.`);
      }
      setModalAction(null);
      setModalText('');
      await onReload();
    } catch (err) {
      onNotify('error', err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="grid-2-1">
        {/* Book Appointment Form */}
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">
                <CalendarPlus size={18} color="#0d9488" />
                Book Clinical Appointment
              </h3>
              <p className="card-sub">Schedule consultations with AI-assisted symptom triage & slot conflict checking</p>
            </div>
          </div>

          <form onSubmit={handleBook}>
            <div className="form-grid">
              {user.role !== 'patient' && (
                <div className="field">
                  <label>Patient</label>
                  <select
                    required
                    value={form.patient_id}
                    onChange={(e) => setForm({ ...form, patient_id: Number(e.target.value) })}
                  >
                    {patients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.full_name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="field">
                <label>Healthcare Professional</label>
                <select
                  required
                  value={form.doctor_id}
                  onChange={(e) => setForm({ ...form, doctor_id: Number(e.target.value) })}
                >
                  {doctors
                    .filter((d) => d.status === 'active')
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.full_name} — {d.specialization}
                      </option>
                    ))}
                </select>
              </div>

              <div className="field">
                <label>Appointment Date</label>
                <input
                  type="date"
                  required
                  value={form.appointment_date}
                  onChange={(e) => setForm({ ...form, appointment_date: e.target.value })}
                />
              </div>

              <div className="field">
                <label>Time Slot</label>
                <select
                  required
                  value={form.time_slot}
                  onChange={(e) => setForm({ ...form, time_slot: e.target.value })}
                >
                  {TIME_SLOTS.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="field">
              <label>Symptoms / Consultation Reason</label>
              <textarea
                rows={2}
                required
                value={form.reason}
                onChange={(e) => setForm({ ...form, reason: e.target.value })}
                placeholder="Describe symptoms (e.g., intermittent palpitations, mild fever, shortness of breath, routine review)"
              />
            </div>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-ai" onClick={handleRunTriage} disabled={busy}>
                <Cpu size={15} />
                Run AI Triage & Recommend Doctor
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                <CalendarPlus size={15} />
                Confirm Booking
              </button>
            </div>
          </form>
        </div>

        {/* AI Triage Result Card */}
        <div className="ai-panel">
          <div className="card-header">
            <div>
              <h3 className="card-title">
                <Cpu size={18} color="#2563eb" />
                AI Triage Assistant
              </h3>
              <p className="card-sub">Matches symptoms & wearable risk to specialist priority</p>
            </div>
            {triageResult && (
              <span className={`badge badge-${triageResult.triageLevel.toLowerCase()}`}>
                {triageResult.triageLevel}
              </span>
            )}
          </div>

          {triageResult ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: '0.86rem' }}>
              <div>
                <strong>Recommended Specialty:</strong> {triageResult.recommendedSpecialty}
              </div>
              {triageResult.recommendedDoctor && (
                <div>
                  <strong>Suggested Physician:</strong> {triageResult.recommendedDoctor.full_name}
                </div>
              )}
              <div>
                <strong>Recommended Slots:</strong>{' '}
                <div className="pill-bar" style={{ marginTop: 6 }}>
                  {triageResult.suggestedSlots.map((slot) => (
                    <button
                      key={slot}
                      type="button"
                      className={`pill-btn ${form.time_slot === slot ? 'active' : ''}`}
                      onClick={() => setForm({ ...form, time_slot: slot })}
                    >
                      {slot}
                    </button>
                  ))}
                </div>
              </div>
              <div style={{ background: '#fff', padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', color: 'var(--text-secondary)' }}>
                {triageResult.rationale}
              </div>
            </div>
          ) : (
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.86rem', margin: 0 }}>
              Enter your symptoms in the booking form and click <strong>Run AI Triage</strong> to automatically
              route to the ideal specialist and urgency tier based on symptom keywords and latest wearable telemetry.
            </p>
          )}
        </div>
      </div>

      {/* Appointment History Table */}
      <div className="card">
        <div className="card-header" style={{ flexWrap: 'wrap' }}>
          <div>
            <h3 className="card-title">Appointment History & Queue</h3>
            <p className="card-sub">Complete record of scheduled, completed, and cancelled consultations</p>
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <div className="pill-bar">
              {['all', 'scheduled', 'completed', 'cancelled'].map((st) => (
                <button
                  key={st}
                  type="button"
                  className={`pill-btn ${filterStatus === st ? 'active' : ''}`}
                  onClick={() => setFilterStatus(st)}
                >
                  {st}
                </button>
              ))}
            </div>

            <div style={{ position: 'relative' }}>
              <Search size={14} style={{ position: 'absolute', left: 10, top: 10, color: 'var(--text-muted)' }} />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search doctor, patient, reason..."
                style={{
                  padding: '7px 10px 7px 30px',
                  border: '1px solid var(--border-strong)',
                  borderRadius: 8,
                  fontSize: '0.84rem'
                }}
              />
            </div>
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date & Time</th>
                <th>Patient</th>
                <th>Healthcare Professional</th>
                <th>Reason & Clinical Notes</th>
                <th>AI Triage</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredAppointments.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 24 }}>
                    No matching appointments found.
                  </td>
                </tr>
              ) : (
                filteredAppointments.map((appt) => (
                  <tr key={appt.id}>
                    <td>
                      <strong>{appt.appointment_date}</strong>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{appt.time_slot}</div>
                    </td>
                    <td>{appt.patient_name}</td>
                    <td>
                      <strong>{appt.doctor_name}</strong>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{appt.doctor_specialization}</div>
                    </td>
                    <td style={{ maxWidth: 320 }}>
                      <div>{appt.reason}</div>
                      {appt.notes && (
                        <div style={{ fontSize: '0.78rem', color: '#15803d', marginTop: 3 }}>
                          Note: {appt.notes}
                        </div>
                      )}
                      {appt.cancellation_reason && (
                        <div style={{ fontSize: '0.78rem', color: '#b91c1c', marginTop: 3 }}>
                          Cancelled: {appt.cancellation_reason}
                        </div>
                      )}
                    </td>
                    <td>
                      <span className={`badge badge-${appt.ai_triage_level.toLowerCase()}`}>
                        {appt.ai_triage_level}
                      </span>
                    </td>
                    <td>
                      <span className={`badge badge-${appt.status}`}>{appt.status}</span>
                    </td>
                    <td>
                      {appt.status === 'scheduled' ? (
                        <div style={{ display: 'flex', gap: 6 }}>
                          {(user.role === 'doctor' || user.role === 'admin') && (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => {
                                setModalAction({ type: 'complete', appointment: appt });
                                setModalText('Consultation completed; follow-up telemetry recommended.');
                              }}
                            >
                              <CheckCircle size={13} />
                              Complete
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => {
                              setModalAction({ type: 'cancel', appointment: appt });
                              setModalText('Rescheduling requested by patient/clinician.');
                            }}
                          >
                            <XCircle size={13} />
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>Archived</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Cancel / Complete Modal */}
      {modalAction && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <h3 style={{ margin: '0 0 6px' }}>
              {modalAction.type === 'cancel' ? 'Cancel Appointment' : 'Complete Consultation'}
            </h3>
            <p style={{ margin: '0 0 14px', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              {modalAction.appointment.patient_name} with {modalAction.appointment.doctor_name} on{' '}
              {modalAction.appointment.appointment_date} ({modalAction.appointment.time_slot})
            </p>
            <form onSubmit={handleModalConfirm}>
              <div className="field">
                <label>{modalAction.type === 'cancel' ? 'Cancellation Reason' : 'Clinical Consultation Notes'}</label>
                <textarea
                  rows={3}
                  required
                  value={modalText}
                  onChange={(e) => setModalText(e.target.value)}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setModalAction(null)}>
                  Close
                </button>
                <button
                  type="submit"
                  className={`btn ${modalAction.type === 'cancel' ? 'btn-danger' : 'btn-primary'}`}
                  disabled={busy}
                >
                  Confirm
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
