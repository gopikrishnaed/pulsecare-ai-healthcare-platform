import fs from 'node:fs';
import path from 'node:path';
import initSqlJs from 'sql.js';

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('admin', 'doctor', 'patient')),
  phone TEXT DEFAULT '',
  specialization TEXT DEFAULT '',
  department TEXT DEFAULT '',
  license_no TEXT DEFAULT '',
  age INTEGER DEFAULT NULL,
  gender TEXT DEFAULT '',
  assigned_doctor_id INTEGER DEFAULT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'inactive')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (assigned_doctor_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS reference_limits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  patient_id INTEGER DEFAULT NULL,
  metric TEXT NOT NULL,
  label TEXT NOT NULL,
  unit TEXT NOT NULL,
  min_normal REAL NOT NULL,
  max_normal REAL NOT NULL,
  min_critical REAL NOT NULL,
  max_critical REAL NOT NULL,
  updated_by INTEGER DEFAULT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (patient_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS appointments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  patient_id INTEGER NOT NULL,
  doctor_id INTEGER NOT NULL,
  appointment_date TEXT NOT NULL,
  time_slot TEXT NOT NULL,
  reason TEXT NOT NULL,
  ai_triage_level TEXT NOT NULL DEFAULT 'Routine' CHECK(ai_triage_level IN ('Routine', 'Priority', 'Urgent')),
  ai_recommended_specialty TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK(status IN ('scheduled', 'completed', 'cancelled')),
  notes TEXT DEFAULT '',
  cancellation_reason TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (patient_id) REFERENCES users(id),
  FOREIGN KEY (doctor_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS vital_readings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  patient_id INTEGER NOT NULL,
  device_id TEXT NOT NULL DEFAULT 'WEARABLE-SIM-01',
  heart_rate REAL NOT NULL,
  temperature REAL NOT NULL,
  spo2 REAL NOT NULL,
  bp_systolic REAL NOT NULL DEFAULT 118,
  bp_diastolic REAL NOT NULL DEFAULT 76,
  respiratory_rate REAL NOT NULL DEFAULT 16,
  simulation_profile TEXT NOT NULL DEFAULT 'normal',
  status TEXT NOT NULL DEFAULT 'normal' CHECK(status IN ('normal', 'warning', 'critical')),
  breached_metrics TEXT NOT NULL DEFAULT '[]',
  ai_risk_score INTEGER NOT NULL DEFAULT 0,
  ai_risk_level TEXT NOT NULL DEFAULT 'Low',
  recorded_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (patient_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS alerts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  patient_id INTEGER NOT NULL,
  reading_id INTEGER NOT NULL,
  doctor_id INTEGER DEFAULT NULL,
  severity TEXT NOT NULL CHECK(severity IN ('warning', 'critical')),
  metric TEXT NOT NULL,
  metric_value REAL NOT NULL,
  reference_range TEXT NOT NULL,
  message TEXT NOT NULL,
  acknowledged INTEGER NOT NULL DEFAULT 0,
  acknowledged_by INTEGER DEFAULT NULL,
  resolution_note TEXT DEFAULT '',
  acknowledged_at TEXT DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (patient_id) REFERENCES users(id),
  FOREIGN KEY (reading_id) REFERENCES vital_readings(id),
  FOREIGN KEY (doctor_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS monitoring_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  patient_id INTEGER NOT NULL,
  generated_by INTEGER NOT NULL,
  period_label TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  total_readings INTEGER NOT NULL DEFAULT 0,
  out_of_range_count INTEGER NOT NULL DEFAULT 0,
  critical_count INTEGER NOT NULL DEFAULT 0,
  summary_metrics TEXT NOT NULL DEFAULT '{}',
  ai_narrative TEXT NOT NULL,
  ai_recommendations TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (patient_id) REFERENCES users(id),
  FOREIGN KEY (generated_by) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER DEFAULT NULL,
  action TEXT NOT NULL,
  details TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`;

export class DatabaseManager {
  constructor(dbPath = ':memory:') {
    this.dbPath = dbPath;
    this.db = null;
  }

  async init() {
    const SQL = await initSqlJs();
    if (this.dbPath !== ':memory:' && fs.existsSync(this.dbPath)) {
      const fileBuffer = fs.readFileSync(this.dbPath);
      this.db = new SQL.Database(fileBuffer);
    } else {
      this.db = new SQL.Database();
    }
    this.db.run('PRAGMA foreign_keys = ON;');
    this.db.exec(SCHEMA_SQL);
    this.persist();
    return this;
  }

  persist() {
    if (!this.db || this.dbPath === ':memory:') return;
    const dir = path.dirname(this.dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const data = this.db.export();
    fs.writeFileSync(this.dbPath, Buffer.from(data));
  }

  sanitize(params = []) {
    return params.map((value) => (value === undefined ? null : value));
  }

  run(sql, params = []) {
    this.db.run(sql, this.sanitize(params));
    const lastIdRow = this.get('SELECT last_insert_rowid() AS id');
    const changesRow = this.get('SELECT changes() AS changes');
    this.persist();
    return {
      lastInsertRowid: lastIdRow ? lastIdRow.id : null,
      changes: changesRow ? changesRow.changes : 0
    };
  }

  get(sql, params = []) {
    const stmt = this.db.prepare(sql);
    try {
      stmt.bind(this.sanitize(params));
      if (stmt.step()) {
        return stmt.getAsObject();
      }
      return null;
    } finally {
      stmt.free();
    }
  }

  all(sql, params = []) {
    const stmt = this.db.prepare(sql);
    const rows = [];
    try {
      stmt.bind(this.sanitize(params));
      while (stmt.step()) {
        rows.push(stmt.getAsObject());
      }
      return rows;
    } finally {
      stmt.free();
    }
  }

  exec(sql) {
    this.db.exec(sql);
    this.persist();
  }

  close() {
    if (this.db) {
      this.persist();
      this.db.close();
      this.db = null;
    }
  }
}
