import express from 'express';
import { resolveActiveLimits } from '../services/aiEngine.js';

export function createThresholdsRouter(db, { requireAuth, requireRole }) {
  const router = express.Router();

  // Get active reference limits (global defaults or per-patient resolved limits)
  router.get('/', requireAuth, (req, res) => {
    const requestedPatientId = req.query.patientId ? Number(req.query.patientId) : null;
    const patientId = req.user.role === 'patient' ? req.user.id : requestedPatientId;
    const limitsMap = resolveActiveLimits(db, patientId);
    return res.json({
      patientId,
      limits: Array.from(limitsMap.values())
    });
  });

  // Update configurable reference limits (doctor or admin only)
  router.put('/', requireAuth, requireRole('doctor', 'admin'), (req, res) => {
    const { patient_id = null, limits } = req.body || {};
    if (!Array.isArray(limits) || limits.length === 0) {
      return res.status(400).json({ error: 'limits array is required' });
    }

    const targetPatientId = patient_id ? Number(patient_id) : null;
    if (targetPatientId) {
      const patient = db.get("SELECT id FROM users WHERE id = ? AND role = 'patient'", [targetPatientId]);
      if (!patient) {
        return res.status(404).json({ error: 'Target patient not found' });
      }
    }

    for (const item of limits) {
      const minNormal = Number(item.min_normal);
      const maxNormal = Number(item.max_normal);
      const minCritical = Number(item.min_critical);
      const maxCritical = Number(item.max_critical);

      if (
        !item.metric ||
        [minNormal, maxNormal, minCritical, maxCritical].some((v) => Number.isNaN(v))
      ) {
        return res.status(400).json({ error: 'All threshold bounds must be valid numbers' });
      }

      if (minCritical > minNormal || minNormal >= maxNormal || maxNormal > maxCritical) {
        return res.status(400).json({
          error: `Invalid threshold ordering for ${item.metric}: min_critical <= min_normal < max_normal <= max_critical`
        });
      }

      const existing = targetPatientId
        ? db.get('SELECT * FROM reference_limits WHERE patient_id = ? AND metric = ?', [
            targetPatientId,
            item.metric
          ])
        : db.get('SELECT * FROM reference_limits WHERE patient_id IS NULL AND metric = ?', [
            item.metric
          ]);

      if (existing) {
        db.run(
          `UPDATE reference_limits
           SET min_normal = ?, max_normal = ?, min_critical = ?, max_critical = ?,
               updated_by = ?, updated_at = datetime('now')
           WHERE id = ?`,
          [minNormal, maxNormal, minCritical, maxCritical, req.user.id, existing.id]
        );
      } else {
        const globalBase = db.get(
          'SELECT label, unit FROM reference_limits WHERE patient_id IS NULL AND metric = ?',
          [item.metric]
        );
        db.run(
          `INSERT INTO reference_limits (
            patient_id, metric, label, unit, min_normal, max_normal, min_critical, max_critical, updated_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            targetPatientId,
            item.metric,
            item.label || globalBase?.label || item.metric,
            item.unit || globalBase?.unit || '',
            minNormal,
            maxNormal,
            minCritical,
            maxCritical,
            req.user.id
          ]
        );
      }
    }

    db.run(
      'INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)',
      [
        req.user.id,
        'THRESHOLDS_UPDATED',
        targetPatientId ? `Updated reference limits for patient #${targetPatientId}` : 'Updated global reference limits'
      ]
    );

    const updatedMap = resolveActiveLimits(db, targetPatientId);
    return res.json({
      patientId: targetPatientId,
      limits: Array.from(updatedMap.values())
    });
  });

  // Reset per-patient overrides back to global defaults
  router.delete('/patient/:patientId', requireAuth, requireRole('doctor', 'admin'), (req, res) => {
    const patientId = Number(req.params.patientId);
    db.run('DELETE FROM reference_limits WHERE patient_id = ?', [patientId]);
    const limitsMap = resolveActiveLimits(db, patientId);
    return res.json({ patientId, limits: Array.from(limitsMap.values()) });
  });

  return router;
}
