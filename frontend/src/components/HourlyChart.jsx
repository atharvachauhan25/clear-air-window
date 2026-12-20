import React, { useMemo } from 'react';
import NumberFlow from '@number-flow/react';
import { CheckCircle2, Clock } from 'lucide-react';
import { getAqiVisuals } from './KpiOverview';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

const AQI_THRESHOLDS = [
  { value: 50, label: '50 Good', color: '#059669' },
  { value: 100, label: '100 Moderate', color: '#d97706' },
  { value: 150, label: '150 Unhealthy', color: '#e11d48' },
];

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  return (
    <div className="rounded-xl border border-slate-900/10 bg-slate-900 px-3.5 py-2.5 text-xs text-slate-100 shadow-xl">
      <div className="font-mono text-[11px] font-semibold text-emerald-300">{label} IST</div>
      <div className="mt-2 space-y-1 font-mono tabular-nums">
        <div className="flex items-center justify-between gap-5">
          <span className="font-sans text-slate-400">Median US-AQI</span>
          <span className="font-bold text-white">{pt.usAqi}</span>
        </div>
        <div className="flex items-center justify-between gap-5">
          <span className="font-sans text-slate-400">Confidence Band</span>
          <span className="font-semibold text-sky-300">
            {pt.bandRange[0]}–{pt.bandRange[1]}
          </span>
        </div>
        <div className="flex items-center justify-between gap-5">
          <span className="font-sans text-slate-400">PM2.5</span>
          <span className="text-slate-200">{pt.pm25} µg/m³</span>
        </div>
      </div>
    </div>
  );
}

function BestWindowPill({ viewBox, text }) {
  if (!viewBox) return null;
  const centerX = viewBox.x + viewBox.width / 2;
  const pillWidth = Math.max(118, text.length * 6.4 + 18);
  const y = Math.max(2, viewBox.y + 6);
  return (
    <g>
      <rect
        x={centerX - pillWidth / 2}
        y={y}
        width={pillWidth}
        height={20}
        rx={10}
        fill="#059669"
      />
      <text
        x={centerX}
        y={y + 13.5}
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize={10}
        fontWeight={600}
        fontFamily="JetBrains Mono, monospace"
      >
        {text}
      </text>
    </g>
  );
}

function NowLineLabel({ viewBox }) {
  if (!viewBox) return null;
  const x = viewBox.x;
  return (
    <g>
      <rect x={x - 18} y={2} width={36} height={16} rx={4} fill="#0F172A" />
      <text
        x={x}
        y={13}
        textAnchor="middle"
        fill="#F8FAFC"
        fontSize={9}
        fontWeight={700}
        fontFamily="JetBrains Mono, monospace"
      >
        NOW
      </text>
    </g>
  );
}

function verdictPillClass(status = '') {
  if (status.startsWith('Recommended')) {
    return 'bg-emerald-50 text-emerald-700 ring-emerald-600/25';
  }
  if (status.startsWith('Playable')) {
    return 'bg-sky-50 text-sky-700 ring-sky-600/25';
  }
  if (status.startsWith('Uncertain') || status.startsWith('Caution')) {
    return 'bg-amber-50 text-amber-800 ring-amber-600/25';
  }
  return 'bg-rose-50 text-rose-700 ring-rose-600/25';
}

export default function HourlyChart({ ground }) {
  const margin = ground?.uncertaintyMargin ?? 12;

  const chartData = useMemo(() => {
    if (!ground?.hourlySeries) return [];
    return ground.hourlySeries.map((pt) => ({
      ...pt,
      bandRange: [Math.max(5, pt.usAqi - margin), pt.usAqi + margin],
    }));
  }, [ground, margin]);

  const yDomain = useMemo(() => {
    if (!chartData.length) return [0, 150];
    const minBand = Math.min(...chartData.map((d) => d.bandRange[0]));
    const maxBand = Math.max(...chartData.map((d) => d.bandRange[1]));
    const yMin = Math.max(0, Math.floor((minBand - 15) / 5) * 5);
    const yMax = Math.ceil((maxBand + 15) / 5) * 5;
    return [yMin, yMax];
  }, [chartData]);

  const visibleThresholds = useMemo(() => {
    const [yMin, yMax] = yDomain;
    return AQI_THRESHOLDS.filter((t) => t.value >= yMin && t.value <= yMax);
  }, [yDomain]);

  const bestRange = useMemo(() => {
    const tr = ground?.bestWindow?.timeRange;
    if (!tr) return null;
    const match = tr.match(/(\d{2}:00)\s*[–-]\s*(\d{2}:00)/);
    if (!match) return null;
    return {
      x1: match[1],
      x2: match[2],
      compactRange: `${match[1]}–${match[2]}`,
      label: ground.bestWindow.label,
    };
  }, [ground]);

  const nowLabel = useMemo(() => {
    if (!chartData.length) return null;
    const istHourStr = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      hour12: false,
    }).format(new Date());
    const normalizedHour = istHourStr === '24' ? '00' : istHourStr;
    const target = `${normalizedHour}:00`;
    const exact = chartData.find((d) => d.label === target);
    if (exact) return exact.label;
    return null;
  }, [chartData]);

  if (!ground || !chartData.length) {
    return null;
  }

  const confBadgeClass =
    ground.confidenceTier === 'High'
      ? 'bg-emerald-50 text-emerald-700 ring-emerald-600/25'
      : ground.confidenceTier === 'Medium'
      ? 'bg-amber-50 text-amber-800 ring-amber-600/25'
      : 'bg-rose-50 text-rose-700 ring-rose-600/25';

  const ribbonColor =
    ground.confidenceTier === 'High'
      ? '#2563EB'
      : ground.confidenceTier === 'Medium'
      ? '#D97706'
      : '#DC2626';

  const lineStroke =
    ground.confidenceTier === 'High'
      ? '#1E40AF'
      : ground.confidenceTier === 'Medium'
      ? '#B45309'
      : '#B91C1C';

  return (
    <section className="console-card overflow-hidden rounded-xl">
      {/* Header with full coaching guidance & dynamic telemetry badge */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 bg-white px-5 py-4 sm:px-6">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h3 className="font-display text-base font-bold tracking-tight text-slate-900 sm:text-lg">
              24-Hour Smog Forecast &amp; Confidence Ribbon — {ground.name}
            </h3>
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${verdictPillClass(
                ground.advisoryStatus
              )}`}
            >
              {ground.advisoryStatus}
            </span>
          </div>
          <p className="text-xs leading-relaxed text-slate-600">
            <span className="font-semibold text-slate-800">Captain&apos;s Guidance:</span>{' '}
            {ground.advisoryReason}{' '}
            <span className="font-mono text-slate-500 tabular-nums">
              (±{margin} AQI band · {ground.distanceKm.toFixed(2)} km · {ground.ageMinutes}m age)
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-mono text-xs font-semibold ring-1 ring-inset tabular-nums ${confBadgeClass}`}
          >
            {ground.confidenceTier} (<NumberFlow value={ground.confidenceScore} suffix="%" />)
          </span>
        </div>
      </div>

      {/* Diurnal Curve & Confidence Ribbon */}
      <div className="p-5 sm:p-6">
      <div className="h-72 w-full rounded-lg border border-slate-200 bg-slate-50/50 p-2">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={chartData}
            margin={{ top: 24, right: 92, left: -12, bottom: 4 }}
          >
            <defs>
              <linearGradient id="confidenceRibbonGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={ribbonColor} stopOpacity={0.34} />
                <stop offset="55%" stopColor={ribbonColor} stopOpacity={0.18} />
                <stop offset="100%" stopColor={ribbonColor} stopOpacity={0.05} />
              </linearGradient>
            </defs>

            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />

            <XAxis
              dataKey="label"
              tick={{ fontSize: 11, fill: '#64748b', fontFamily: 'JetBrains Mono, monospace' }}
              tickLine={false}
              axisLine={{ stroke: '#cbd5e1' }}
              interval={2}
            />

            <YAxis
              tick={{ fontSize: 11, fill: '#64748b', fontFamily: 'JetBrains Mono, monospace' }}
              tickLine={false}
              axisLine={false}
              domain={yDomain}
            />

            <Tooltip content={<CustomTooltip />} />

            {/* US-AQI Threshold Lines */}
            {visibleThresholds.map((t) => (
              <ReferenceLine
                key={t.value}
                y={t.value}
                stroke={t.color}
                strokeDasharray="4 4"
                strokeOpacity={0.55}
                label={{
                  value: t.label,
                  position: 'right',
                  fill: t.color,
                  fontSize: 10,
                  fontWeight: 600,
                  fontFamily: 'JetBrains Mono, monospace',
                }}
              />
            ))}

            {/* Highlight Best Practice Window */}
            {bestRange && (
              <ReferenceArea
                x1={bestRange.x1}
                x2={bestRange.x2}
                fill="#10b981"
                fillOpacity={0.12}
                stroke="#10b981"
                strokeOpacity={0.35}
                label={<BestWindowPill text={`Best Window · ${bestRange.compactRange}`} />}
              />
            )}

            {/* Current IST Hour Marker */}
            {nowLabel && (
              <ReferenceLine
                x={nowLabel}
                stroke="#0f172a"
                strokeWidth={1.5}
                strokeDasharray="4 4"
                label={<NowLineLabel />}
              />
            )}

            <Area
              type="monotone"
              dataKey="bandRange"
              stroke="none"
              fill="url(#confidenceRibbonGrad)"
              isAnimationActive={false}
            />

            <Line
              type="monotone"
              dataKey="usAqi"
              stroke={lineStroke}
              strokeWidth={2.5}
              dot={false}
              activeDot={{ r: 4.5, fill: lineStroke, stroke: '#ffffff', strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* 4 Practice Window Cards (AccuWeather / AQI-accented border style) */}
      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {(ground.practiceWindows || []).map((w, idx) => {
          const isBest = ground.bestWindow ? w.label === ground.bestWindow.label : idx === 0;
          const aqiVis = getAqiVisuals(w.avgAqi);
          return (
            <div
              key={w.label}
              style={{ borderTopColor: aqiVis.bgHex, borderTopWidth: '3px' }}
              className={`rounded-lg border p-3.5 transition-colors ${
                isBest
                  ? 'border-emerald-300 bg-emerald-50/50 shadow-xs'
                  : 'border-slate-200 bg-white hover:bg-slate-50/70'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-bold text-slate-900">{w.label}</span>
                {isBest ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                    <CheckCircle2 className="h-3 w-3" />
                    Best
                  </span>
                ) : (
                  <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${aqiVis.pillClass}`}>
                    {aqiVis.label}
                  </span>
                )}
              </div>

              <div className="mt-1 inline-flex items-center gap-1 font-mono text-[11px] text-slate-500 tabular-nums">
                <Clock className="h-3 w-3 text-slate-400" />
                {w.timeRange.replace(/\s*[–-]\s*/, '–')}
              </div>

              <div className="mt-3 flex items-baseline justify-between border-t border-slate-900/[0.06] pt-2.5 font-mono text-xs tabular-nums">
                <div>
                  <span className="font-sans text-[11px] text-slate-500">Avg </span>
                  <span className="text-sm font-bold text-slate-900">{w.avgAqi}</span>
                </div>
                <div>
                  <span className="font-sans text-[11px] text-slate-500">Band </span>
                  <span className="font-semibold text-slate-800">
                    {w.aqiRange[0]}–{w.aqiRange[1]}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      </div>
    </section>
  );
}
