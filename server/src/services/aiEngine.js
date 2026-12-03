/**
 * Local AI Clinical & Triage Engine for PulseCare AI.
 * Performs threshold anomaly classification, NEWS2-inspired risk scoring,
 * wearable telemetry synthesis, symptom triage, and clinical report narratives.
 */

const METRIC_KEYS = ['heart_rate', 'temperature', 'spo2', 'bp_systolic', 'bp_diastolic'];

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function roundTo(value, decimals = 1) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/**
 * Merge global reference limits with optional per-patient overrides.
 */
export function resolveActiveLimits(db, patientId = null) {
  const globals = db.all(
    'SELECT * FROM reference_limits WHERE patient_id IS NULL ORDER BY id ASC'
  );
  const overrides = patientId
    ? db.all('SELECT * FROM reference_limits WHERE patient_id = ?', [patientId])
    : [];

  const map = new Map();
  for (const row of globals) {
    map.set(row.metric, { ...row, scope: 'global' });
  }
  for (const row of overrides) {
    map.set(row.metric, { ...row, scope: 'patient' });
  }
  return map;
}

/**
 * Evaluate a single vital reading against active reference limits.
 */
export function evaluateThresholds(reading, limitsMap) {
  const breaches = [];
  let status = 'normal';

  for (const metric of METRIC_KEYS) {
    const value = Number(reading[metric]);
    const limit = limitsMap.get(metric);
    if (!limit || Number.isNaN(value)) continue;

    let severity = null;
    let direction = null;

    if (value < limit.min_critical) {
      severity = 'critical';
      direction = 'critically low';
    } else if (value > limit.max_critical) {
      severity = 'critical';
      direction = 'critically high';
    } else if (value < limit.min_normal) {
      severity = 'warning';
      direction = 'below normal';
    } else if (value > limit.max_normal) {
      severity = 'warning';
      direction = 'above normal';
    }

    if (severity) {
      if (severity === 'critical') {
        status = 'critical';
      } else if (status !== 'critical') {
        status = 'warning';
      }
      const expectedRange = `${limit.min_normal}–${limit.max_normal} ${limit.unit}`;
      breaches.push({
        metric,
        label: limit.label,
        value,
        unit: limit.unit,
        severity,
        direction,
        expectedRange,
        message: `${limit.label} is ${direction} at ${value} ${limit.unit} (reference: ${expectedRange})`
      });
    }
  }

  return { status, breaches };
}

/**
 * Compute an AI composite clinical risk score (0-100) from current vitals,
 * threshold deviations, and recent historical trend momentum.
 */
export function computeAiRiskScore(reading, recentReadings = [], breaches = []) {
  let score = 8; // Healthy baseline resting variability
  const factors = [];

  for (const b of breaches) {
    score += b.severity === 'critical' ? 28 : 14;
    factors.push(b.message);
  }

  // Subtle physiological drift scoring even within warning edges
  if (reading.spo2 < 95) {
    const deficit = (95 - reading.spo2) * 3.5;
    score += deficit;
  }
  if (reading.temperature >= 37.8) {
    score += (reading.temperature - 37.5) * 10;
  }
  if (reading.heart_rate > 100) {
    score += (reading.heart_rate - 100) * 0.45;
  } else if (reading.heart_rate < 55) {
    score += (55 - reading.heart_rate) * 0.8;
  }

  // Trend analysis over last 5 readings
  if (recentReadings.length >= 3) {
    const window = recentReadings.slice(0, 5);
    const oldest = window[window.length - 1];
    const spo2Delta = reading.spo2 - oldest.spo2;
    const hrDelta = reading.heart_rate - oldest.heart_rate;
    const tempDelta = reading.temperature - oldest.temperature;

    if (spo2Delta <= -3) {
      score += 10;
      factors.push(`Downward SpO2 trend (${roundTo(spo2Delta, 1)}% over recent window)`);
    }
    if (hrDelta >= 18) {
      score += 8;
      factors.push(`Rapid heart rate elevation (+${Math.round(hrDelta)} bpm trend)`);
    }
    if (tempDelta >= 0.8) {
      score += 8;
      factors.push(`Rising fever trajectory (+${roundTo(tempDelta, 1)} °C)`);
    }

    const recentAlerts = window.filter((r) => r.status !== 'normal').length;
    if (recentAlerts >= 2) {
      score += 10;
      factors.push(`Sustained anomaly cluster (${recentAlerts} recent out-of-range readings)`);
    }
  }

  const finalScore = Math.round(clamp(score, 0, 100));
  let level = 'Low';
  let recommendation = 'Vitals are stable within reference bands. Continue standard wearable monitoring.';

  if (finalScore >= 75) {
    level = 'Critical';
    recommendation = 'Immediate clinician outreach recommended. Review critical alerts and schedule urgent tele-consultation.';
  } else if (finalScore >= 50) {
    level = 'High';
    recommendation = 'Elevated physiological stress detected. Escalate to assigned physician and re-sample within 15 minutes.';
  } else if (finalScore >= 25) {
    level = 'Moderate';
    recommendation = 'Mild deviation observed. Monitor hydration, rest state, and confirm reading stability.';
  }

  if (factors.length === 0) {
    factors.push('All primary wearable vitals lie within configured clinical reference intervals.');
  }

  return {
    score: finalScore,
    level,
    factors,
    recommendation
  };
}

/**
 * Generate a realistic wearable device reading for a requested simulation profile.
 */
export function simulateWearableReading(profile = 'normal', previous = null) {
  const jitter = (range) => (Math.random() * 2 - 1) * range;
  const baseHr = previous?.heart_rate ?? 74;
  const baseTemp = previous?.temperature ?? 36.7;
  const baseSpo2 = previous?.spo2 ?? 98;
  const baseSys = previous?.bp_systolic ?? 118;
  const baseDia = previous?.bp_diastolic ?? 76;

  let heartRate;
  let temperature;
  let spo2;
  let bpSystolic;
  let bpDiastolic;
  let respiratoryRate;

  switch (profile) {
    case 'tachycardia':
      heartRate = roundTo(116 + Math.random() * 24, 0);
      temperature = roundTo(37.1 + jitter(0.3), 1);
      spo2 = roundTo(95 + jitter(1.5), 1);
      bpSystolic = roundTo(138 + jitter(8), 0);
      bpDiastolic = roundTo(88 + jitter(5), 0);
      respiratoryRate = roundTo(22 + jitter(2), 0);
      break;
    case 'fever':
      heartRate = roundTo(98 + Math.random() * 14, 0);
      temperature = roundTo(38.4 + Math.random() * 1.1, 1);
      spo2 = roundTo(95.5 + jitter(1), 1);
      bpSystolic = roundTo(124 + jitter(6), 0);
      bpDiastolic = roundTo(79 + jitter(4), 0);
      respiratoryRate = roundTo(20 + jitter(2), 0);
      break;
    case 'hypoxia':
      heartRate = roundTo(104 + Math.random() * 16, 0);
      temperature = roundTo(36.9 + jitter(0.3), 1);
      spo2 = roundTo(87 + Math.random() * 5, 1);
      bpSystolic = roundTo(128 + jitter(8), 0);
      bpDiastolic = roundTo(82 + jitter(5), 0);
      respiratoryRate = roundTo(24 + Math.random() * 4, 0);
      break;
    case 'hypertensive':
      heartRate = roundTo(92 + jitter(8), 0);
      temperature = roundTo(36.8 + jitter(0.2), 1);
      spo2 = roundTo(96.5 + jitter(1), 1);
      bpSystolic = roundTo(154 + Math.random() * 18, 0);
      bpDiastolic = roundTo(96 + Math.random() * 12, 0);
      respiratoryRate = roundTo(19 + jitter(2), 0);
      break;
    case 'random': {
      const profiles = ['normal', 'normal', 'normal', 'tachycardia', 'fever', 'hypoxia', 'hypertensive'];
      const chosen = profiles[Math.floor(Math.random() * profiles.length)];
      return simulateWearableReading(chosen, previous);
    }
    case 'normal':
    default:
      heartRate = roundTo(clamp(baseHr * 0.6 + 74 * 0.4 + jitter(5), 62, 92), 0);
      temperature = roundTo(clamp(baseTemp * 0.5 + 36.7 * 0.5 + jitter(0.25), 36.2, 37.2), 1);
      spo2 = roundTo(clamp(baseSpo2 * 0.4 + 98 * 0.6 + jitter(1), 96, 100), 1);
      bpSystolic = roundTo(clamp(baseSys * 0.5 + 118 * 0.5 + jitter(5), 105, 128), 0);
      bpDiastolic = roundTo(clamp(baseDia * 0.5 + 76 * 0.5 + jitter(4), 66, 82), 0);
      respiratoryRate = roundTo(clamp(16 + jitter(2), 13, 19), 0);
      break;
  }

  return {
    heart_rate: heartRate,
    temperature,
    spo2: clamp(spo2, 75, 100),
    bp_systolic: bpSystolic,
    bp_diastolic: bpDiastolic,
    respiratory_rate: respiratoryRate,
    simulation_profile: profile
  };
}

/**
 * AI symptom triage & specialist recommender for appointment scheduling.
 */
export function triageAppointment(symptoms = '', latestReading = null, doctors = []) {
  const text = symptoms.toLowerCase();

  const specialtyRules = [
    {
      specialty: 'Cardiology',
      keywords: ['chest', 'heart', 'palpitation', 'pulse', 'tachycardia', 'hypertension', 'blood pressure', 'bp', 'dizziness']
    },
    {
      specialty: 'Pulmonology',
      keywords: ['breath', 'breathing', 'oxygen', 'spo2', 'cough', 'wheezing', 'asthma', 'hypoxia', 'lung', 'respiratory']
    },
    {
      specialty: 'General Medicine',
      keywords: ['fever', 'temperature', 'fatigue', 'headache', 'checkup', 'follow-up', 'followup', 'routine', 'cold', 'flu']
    }
  ];

  let recommendedSpecialty = 'General Medicine';
  let bestScore = 0;
  for (const rule of specialtyRules) {
    const hits = rule.keywords.filter((kw) => text.includes(kw)).length;
    if (hits > bestScore) {
      bestScore = hits;
      recommendedSpecialty = rule.specialty;
    }
  }

  // Determine triage urgency from symptoms + latest wearable state
  const urgentKeywords = ['severe', 'chest pain', 'cannot breathe', 'shortness of breath', 'faint', 'critical', 'high fever'];
  const priorityKeywords = ['fever', 'palpitation', 'persistent', 'dizzy', 'elevated', 'cough', 'abnormal'];

  let triageLevel = 'Routine';
  if (urgentKeywords.some((kw) => text.includes(kw))) {
    triageLevel = 'Urgent';
  } else if (priorityKeywords.some((kw) => text.includes(kw))) {
    triageLevel = 'Priority';
  }

  if (latestReading) {
    if (latestReading.status === 'critical' || latestReading.ai_risk_score >= 70) {
      triageLevel = 'Urgent';
      if (latestReading.spo2 < 92 && bestScore === 0) recommendedSpecialty = 'Pulmonology';
      if (latestReading.heart_rate > 120 && bestScore === 0) recommendedSpecialty = 'Cardiology';
    } else if (latestReading.status === 'warning' && triageLevel === 'Routine') {
      triageLevel = 'Priority';
    }
  }

  const matchedDoctors = doctors
    .filter((d) => d.status === 'active')
    .sort((a, b) => {
      const aMatch = a.specialization?.toLowerCase() === recommendedSpecialty.toLowerCase() ? 1 : 0;
      const bMatch = b.specialization?.toLowerCase() === recommendedSpecialty.toLowerCase() ? 1 : 0;
      return bMatch - aMatch;
    });

  const suggestedSlots =
    triageLevel === 'Urgent'
      ? ['09:00 AM', '09:30 AM', '10:00 AM']
      : triageLevel === 'Priority'
        ? ['10:30 AM', '11:30 AM', '02:00 PM']
        : ['02:30 PM', '04:00 PM', '05:00 PM'];

  return {
    triageLevel,
    recommendedSpecialty,
    recommendedDoctor: matchedDoctors[0] || null,
    suggestedSlots,
    rationale: `AI Triage classified request as ${triageLevel} (${recommendedSpecialty}) based on symptom profile${
      latestReading ? ` and latest wearable risk score (${latestReading.ai_risk_score}/100)` : ''
    }.`
  };
}

/**
 * Generate aggregate statistics and AI clinical summary for periodic monitoring reports.
 */
export function generatePeriodicNarrative(patient, readings = [], alerts = [], appointments = [], periodLabel = 'Weekly') {
  const summarize = (key, decimals = 1) => {
    const vals = readings.map((r) => Number(r[key])).filter((v) => !Number.isNaN(v));
    if (vals.length === 0) return { min: 0, max: 0, avg: 0 };
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const avg = vals.reduce((acc, v) => acc + v, 0) / vals.length;
    return {
      min: roundTo(min, decimals),
      max: roundTo(max, decimals),
      avg: roundTo(avg, decimals)
    };
  };

  const summaryMetrics = {
    heart_rate: summarize('heart_rate', 0),
    temperature: summarize('temperature', 1),
    spo2: summarize('spo2', 1),
    bp_systolic: summarize('bp_systolic', 0),
    bp_diastolic: summarize('bp_diastolic', 0)
  };

  const totalReadings = readings.length;
  const outOfRangeCount = readings.filter((r) => r.status !== 'normal').length;
  const criticalCount = readings.filter((r) => r.status === 'critical').length;
  const unackAlerts = alerts.filter((a) => !a.acknowledged).length;
  const stabilityPct = totalReadings > 0 ? roundTo(((totalReadings - outOfRangeCount) / totalReadings) * 100, 1) : 100;

  let trendDirection = 'Stable';
  if (readings.length >= 6) {
    const half = Math.floor(readings.length / 2);
    const recentAvgRisk = readings.slice(0, half).reduce((s, r) => s + r.ai_risk_score, 0) / half;
    const olderAvgRisk = readings.slice(half).reduce((s, r) => s + r.ai_risk_score, 0) / (readings.length - half);
    if (recentAvgRisk - olderAvgRisk >= 8) trendDirection = 'Deteriorating';
    else if (olderAvgRisk - recentAvgRisk >= 8) trendDirection = 'Improving';
  }

  const recommendations = [];
  if (criticalCount > 0) {
    recommendations.push('Schedule prompt physician review for recorded critical threshold breaches.');
  }
  if (summaryMetrics.spo2.min > 0 && summaryMetrics.spo2.min < 94) {
    recommendations.push('Monitor respiratory status and verify pulse oximeter sensor fit during low-SpO2 episodes.');
  }
  if (summaryMetrics.temperature.max >= 37.8) {
    recommendations.push('Track hydration and antipyretic response for recurrent febrile temperature elevations.');
  }
  if (summaryMetrics.heart_rate.max > 105) {
    recommendations.push('Correlate elevated heart rate intervals with physical exertion or stress logs.');
  }
  if (unackAlerts > 0) {
    recommendations.push(`Resolve ${unackAlerts} pending clinical alert(s) in the Alerts Console.`);
  }
  if (recommendations.length === 0) {
    recommendations.push('Maintain current wearable monitoring cadence and scheduled preventive follow-ups.');
  }

  const narrative =
    totalReadings === 0
      ? `No wearable telemetry readings were captured for ${patient.full_name} during this ${periodLabel.toLowerCase()} reporting window.`
      : `${periodLabel} AI Clinical Summary for ${patient.full_name}: Evaluated ${totalReadings} wearable telemetry readings with ${stabilityPct}% physiological stability (${outOfRangeCount} out-of-range, ${criticalCount} critical). Mean vitals registered HR ${summaryMetrics.heart_rate.avg} bpm, Temperature ${summaryMetrics.temperature.avg} °C, and SpO2 ${summaryMetrics.spo2.avg}%. Overall trajectory is ${trendDirection}, with ${alerts.length} alert(s) and ${appointments.length} appointment record(s) logged in this period.`;

  return {
    summaryMetrics: { ...summaryMetrics, stabilityPct, trendDirection },
    totalReadings,
    outOfRangeCount,
    criticalCount,
    narrative,
    recommendations
  };
}
