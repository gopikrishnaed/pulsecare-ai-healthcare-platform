import express from 'express';

export function createAlertsRouter(db, { requireAuth, requireRole }) {
  const router = express.Router();

  router.get('/', requireAuth, (req, res) => {
    const { patientId, acknowledged, severity } = req.query;
    const conditions = [];
    const params = [];

    if (req.user.role === 'patient') {
      conditions.push('a.patient_id = ?');
      params.push(req.user.id);
    } else if (patientId) {
      conditions.push('a.patient_id = ?');
      params.push(Number(patientId));
    }

    if (acknowledged === '0' || acknowledged === 'false') {
      conditions.push('a.acknowledged = 0');
    } else if (acknowledged === '1' || acknowledged === 'true') {
      conditions.push('a.acknowledged = 1');
    }

    if (severity && ['warning', 'critical'].includes(severity)) {
      conditions.push('a.severity = ?');
      params.push(severity);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const alerts = db.all(
      `SELECT a.*,
              p.full_name AS patient_name, p.email AS patient_email,
              d.full_name AS assigned_doctor_name,
              ack.full_name AS acknowledged_by_name
       FROM alerts a
       JOIN users p ON a.patient_id = p.id
       LEFT JOIN users d ON a.doctor_id = d.id
       LEFT JOIN users ack ON a.acknowledged_by = ack.id
       ${whereClause}
       ORDER BY a.acknowledged ASC, CASE a.severity WHEN 'critical' THEN 1 ELSE 2 END, a.created_at DESC, a.id DESC
       LIMIT 150`,
      params
    );

    const openCountRow =
      req.user.role === 'patient'
        ? db.get('SELECT COUNT(*) AS count FROM alerts WHERE patient_id = ? AND acknowledged = 0', [req.user.id])
        : db.get('SELECT COUNT(*) AS count FROM alerts WHERE acknowledged = 0');

    return res.json({
      alerts,
      openCount: openCountRow ? openCountRow.count : 0
    });
  });

  // Acknowledge / resolve clinical alert (doctor or admin only)
  router.patch('/:id/acknowledge', requireAuth, requireRole('doctor', 'admin'), (req, res) => {
    const alertId = Number(req.params.id);
    const { resolution_note = 'Reviewed and acknowledged by clinician.' } = req.body || {};

    const existing = db.get('SELECT * FROM alerts WHERE id = ?', [alertId]);
    if (!existing) {
      return res.status(404).json({ error: 'Alert not found' });
    }

    db.run(
      `UPDATE alerts
       SET acknowledged = 1, acknowledged_by = ?, resolution_note = ?, acknowledged_at = datetime('now')
       WHERE id = ?`,
      [req.user.id, String(resolution_note).trim(), alertId]
    );

    const updated = db.get(
      `SELECT a.*,
              p.full_name AS patient_name,
              ack.full_name AS acknowledged_by_name
       FROM alerts a
       JOIN users p ON a.patient_id = p.id
       LEFT JOIN users ack ON a.acknowledged_by = ack.id
       WHERE a.id = ?`,
      [alertId]
    );

    db.run(
      'INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)',
      [req.user.id, 'ALERT_ACKNOWLEDGED', `Acknowledged alert #${alertId} (${existing.metric})`]
    );

    return res.json({ alert: updated });
  });

  return router;
}
