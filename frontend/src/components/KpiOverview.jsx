import React from 'react';
import NumberFlow from '@number-flow/react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  Radio,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

export function formatAge(minutes) {
  if (minutes < 60) return `${minutes}m ago`;
  const hrs = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem ? `${hrs}h ${rem}m ago` : `${hrs}h ago`;
}

export function getAqiVisuals(aqi) {
  if (aqi <= 50) {
    return {
      label: 'Good',
      bgHex: '#16A34A',
      pillClass: 'bg-[#16A34A] text-white',
      softClass: 'bg-emerald-50 text-emerald-800 ring-emerald-600/25',
    };
  }
  if (aqi <= 100) {
    return {
      label: 'Moderate',
      bgHex: '#EAB308',
      pillClass: 'bg-[#EAB308] text-slate-950',
      softClass: 'bg-yellow-50 text-yellow-900 ring-yellow-600/30',
    };
  }
  if (aqi <= 150) {
    return {
      label: 'Sensitive',
      bgHex: '#F97316',
      pillClass: 'bg-[#F97316] text-white',
      softClass: 'bg-orange-50 text-orange-800 ring-orange-600/25',
    };
  }
  if (aqi <= 200) {
    return {
      label: 'Unhealthy',
      bgHex: '#DC2626',
      pillClass: 'bg-[#DC2626] text-white',
      softClass: 'bg-red-50 text-red-800 ring-red-600/25',
    };
  }
  if (aqi <= 300) {
    return {
      label: 'Very Unhealthy',
      bgHex: '#9333EA',
      pillClass: 'bg-[#9333EA] text-white',
      softClass: 'bg-purple-50 text-purple-800 ring-purple-600/25',
    };
  }
  return {
    label: 'Hazardous',
    bgHex: '#881337',
    pillClass: 'bg-[#881337] text-white',
    softClass: 'bg-rose-50 text-rose-900 ring-rose-700/25',
  };
}

const AQI_SCALE_SEGMENTS = [
  { label: '0–50', name: 'Good', color: '#16A34A' },
  { label: '51–100', name: 'Moderate', color: '#EAB308' },
  { label: '101–150', name: 'Sensitive', color: '#F97316' },
  { label: '151–200', name: 'Unhealthy', color: '#DC2626' },
  { label: '201–300', name: 'Very Poor', color: '#9333EA' },
  { label: '301+', name: 'Severe', color: '#881337' },
];

export default function KpiOverview({ topGround, comparisonNote, isSimulated }) {
  if (!topGround) return null;

  const aqiMeta = getAqiVisuals(topGround.rawAqi);
  const windowTime = topGround.bestWindow
    ? topGround.bestWindow.timeRange.replace(/\s*[–-]\s*/, '–')
    : '06:00–08:00 IST';

  // Position needle along the 6 equal-width spectrum segments (0..350 mapped cleanly)
  const scalePct = Math.max(2, Math.min(98, (topGround.rawAqi / 300) * 100));

  const confTileClass =
    topGround.confidenceTier === 'High'
      ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/35'
      : topGround.confidenceTier === 'Medium'
      ? 'bg-amber-500/20 text-amber-200 border-amber-400/35'
      : 'bg-rose-500/20 text-rose-200 border-rose-400/35';

  return (
    <section className="overflow-hidden rounded-xl border border-slate-300/80 bg-white shadow-sm">
      {/* Top Meteorological Hero Banner (Weather.com / AQI.in structured card) */}
      <div
        className="p-5 sm:p-6 text-white"
        style={{
          background: 'linear-gradient(125deg, #102A43 0%, #1B3B5F 56%, #244F7A 100%)',
        }}
      >
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Left: Location, Big Glanceable AQI + 6-Tier Spectrum Bar */}
          <div className="lg:col-span-6 space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-sky-200">
              <span>Gujarat · Ahmedabad</span>
              <span className="text-slate-400">•</span>
              <span className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-2 py-0.5 text-emerald-200 ring-1 ring-emerald-400/30">
                <CheckCircle2 className="h-3 w-3" />
                #1 Captain&apos;s Pick
              </span>
              {isSimulated && (
                <span className="inline-flex items-center gap-1 rounded bg-amber-400/20 px-2 py-0.5 text-amber-200 ring-1 ring-amber-300/35">
                  <Sparkles className="h-3 w-3" />
                  What-If Active
                </span>
              )}
            </div>

            <div>
              <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-[26px] sm:leading-tight">
                {topGround.name}
              </h2>
              <p className="mt-0.5 text-xs font-medium text-slate-300">
                {topGround.area} · {topGround.pitchType} · {topGround.advisoryStatus}
              </p>
            </div>

            {/* AQI.in Style Big Score + Pollutant Chips */}
            <div className="flex flex-wrap items-center gap-4 pt-0.5">
              <div className="flex items-baseline gap-2.5">
                <span className="font-mono text-5xl font-extrabold tracking-tight text-white tabular-nums">
                  <NumberFlow value={topGround.rawAqi} />
                </span>
                <div className="space-y-1">
                  <span
                    className={`inline-block rounded-md px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide ${aqiMeta.pillClass}`}
                  >
                    {aqiMeta.label}
                  </span>
                  <div className="font-mono text-[11px] text-slate-300">US-AQI</div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 border-l border-white/15 pl-4 text-xs">
                <div className="rounded-lg bg-white/10 px-2.5 py-1.5">
                  <div className="text-[10px] uppercase text-slate-300">PM2.5</div>
                  <div className="font-mono font-semibold text-white tabular-nums">
                    {topGround.pm25} µg/m³
                  </div>
                </div>
                <div className="rounded-lg bg-white/10 px-2.5 py-1.5">
                  <div className="text-[10px] uppercase text-slate-300">PM10</div>
                  <div className="font-mono font-semibold text-white tabular-nums">
                    {topGround.pm10} µg/m³
                  </div>
                </div>
              </div>
            </div>

            {/* 6-Tier AQI Spectrum Scale Bar */}
            <div className="max-w-lg pt-1">
              <div className="relative flex h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                {AQI_SCALE_SEGMENTS.map((seg) => (
                  <div
                    key={seg.label}
                    className="h-full flex-1 border-r border-slate-900/25 last:border-r-0"
                    style={{ backgroundColor: seg.color }}
                    title={`${seg.name} (${seg.label})`}
                  />
                ))}
              </div>
              {/* Marker Pin */}
              <div className="relative h-2 w-full">
                <div
                  className="absolute -top-3.5 h-4 w-1.5 -translate-x-1/2 rounded-full bg-white ring-2 ring-slate-900"
                  style={{ left: `${scalePct}%` }}
                />
              </div>
              <div className="mt-1 grid grid-cols-6 text-center font-mono text-[9.5px] text-slate-300">
                {AQI_SCALE_SEGMENTS.map((seg) => (
                  <span key={seg.label}>{seg.name}</span>
                ))}
              </div>
            </div>
          </div>

          {/* Right: 3 Clean Telemetry Cards */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:col-span-6 lg:pt-2">
            <div className="flex flex-col justify-between rounded-xl border border-white/15 bg-white/[0.08] p-4">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-sky-200">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
                Confidence Band
              </span>
              <div className="mt-3 flex items-baseline gap-1 font-mono text-2xl font-bold text-white tabular-nums">
                <NumberFlow value={topGround.aqiRange[0]} />
                <span className="text-slate-400">–</span>
                <NumberFlow value={topGround.aqiRange[1]} />
              </div>
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1">
                <span
                  className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${confTileClass}`}
                >
                  <NumberFlow value={topGround.confidenceScore} suffix="%" />{' '}
                  {topGround.confidenceTier}
                </span>
                <span className="font-mono text-[11px] text-slate-300 tabular-nums">
                  ±{topGround.uncertaintyMargin} AQI
                </span>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-white/15 bg-white/[0.08] p-4">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-sky-200">
                <Radio className="h-3.5 w-3.5 text-sky-300" />
                Nearest Sensor
              </span>
              <div className="mt-3 font-mono text-2xl font-bold text-white tabular-nums">
                <NumberFlow
                  value={topGround.distanceKm}
                  format={{ minimumFractionDigits: 2, maximumFractionDigits: 2 }}
                  suffix=" km"
                />
              </div>
              <div className="mt-2.5 space-y-0.5">
                <div className="font-mono text-xs font-semibold text-emerald-300 tabular-nums">
                  Updated {formatAge(topGround.ageMinutes)}
                </div>
                <div className="truncate text-[11px] text-slate-300" title={topGround.stationName}>
                  {topGround.stationName}
                </div>
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-white/15 bg-white/[0.08] p-4">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-sky-200">
                <Clock className="h-3.5 w-3.5 text-amber-300" />
                Best Window
              </span>
              <div className="mt-3 font-mono text-lg font-bold tracking-tight text-white tabular-nums">
                {windowTime}
              </div>
              <div className="mt-2.5 space-y-0.5">
                <div className="font-mono text-xs font-semibold text-amber-200 tabular-nums">
                  ~<NumberFlow value={topGround.bestWindow?.avgAqi ?? topGround.rawAqi} /> avg AQI
                </div>
                <div className="truncate text-[11px] text-slate-300">
                  {topGround.bestWindow?.label || 'Cleanest session'}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Clean Weather.com-style Advisory / Reliability Strip */}
      {comparisonNote && (
        <div
          className={`flex items-start gap-3 border-t px-5 py-3 text-xs sm:text-sm ${
            isSimulated
              ? 'border-blue-200 bg-blue-50 text-blue-950'
              : 'border-amber-200 bg-amber-50 text-amber-950'
          }`}
        >
          {isSimulated ? (
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
          ) : (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          )}
          <div className="leading-relaxed">
            <span className="font-semibold">
              {isSimulated ? 'Live What-If Simulation: ' : 'Sensor Reliability Alert: '}
            </span>
            <span>{comparisonNote}</span>
          </div>
        </div>
      )}
    </section>
  );
}
