import express from 'express';

export function createDashboardRouter(db, { requireAuth }) {
  const router = express.Router();

  router.get('/summary', requireAuth, (req, res) => {
    const role = req.user.role;
    const isPatient = role === 'patient';
    const isDoctor = role === 'doctor';

    const patientsCount = db.get("SELECT COUNT(*) AS count FROM users WHERE role = 'patient'")?.count || 0;
    const doctorsCount = db.get("SELECT COUNT(*) AS count FROM users WHERE role = 'doctor'")?.count || 0;

    let scheduledAppointments = 0;
    let totalAppointments = 0;
    let openAlerts = 0;
    let criticalAlerts = 0;
    let totalReadings = 0;
    let reportsCount = 0;

    if (isPatient) {
      scheduledAppointments =
        db.get("SELECT COUNT(*) AS count FROM appointments WHERE patient_id = ? AND status = 'scheduled'", [
          req.user.id
        ])?.count || 0;
      totalAppointments =
        db.get('SELECT COUNT(*) AS count FROM appointments WHERE patient_id = ?', [req.user.id])?.count || 0;
      openAlerts =
        db.get('SELECT COUNT(*) AS count FROM alerts WHERE patient_id = ? AND acknowledged = 0', [req.user.id])
          ?.count || 0;
      criticalAlerts =
        db.get(
          "SELECT COUNT(*) AS count FROM alerts WHERE patient_id = ? AND acknowledged = 0 AND severity = 'critical'",
          [req.user.id]
        )?.count || 0;
      totalReadings =
        db.get('SELECT COUNT(*) AS count FROM vital_readings WHERE patient_id = ?', [req.user.id])?.count || 0;
      reportsCount =
        db.get('SELECT COUNT(*) AS count FROM monitoring_reports WHERE patient_id = ?', [req.user.id])?.count || 0;
    } else if (isDoctor) {
      scheduledAppointments =
        db.get("SELECT COUNT(*) AS count FROM appointments WHERE doctor_id = ? AND status = 'scheduled'", [
          req.user.id
        ])?.count || 0;
      totalAppointments =
        db.get('SELECT COUNT(*) AS count FROM appointments WHERE doctor_id = ?', [req.user.id])?.count || 0;
      openAlerts = db.get('SELECT COUNT(*) AS count FROM alerts WHERE acknowledged = 0')?.count || 0;
      criticalAlerts =
        db.get("SELECT COUNT(*) AS count FROM alerts WHERE acknowledged = 0 AND severity = 'critical'")?.count || 0;
      totalReadings = db.get('SELECT COUNT(*) AS count FROM vital_readings')?.count || 0;
      reportsCount = db.get('SELECT COUNT(*) AS count FROM monitoring_reports')?.count || 0;
    } else {
      scheduledAppointments =
        db.get("SELECT COUNT(*) AS count FROM appointments WHERE status = 'scheduled'")?.count || 0;
      totalAppointments = db.get('SELECT COUNT(*) AS count FROM appointments')?.count || 0;
      openAlerts = db.get('SELECT COUNT(*) AS count FROM alerts WHERE acknowledged = 0')?.count || 0;
      criticalAlerts =
        db.get("SELECT COUNT(*) AS count FROM alerts WHERE acknowledged = 0 AND severity = 'critical'")?.count || 0;
      totalReadings = db.get('SELECT COUNT(*) AS count FROM vital_readings')?.count || 0;
      reportsCount = db.get('SELECT COUNT(*) AS count FROM monitoring_reports')?.count || 0;
    }

    const auditLogs =
      role === 'admin'
        ? db.all(
            `SELECT l.*, u.full_name AS actor_name, u.role AS actor_role
             FROM audit_logs l
             LEFT JOIN users u ON l.user_id = u.id
             ORDER BY l.id DESC LIMIT 20`
          )
        : [];

    return res.json({
      role,
      metrics: {
        patientsCount,
        doctorsCount,
        scheduledAppointments,
        totalAppointments,
        openAlerts,
        criticalAlerts,
        totalReadings,
        reportsCount
      },
      auditLogs
    });
  });

  return router;
}
