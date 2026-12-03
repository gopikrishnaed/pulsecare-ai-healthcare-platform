import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const config = {
  port: Number(process.env.PORT || 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  jwtSecret: process.env.JWT_SECRET || 'pulsecare-dev-secret-change-in-production',
  dbPath: process.env.DB_PATH || path.resolve(__dirname, '../data/pulsecare.sqlite'),
  corsOrigin: process.env.CORS_ORIGIN || '*'
};

export const DEFAULT_REFERENCE_LIMITS = [
  {
    metric: 'heart_rate',
    label: 'Heart Rate',
    unit: 'bpm',
    min_normal: 60,
    max_normal: 100,
    min_critical: 45,
    max_critical: 125
  },
  {
    metric: 'temperature',
    label: 'Body Temperature',
    unit: '°C',
    min_normal: 36.1,
    max_normal: 37.5,
    min_critical: 35.0,
    max_critical: 39.0
  },
  {
    metric: 'spo2',
    label: 'Oxygen Saturation (SpO2)',
    unit: '%',
    min_normal: 95,
    max_normal: 100,
    min_critical: 90,
    max_critical: 100
  },
  {
    metric: 'bp_systolic',
    label: 'Systolic Blood Pressure',
    unit: 'mmHg',
    min_normal: 95,
    max_normal: 135,
    min_critical: 80,
    max_critical: 165
  },
  {
    metric: 'bp_diastolic',
    label: 'Diastolic Blood Pressure',
    unit: 'mmHg',
    min_normal: 60,
    max_normal: 85,
    min_critical: 50,
    max_critical: 105
  }
];
