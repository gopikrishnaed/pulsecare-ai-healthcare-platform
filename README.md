# PulseCare AI — Healthcare Appointment and Remote Patient Monitoring Platform

**Team 4 Mini Project (DevOps & Full-Stack Healthcare Application)**  
Team Members:
- Gopi Krishna E D (`2024510063`)
- Pranavi A (`2024510009`)
- Anu K (`2024510010`)
- Deiva Prithvi Raaj P (`2024510060`)
- Nitish Kannan R (`2024510008`)

Repository: `https://github.com/gopikrishnaed/pulsecare-ai-healthcare-platform`

---

## Overview

**PulseCare AI** is a full-stack, containerized healthcare platform designed to unify clinical appointment scheduling with continuous simulated wearable patient monitoring. It features a local AI clinical & triage engine, configurable physiological reference thresholds, real-time clinician alerts, periodic AI health reporting, and strict role-based access control (**Administrator**, **Doctor**, **Patient**).

## Key Features & Requirements Coverage

1. **User & Clinician Registration** — Self-registration for Patients and Healthcare Professionals (with specialization & license metadata) plus Admin account provisioning.
2. **Appointment Booking & Cancellation** — Conflict-checked scheduling with AI symptom triage routing and cancellation reasons.
3. **Appointment History** — Searchable, filterable record of scheduled, completed, and cancelled visits with clinician notes.
4. **Wearable Vitals Simulation** — Real-time simulator generating Heart Rate, Body Temperature, Oxygen Saturation (SpO2), Blood Pressure, and Respiratory Rate across physiological profiles (`normal`, `tachycardia`, `fever`, `hypoxia`, `hypertensive`, `random`) plus manual reading entry.
5. **Live Monitoring Dashboard** — KPI cards, interactive SVG time-series telemetry charts with reference threshold bands, and a composite AI Clinical Risk Score.
6. **Configurable Reference Limits** — Admin/Doctor editor for global defaults and per-patient overrides.
7. **Clinical Alerts Engine** — Automatic warning/critical alerts generated when readings cross configured limits, with clinician acknowledgement workflow.
8. **Patient Monitoring History** — Filterable telemetry audit log with out-of-range highlighting and CSV export.
9. **Periodic Health Monitoring Reports** — Automated Daily, Weekly, and Monthly summaries with aggregate statistics, AI narrative synthesis, recommendations, JSON download, and print/PDF support.
10. **Role-Based Access Control (RBAC)** — JWT-authenticated backend middleware and role-scoped UI views for Admins, Doctors, and Patients.

---

## Technology Stack

- **Frontend:** React 18, Vite 5, Lucide React Icons, Custom SVG Telemetry Charts
- **Backend:** Node.js 20, Express.js, Helmet, CORS, Morgan, JSON Web Tokens (JWT)
- **Database:** SQLite (`sql.js` WebAssembly engine with persistent `.sqlite` file storage)
- **AI Engine:** Local deterministic clinical scoring (NEWS2-inspired risk index, trend velocity detection, symptom-to-specialty NLP triage, and clinical narrative generation)
- **DevOps:** Multi-stage `Dockerfile`, `docker-compose.yml`, GitHub Actions CI/CD (`.github/workflows/ci.yml`), `/api/health` endpoint, Node built-in `node:test` integration suite

---

## Local Development Setup

### Prerequisites
- Node.js 20+ and npm 10+

### 1. Install dependencies
```bash
npm run install:all
```

### 2. Run Backend & Frontend in development
In Terminal 1 (API server on port `5000`):
```bash
npm run dev:server
```
In Terminal 2 (Vite UI on port `5173`):
```bash
npm run dev:client
```
Open `http://localhost:5173`.

### 3. Production Build & Single-Server Run
```bash
npm run build
npm start
```
The Express server serves the built React app at `http://localhost:5000`.

### 4. Lint & Automated Tests
```bash
npm run lint
npm test
```

---

## Docker Deployment

```bash
docker compose up --build -d
```
Access the containerized application at `http://localhost:5000` and verify health at `http://localhost:5000/api/health`.

---

## Demo Accounts (Seeded Automatically)

| Role | Email | Password |
| :--- | :--- | :--- |
| Administrator | `admin@pulsecare.ai` | `Admin@123` |
| Doctor (Cardiology) | `doctor@pulsecare.ai` | `Doctor@123` |
| Patient | `patient@pulsecare.ai` | `Patient@123` |
