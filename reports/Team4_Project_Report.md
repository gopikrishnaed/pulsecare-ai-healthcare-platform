# AI-Powered Healthcare Appointment and Remote Patient Monitoring Platform (PulseCare AI)

**Team:** Team 4

## Every Team Member Name and Roll Number
| S.No. | Team Member Name | Roll Number |
| :--- | :--- | :--- |
| 1 | Gopi Krishna E D | 2024510063 |
| 2 | Pranavi A | 2024510009 |
| 3 | Anu K | 2024510010 |
| 4 | Deiva Prithvi Raaj P | 2024510060 |
| 5 | Nitish Kannan R | 2024510008 |

## Name and Roll Number of the Member Who Is Submitting the Report
- Name: `[Individual Student Name]`
- Roll Number: `[Individual Roll Number]`

## GitHub Link for the Project
- Repository URL: `https://github.com/<your-github-username>/pulsecare-ai-healthcare-platform`

## Aim
To design, develop, containerize, and automate testing for **PulseCare AI**, an AI-Powered Healthcare Appointment and Remote Patient Monitoring Platform covering patient/clinician registration, appointment scheduling and history, wearable vitals simulation (heart rate, temperature, SpO2), configurable threshold alerting, monitoring history, periodic health reports, and role-based access control for Administrators, Doctors, and Patients.

## Tools
- **Frontend:** React 18, Vite 5, Lucide React, Custom SVG Telemetry Charts, CSS3
- **Backend:** Node.js 20, Express.js, Helmet, CORS, Morgan, JWT, Node Crypto Scrypt
- **Database:** SQLite (`sql.js`)
- **AI Engine:** Local deterministic clinical risk scoring, trend detection, NLP symptom triage, and narrative reporting
- **DevOps & Testing:** Docker, Docker Compose, GitHub Actions CI/CD, `node:test`, `/api/health`, Headless Chrome

## Modules
1. **Authentication, Registration & RBAC Module** — Patient/Doctor registration, Admin user management, JWT auth, and 3-tier role permissions.
2. **AI Triage & Appointment Management Module** — Booking with slot conflict detection, AI specialty/urgency routing, cancellation, completion notes, and appointment history.
3. **Wearable Telemetry Simulator & Monitoring Dashboard** — Multi-profile wearable simulator + manual entry, live vital KPI cards, threshold-band SVG charts, and AI risk score.
4. **Configurable Reference Limits & Clinical Alerts Engine** — Global/per-patient limit editor and automated alert creation + clinician acknowledgement.
5. **Monitoring History & Periodic Health Reports Module** — Filterable telemetry history with CSV export and Daily/Weekly/Monthly AI reports.
6. **DevOps CI/CD & Containerization Module** — Multi-stage `Dockerfile`, `docker-compose.yml`, GitHub Actions CI/CD pipeline, and automated API integration tests.

## Output Screenshots
### Figure 1: Authentication Portal — Patient & Healthcare Professional Registration and Role-Based Demo Access
![Figure 1: Authentication Portal — Patient & Healthcare Professional Registration and Role-Based Demo Access](../screenshots/01-login-and-registration.png)

### Figure 2: Live Remote Patient Monitoring Dashboard, Wearable Telemetry Simulator, Reference Band Chart & AI Clinical Risk Score
![Figure 2: Live Remote Patient Monitoring Dashboard, Wearable Telemetry Simulator, Reference Band Chart & AI Clinical Risk Score](../screenshots/02-patient-monitoring-dashboard.png)

### Figure 3: Appointment Scheduling, AI Symptom Triage Assistant & Complete Appointment History
![Figure 3: Appointment Scheduling, AI Symptom Triage Assistant & Complete Appointment History](../screenshots/03-appointments-ai-triage.png)

### Figure 4: Doctor Portal — Healthcare Professional Clinical Alerts Console & Configurable Reference Limits
![Figure 4: Doctor Portal — Healthcare Professional Clinical Alerts Console & Configurable Reference Limits](../screenshots/04-doctor-alerts-and-thresholds.png)

### Figure 5: Periodic AI Health Monitoring Report & Patient Telemetry Monitoring History
![Figure 5: Periodic AI Health Monitoring Report & Patient Telemetry Monitoring History](../screenshots/05-monitoring-history-and-reports.png)

### Figure 6: Administrator Portal — User Provisioning, Patient Roster & RBAC Permissions Matrix
![Figure 6: Administrator Portal — User Provisioning, Patient Roster & RBAC Permissions Matrix](../screenshots/06-admin-users-and-rbac.png)

### Figure 7: Administrator Executive Overview & System Compliance Audit Trail
![Figure 7: Administrator Executive Overview & System Compliance Audit Trail](../screenshots/07-admin-overview-audit.png)

## Conclusion
PulseCare AI delivers a complete, tested, and containerized remote patient monitoring and appointment scheduling platform fulfilling all 10 application requirements with built-in AI triage, clinical risk assessment, and DevOps automation.
