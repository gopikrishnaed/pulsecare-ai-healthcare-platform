import json
import os
import re
from pathlib import Path

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn
from docx.shared import Inches, Pt, RGBColor

ROOT = Path(__file__).resolve().parent.parent
CONFIG_PATH = ROOT / "scripts" / "team_config.json"
SCREENSHOTS_DIR = ROOT / "screenshots"
REPORTS_DIR = ROOT / "reports"

SCREENSHOT_ITEMS = [
    (
        "01-login-and-registration.png",
        "Figure 1: Authentication Portal — Patient & Healthcare Professional Registration and Role-Based Demo Access",
    ),
    (
        "02-patient-monitoring-dashboard.png",
        "Figure 2: Live Remote Patient Monitoring Dashboard, Wearable Telemetry Simulator, Reference Band Chart & AI Clinical Risk Score",
    ),
    (
        "03-appointments-ai-triage.png",
        "Figure 3: Appointment Scheduling, AI Symptom Triage Assistant & Complete Appointment History",
    ),
    (
        "04-doctor-alerts-and-thresholds.png",
        "Figure 4: Doctor Portal — Healthcare Professional Clinical Alerts Console & Configurable Reference Limits",
    ),
    (
        "05-monitoring-history-and-reports.png",
        "Figure 5: Periodic AI Health Monitoring Report & Patient Telemetry Monitoring History",
    ),
    (
        "06-admin-users-and-rbac.png",
        "Figure 6: Administrator Portal — User Provisioning, Patient Roster & RBAC Permissions Matrix",
    ),
    (
        "07-admin-overview-audit.png",
        "Figure 7: Administrator Executive Overview & System Compliance Audit Trail",
    ),
]


def set_cell_shading(cell, fill_hex: str):
    shading = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{fill_hex}"/>')
    cell._tc.get_or_add_tcPr().append(shading)


def add_heading_styled(doc: Document, text: str, level: int = 1):
    p = doc.add_heading(text, level=level)
    for run in p.runs:
        run.font.color.rgb = RGBColor(0x0F, 0x76, 0x6E) if level == 1 else RGBColor(0x0F, 0x17, 0x2A)
        run.font.name = "Calibri"
    return p


def add_styled_table(doc: Document, headers: list[str], rows: list[list[str]]):
    table = doc.add_table(rows=1, cols=len(headers))
    table.style = "Table Grid"
    table.alignment = WD_TABLE_ALIGNMENT.CENTER

    hdr_cells = table.rows[0].cells
    for idx, heading in enumerate(headers):
        hdr_cells[idx].text = ""
        run = hdr_cells[idx].paragraphs[0].add_run(heading)
        run.bold = True
        run.font.size = Pt(10)
        run.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
        set_cell_shading(hdr_cells[idx], "0F172A")

    for r_idx, row_vals in enumerate(rows):
        row_cells = table.add_row().cells
        bg = "F8FAFC" if r_idx % 2 == 1 else "FFFFFF"
        for c_idx, val in enumerate(row_vals):
            row_cells[c_idx].text = ""
            run = row_cells[c_idx].paragraphs[0].add_run(str(val))
            run.font.size = Pt(9.5)
            set_cell_shading(row_cells[c_idx], bg)

    doc.add_paragraph()
    return table


def build_report_for_member(config: dict, submitting_member: dict):
    doc = Document()

    for section in doc.sections:
        section.top_margin = Inches(0.75)
        section.bottom_margin = Inches(0.75)
        section.left_margin = Inches(0.8)
        section.right_margin = Inches(0.8)

    normal_style = doc.styles["Normal"]
    normal_style.font.name = "Calibri"
    normal_style.font.size = Pt(10.5)
    normal_style.font.color.rgb = RGBColor(0x1E, 0x29, 0x3B)

    # Title Banner
    title_p = doc.add_paragraph()
    title_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r_sub = title_p.add_run("MINI PROJECT REPORT — " + config["team_name"].upper() + "\n")
    r_sub.bold = True
    r_sub.font.size = Pt(11)
    r_sub.font.color.rgb = RGBColor(0x0D, 0x94, 0x88)

    r_title = title_p.add_run(config["project_title"])
    r_title.bold = True
    r_title.font.size = Pt(17)
    r_title.font.color.rgb = RGBColor(0x0F, 0x17, 0x2A)

    # Section: Every Team Member Name and Roll Number
    add_heading_styled(doc, "Every Team Member Name and Roll Number", level=1)
    member_rows = [[str(i + 1), m["name"], m["roll_number"]] for i, m in enumerate(config["members"])]
    add_styled_table(doc, ["S.No.", "Team Member Name", "Roll Number"], member_rows)

    # Section: Name and Roll Number of Submitting Member
    add_heading_styled(doc, "Name and Roll Number of the Member Who Is Submitting the Report", level=1)
    p_sub = doc.add_paragraph()
    p_sub.add_run("Name: ").bold = True
    p_sub.add_run(f"{submitting_member['name']}\n")
    p_sub.add_run("Roll Number: ").bold = True
    p_sub.add_run(f"{submitting_member['roll_number']}\n")
    p_sub.add_run("Team: ").bold = True
    p_sub.add_run(config["team_name"])

    # Section: GitHub Link for the Project
    add_heading_styled(doc, "GitHub Link for the Project", level=1)
    p_git = doc.add_paragraph()
    p_git.add_run("Repository URL: ").bold = True
    r_url = p_git.add_run(submitting_member["github_url"])
    r_url.font.color.rgb = RGBColor(0x25, 0x63, 0xEB)
    r_url.underline = True

    # Section: Aim
    add_heading_styled(doc, "Aim", level=1)
    doc.add_paragraph(
        "To design, develop, containerize, and automate testing for PulseCare AI, an AI-Powered Healthcare "
        "Appointment and Remote Patient Monitoring Platform. The system streamlines clinical appointment "
        "scheduling with AI symptom triage while continuously ingesting simulated wearable device health "
        "telemetry (heart rate, body temperature, oxygen saturation, blood pressure, and respiratory rate), "
        "evaluating readings against configurable clinical reference limits, generating real-time alerts for "
        "healthcare professionals, maintaining full appointment and monitoring histories, producing periodic "
        "AI-summarized health reports, and enforcing strict role-based access control (RBAC) across "
        "Administrators, Doctors, and Patients."
    )

    # Section: Tools
    add_heading_styled(doc, "Tools", level=1)
    tools_rows = [
        ["Frontend UI & Charts", "React 18, Vite 5, Lucide React Icons, Custom SVG Telemetry Charts, CSS3"],
        ["Backend API Server", "Node.js 20, Express.js, Helmet, CORS, Morgan, JSON Web Tokens (JWT), Crypto Scrypt"],
        ["Database Persistence", "SQLite (sql.js WebAssembly SQL engine with persistent .sqlite storage)"],
        ["AI Clinical & Triage Engine", "Built-in local AI engine (NEWS2-inspired risk scoring, trend detection, NLP triage, report narrative synthesis)"],
        ["Containerization & DevOps", "Docker (multi-stage Dockerfile), Docker Compose, GitHub Actions CI/CD (.github/workflows/ci.yml)"],
        ["Testing & Verification", "Node.js built-in test runner (node:test & node:assert), /api/health endpoint, Headless Chrome/Puppeteer"],
        ["Version Control", "Git & GitHub"],
    ]
    add_styled_table(doc, ["Category", "Tools & Technologies Used"], tools_rows)

    # Section: Modules
    add_heading_styled(doc, "Modules", level=1)
    modules = [
        (
            "1. Authentication, Registration & Role-Based Access Control (RBAC) Module",
            "Supports registration for both Patients and Healthcare Professionals (specialization, department, license number) "
            "plus Administrator account management. Uses scrypt password hashing and JWT tokens with backend RBAC middleware "
            "enforcing distinct privileges for Administrators, Doctors, and Patients."
        ),
        (
            "2. AI Triage & Appointment Management Module",
            "Allows patients and clinicians to book appointments with slot conflict detection, run AI symptom triage to "
            "recommend the right medical specialty and urgency tier (Routine, Priority, Urgent), cancel appointments with "
            "documented reasons, mark visits complete with clinical notes, and inspect full searchable appointment history."
        ),
        (
            "3. Wearable Telemetry Simulator & Live Monitoring Dashboard",
            "Simulates continuous wearable readings (Heart Rate, Body Temperature, Oxygen Saturation, Blood Pressure, and "
            "Respiratory Rate) across physiological profiles (Normal, Tachycardia, Fever, Hypoxia, Hypertensive, Random) plus "
            "manual reading entry. Displays real-time KPIs, interactive reference-band SVG trend charts, and a 0-100 AI Clinical Risk Score."
        ),
        (
            "4. Configurable Reference Limits & Clinical Alerts Engine",
            "Enables Doctors and Administrators to configure global and per-patient normal/critical thresholds. Every incoming "
            "reading is evaluated against active limits; out-of-range readings automatically create warning or critical alerts "
            "for healthcare professionals with an Acknowledge & Resolve workflow."
        ),
        (
            "5. Monitoring History & Periodic AI Health Reports Module",
            "Maintains persistent patient monitoring history with status filtering and CSV export. Generates Daily, Weekly, and "
            "Monthly periodic monitoring reports computing vital min/max/avg statistics, stability index, AI narrative insights, "
            "and actionable recommendations with print/PDF and JSON export."
        ),
        (
            "6. DevOps CI/CD, Containerization & Automated Verification Module",
            "Packages the frontend and backend into a multi-stage Docker container orchestrated with docker-compose.yml, exposes "
            "a live /api/health endpoint, and executes automated lint, integration tests, React build, and Docker smoke checks "
            "via GitHub Actions CI/CD."
        ),
    ]
    for title, desc in modules:
        p = doc.add_paragraph()
        p.paragraph_format.space_after = Pt(6)
        r = p.add_run(title + "\n")
        r.bold = True
        r.font.color.rgb = RGBColor(0x0F, 0x17, 0x2A)
        p.add_run(desc)

    # Section: Output Screenshots
    add_heading_styled(doc, "Output Screenshots", level=1)
    for filename, caption in SCREENSHOT_ITEMS:
        img_path = SCREENSHOTS_DIR / filename
        if img_path.exists():
            p_cap = doc.add_paragraph()
            p_cap.paragraph_format.space_before = Pt(8)
            p_cap.paragraph_format.space_after = Pt(3)
            rc = p_cap.add_run(caption)
            rc.bold = True
            rc.font.size = Pt(9.5)
            rc.font.color.rgb = RGBColor(0x33, 0x41, 0x55)

            p_img = doc.add_paragraph()
            p_img.alignment = WD_ALIGN_PARAGRAPH.CENTER
            p_img.add_run().add_picture(str(img_path), width=Inches(6.4))

    # Section: Conclusion
    add_heading_styled(doc, "Conclusion", level=1)
    doc.add_paragraph(
        "PulseCare AI successfully fulfills all functional, clinical, AI, and DevOps objectives defined for the "
        "AI-Powered Healthcare Appointment and Remote Patient Monitoring Platform. The system demonstrates seamless "
        "integration between patient/doctor registration, AI-triaged appointment scheduling, simulated wearable vitals "
        "streaming, configurable threshold breach alerting, persistent monitoring history, automated periodic clinical "
        "report generation, and strict three-tier RBAC across Administrators, Doctors, and Patients. Containerization "
        "with Docker and automated validation through GitHub Actions CI/CD ensure reproducible deployment and continuous "
        "software quality across team environments."
    )

    safe_name = re.sub(r"[^A-Za-z0-9]+", "_", submitting_member["name"]).strip("_")
    out_path = REPORTS_DIR / f"Team4_Report_{safe_name}.docx"
    doc.save(str(out_path))
    return out_path


def write_markdown_master(config: dict):
    md_path = REPORTS_DIR / "Team4_Project_Report.md"
    lines = [
        f"# {config['project_title']}",
        "",
        f"**Team:** {config['team_name']}",
        "",
        "## Every Team Member Name and Roll Number",
        "| S.No. | Team Member Name | Roll Number |",
        "| :--- | :--- | :--- |",
    ]
    for i, m in enumerate(config["members"], start=1):
        lines.append(f"| {i} | {m['name']} | {m['roll_number']} |")

    lines.extend([
        "",
        "## Name and Roll Number of the Member Who Is Submitting the Report",
        "- Name: `[Individual Student Name]`",
        "- Roll Number: `[Individual Roll Number]`",
        "",
        "## GitHub Link for the Project",
        "- Repository URL: `https://github.com/<your-github-username>/pulsecare-ai-healthcare-platform`",
        "",
        "## Aim",
        "To design, develop, containerize, and automate testing for **PulseCare AI**, an AI-Powered Healthcare Appointment and Remote Patient Monitoring Platform covering patient/clinician registration, appointment scheduling and history, wearable vitals simulation (heart rate, temperature, SpO2), configurable threshold alerting, monitoring history, periodic health reports, and role-based access control for Administrators, Doctors, and Patients.",
        "",
        "## Tools",
        "- **Frontend:** React 18, Vite 5, Lucide React, Custom SVG Telemetry Charts, CSS3",
        "- **Backend:** Node.js 20, Express.js, Helmet, CORS, Morgan, JWT, Node Crypto Scrypt",
        "- **Database:** SQLite (`sql.js`)",
        "- **AI Engine:** Local deterministic clinical risk scoring, trend detection, NLP symptom triage, and narrative reporting",
        "- **DevOps & Testing:** Docker, Docker Compose, GitHub Actions CI/CD, `node:test`, `/api/health`, Headless Chrome",
        "",
        "## Modules",
        "1. **Authentication, Registration & RBAC Module** — Patient/Doctor registration, Admin user management, JWT auth, and 3-tier role permissions.",
        "2. **AI Triage & Appointment Management Module** — Booking with slot conflict detection, AI specialty/urgency routing, cancellation, completion notes, and appointment history.",
        "3. **Wearable Telemetry Simulator & Monitoring Dashboard** — Multi-profile wearable simulator + manual entry, live vital KPI cards, threshold-band SVG charts, and AI risk score.",
        "4. **Configurable Reference Limits & Clinical Alerts Engine** — Global/per-patient limit editor and automated alert creation + clinician acknowledgement.",
        "5. **Monitoring History & Periodic Health Reports Module** — Filterable telemetry history with CSV export and Daily/Weekly/Monthly AI reports.",
        "6. **DevOps CI/CD & Containerization Module** — Multi-stage `Dockerfile`, `docker-compose.yml`, GitHub Actions CI/CD pipeline, and automated API integration tests.",
        "",
        "## Output Screenshots",
    ])
    for filename, caption in SCREENSHOT_ITEMS:
        lines.append(f"### {caption}")
        lines.append(f"![{caption}](../screenshots/{filename})")
        lines.append("")

    lines.extend([
        "## Conclusion",
        "PulseCare AI delivers a complete, tested, and containerized remote patient monitoring and appointment scheduling platform fulfilling all 10 application requirements with built-in AI triage, clinical risk assessment, and DevOps automation.",
        "",
    ])
    md_path.write_text("\n".join(lines), encoding="utf-8")
    return md_path


def main():
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    config = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
    md_out = write_markdown_master(config)
    print(f"Generated Markdown report: {md_out}")
    for member in config["members"]:
        docx_out = build_report_for_member(config, member)
        print(f"Generated Word report: {docx_out}")


if __name__ == "__main__":
    main()
