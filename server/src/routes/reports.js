import express from 'express';
import { createMonitoringReport } from '../services/monitoringService.js';

function isoDaysAgo(daysAgo) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

export function createReportsRouter(db, { requireAuth }) {
  const router = express.Router();

  router.get('/', requireAuth, (req, res) => {
    const { patientId } = req.query;
    const conditions = [];
    const params = [];

    if (req.user.role === 'patient') {
      conditions.push('r.patient_id = ?');
      params.push(req.user.id);
    } else if (patientId) {
      conditions.push('r.patient_id = ?');
      params.push(Number(patientId));
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = db.all(
      `SELECT r.*, p.full_name AS patient_name, p.email AS patient_email, u.full_name AS generated_by_name
       FROM monitoring_reports r
       JOIN users p ON r.patient_id = p.id
       JOIN users u ON r.generated_by = u.id
       ${whereClause}
       ORDER BY r.created_at DESC, r.id DESC`,
      params
    );

    const reports = rows.map((row) => ({
      ...row,
      summary_metrics: JSON.parse(row.summary_metrics || '{}'),
      ai_recommendations: JSON.parse(row.ai_recommendations || '[]')
    }));

    return res.json({ reports });
  });

  router.post('/generate', requireAuth, (req, res) => {
    const { patient_id, period = 'weekly', start_date, end_date } = req.body || {};
    const targetPatientId =
      req.user.role === 'patient' ? req.user.id : Number(patient_id);

    if (!targetPatientId) {
      return res.status(400).json({ error: 'Target patient_id is required' });
    }

    let resolvedStart = start_date;
    let resolvedEnd = end_date || isoDaysAgo(0);
    let periodLabel = 'Weekly Summary';

    if (period === 'daily') {
      resolvedStart = resolvedStart || isoDaysAgo(1);
      periodLabel = 'Daily (24h) Summary';
    } else if (period === 'monthly') {
      resolvedStart = resolvedStart || isoDaysAgo(30);
      periodLabel = 'Monthly (30-Day) Summary';
    } else if (period === 'custom' && start_date && end_date) {
      periodLabel = `Custom (${start_date} to ${end_date})`;
    } else {
      resolvedStart = resolvedStart || isoDaysAgo(7);
      periodLabel = 'Weekly (7-Day) Summary';
    }

    try {
      const report = createMonitoringReport(db, {
        patientId: targetPatientId,
        generatedBy: req.user.id,
        periodLabel,
        startDate: resolvedStart,
        endDate: resolvedEnd
      });

      db.run(
        'INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)',
        [req.user.id, 'REPORT_GENERATED', `Generated ${periodLabel} report #${report.id}`]
      );

      return res.status(201).json({ report });
    } catch (err) {
      return res.status(404).json({ error: err.message });
    }
  });

  return router;
}
