import React, { useMemo, useState } from 'react';

const METRIC_META = {
  heart_rate: { label: 'Heart Rate', unit: 'bpm', color: '#dc2626', minBound: 40, maxBound: 160 },
  temperature: { label: 'Temperature', unit: '°C', color: '#d97706', minBound: 34.5, maxBound: 40.5 },
  spo2: { label: 'SpO2', unit: '%', color: '#0d9488', minBound: 84, maxBound: 101 }
};

export default function VitalsChart({ readings = [], limits = [], activeMetric = 'heart_rate' }) {
  const [hoverIdx, setHoverIdx] = useState(null);
  const meta = METRIC_META[activeMetric] || METRIC_META.heart_rate;
  const limit = limits.find((l) => l.metric === activeMetric);

  const chartData = useMemo(() => {
    if (!readings.length) return null;
    const width = 680;
    const height = 220;
    const pad = { top: 18, right: 24, bottom: 32, left: 46 };
    const innerW = width - pad.left - pad.right;
    const innerH = height - pad.top - pad.bottom;

    const values = readings.map((r) => Number(r[activeMetric]));
    const dataMin = Math.min(...values, limit ? limit.min_normal : meta.minBound);
    const dataMax = Math.max(...values, limit ? limit.max_normal : meta.maxBound);
    const spanPad = Math.max((dataMax - dataMin) * 0.16, activeMetric === 'temperature' ? 0.5 : 4);
    const yMin = dataMin - spanPad;
    const yMax = dataMax + spanPad;

    const toX = (i) =>
      readings.length === 1 ? pad.left + innerW / 2 : pad.left + (i / (readings.length - 1)) * innerW;
    const toY = (val) => pad.top + ((yMax - val) / (yMax - yMin || 1)) * innerH;

    const points = readings.map((r, i) => ({
      x: toX(i),
      y: toY(Number(r[activeMetric])),
      value: Number(r[activeMetric]),
      status: r.status,
      time: (r.recorded_at || '').slice(11, 16) || `#${i + 1}`,
      date: (r.recorded_at || '').slice(0, 10)
    }));

    const linePath = points.map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

    const normalBand = limit
      ? {
          yTop: toY(limit.max_normal),
          yBottom: toY(limit.min_normal),
          height: Math.max(0, toY(limit.min_normal) - toY(limit.max_normal))
        }
      : null;

    const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => {
      const val = yMin + (yMax - yMin) * (1 - t);
      return {
        y: pad.top + innerH * t,
        label: activeMetric === 'temperature' ? val.toFixed(1) : Math.round(val)
      };
    });

    return { width, height, pad, innerW, innerH, points, linePath, normalBand, ticks };
  }, [readings, activeMetric, limit, meta]);

  if (!chartData) {
    return (
      <div style={{ padding: '40px 16px', textAlign: 'center', color: 'var(--text-muted)' }}>
        No telemetry readings available for chart display.
      </div>
    );
  }

  const hovered = hoverIdx !== null ? chartData.points[hoverIdx] : null;

  return (
    <div style={{ width: '100%' }}>
      <svg
        viewBox={`0 0 ${chartData.width} ${chartData.height}`}
        style={{ width: '100%', height: 'auto', display: 'block', overflow: 'visible' }}
        onMouseLeave={() => setHoverIdx(null)}
      >
        {/* Reference Normal Band */}
        {chartData.normalBand && (
          <>
            <rect
              x={chartData.pad.left}
              y={chartData.normalBand.yTop}
              width={chartData.innerW}
              height={chartData.normalBand.height}
              fill="rgba(22, 163, 74, 0.08)"
            />
            <line
              x1={chartData.pad.left}
              x2={chartData.pad.left + chartData.innerW}
              y1={chartData.normalBand.yTop}
              y2={chartData.normalBand.yTop}
              stroke="#16a34a"
              strokeDasharray="4 4"
              strokeWidth="1"
              opacity="0.65"
            />
            <line
              x1={chartData.pad.left}
              x2={chartData.pad.left + chartData.innerW}
              y1={chartData.normalBand.yBottom}
              y2={chartData.normalBand.yBottom}
              stroke="#16a34a"
              strokeDasharray="4 4"
              strokeWidth="1"
              opacity="0.65"
            />
          </>
        )}

        {/* Grid lines & Y-axis ticks */}
        {chartData.ticks.map((tick, idx) => (
          <g key={idx}>
            <line
              x1={chartData.pad.left}
              x2={chartData.pad.left + chartData.innerW}
              y1={tick.y}
              y2={tick.y}
              stroke="#e2e8f0"
              strokeWidth="1"
            />
            <text
              x={chartData.pad.left - 8}
              y={tick.y + 4}
              textAnchor="end"
              fontSize="10"
              fill="#64748b"
            >
              {tick.label}
            </text>
          </g>
        ))}

        {/* Trend Path */}
        <path
          d={chartData.linePath}
          fill="none"
          stroke={meta.color}
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Data Points */}
        {chartData.points.map((pt, idx) => {
          const isOut = pt.status !== 'normal';
          const fill =
            pt.status === 'critical' ? '#dc2626' : pt.status === 'warning' ? '#d97706' : meta.color;
          return (
            <g key={idx} onMouseEnter={() => setHoverIdx(idx)} style={{ cursor: 'pointer' }}>
              <circle
                cx={pt.x}
                cy={pt.y}
                r={hoverIdx === idx ? 6.5 : isOut ? 5 : 3.8}
                fill={fill}
                stroke="#ffffff"
                strokeWidth="1.8"
              />
              {(idx === 0 ||
                idx === chartData.points.length - 1 ||
                idx % Math.max(1, Math.floor(chartData.points.length / 5)) === 0) && (
                <text
                  x={pt.x}
                  y={chartData.height - 8}
                  textAnchor="middle"
                  fontSize="10"
                  fill="#64748b"
                >
                  {pt.time}
                </text>
              )}
            </g>
          );
        })}

        {/* Hover Tooltip */}
        {hovered && (
          <g transform={`translate(${Math.min(hovered.x + 10, chartData.width - 140)}, ${Math.max(hovered.y - 38, 6)})`}>
            <rect width="128" height="36" rx="6" fill="#0f172a" opacity="0.92" />
            <text x="8" y="15" fontSize="11" fontWeight="700" fill="#ffffff">
              {hovered.value} {meta.unit} ({hovered.status})
            </text>
            <text x="8" y="29" fontSize="9.5" fill="#94a3b8">
              {hovered.date} {hovered.time}
            </text>
          </g>
        )}
      </svg>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: 4 }}>
        <span>
          Shaded green band: configured normal range ({limit ? `${limit.min_normal}–${limit.max_normal} ${limit.unit}` : 'N/A'})
        </span>
        <span>Showing {readings.length} most recent telemetry samples</span>
      </div>
    </div>
  );
}
