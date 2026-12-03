const TOKEN_KEY = 'pulsecare_token';

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export async function apiRequest(path, { method = 'GET', body, token } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const authToken = token || getStoredToken();
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const response = await fetch(path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(data.error || `Request failed (${response.status})`);
    err.status = response.status;
    throw err;
  }
  return data;
}

export const api = {
  health: () => apiRequest('/api/health'),
  login: (payload) => apiRequest('/api/auth/login', { method: 'POST', body: payload }),
  register: (payload) => apiRequest('/api/auth/register', { method: 'POST', body: payload }),
  me: () => apiRequest('/api/auth/me'),

  getDashboardSummary: () => apiRequest('/api/dashboard/summary'),
  getDoctors: () => apiRequest('/api/users/doctors'),
  getPatients: () => apiRequest('/api/users/patients'),
  getAllUsers: () => apiRequest('/api/users'),
  createUser: (payload) => apiRequest('/api/users', { method: 'POST', body: payload }),
  updateUserStatus: (id, status) => apiRequest(`/api/users/${id}/status`, { method: 'PATCH', body: { status } }),
  assignDoctor: (patientId, doctorId) =>
    apiRequest(`/api/users/${patientId}/assign-doctor`, { method: 'PATCH', body: { doctor_id: doctorId } }),

  getAppointments: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return apiRequest(`/api/appointments${qs ? `?${qs}` : ''}`);
  },
  runAiTriage: (payload) => apiRequest('/api/appointments/ai-triage', { method: 'POST', body: payload }),
  bookAppointment: (payload) => apiRequest('/api/appointments', { method: 'POST', body: payload }),
  cancelAppointment: (id, cancellation_reason) =>
    apiRequest(`/api/appointments/${id}/cancel`, { method: 'PATCH', body: { cancellation_reason } }),
  completeAppointment: (id, notes) =>
    apiRequest(`/api/appointments/${id}/complete`, { method: 'PATCH', body: { notes } }),

  getLatestVitals: (patientId) =>
    apiRequest(`/api/vitals/latest${patientId ? `?patientId=${patientId}` : ''}`),
  getVitalsHistory: (params = {}) => {
    const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null));
    const qs = new URLSearchParams(clean).toString();
    return apiRequest(`/api/vitals${qs ? `?${qs}` : ''}`);
  },
  submitManualVital: (payload) => apiRequest('/api/vitals', { method: 'POST', body: payload }),
  simulateVital: (payload) => apiRequest('/api/vitals/simulate', { method: 'POST', body: payload }),

  getThresholds: (patientId) =>
    apiRequest(`/api/thresholds${patientId ? `?patientId=${patientId}` : ''}`),
  updateThresholds: (payload) => apiRequest('/api/thresholds', { method: 'PUT', body: payload }),
  resetPatientThresholds: (patientId) =>
    apiRequest(`/api/thresholds/patient/${patientId}`, { method: 'DELETE' }),

  getAlerts: (params = {}) => {
    const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null));
    const qs = new URLSearchParams(clean).toString();
    return apiRequest(`/api/alerts${qs ? `?${qs}` : ''}`);
  },
  acknowledgeAlert: (id, resolution_note) =>
    apiRequest(`/api/alerts/${id}/acknowledge`, { method: 'PATCH', body: { resolution_note } }),

  getReports: (patientId) =>
    apiRequest(`/api/reports${patientId ? `?patientId=${patientId}` : ''}`),
  generateReport: (payload) => apiRequest('/api/reports/generate', { method: 'POST', body: payload })
};
