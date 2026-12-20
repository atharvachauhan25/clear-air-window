import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { flexRender } from '@tanstack/react-table';
import {
  getCoreRowModel,
  getSortedRowModel,
  useLegacyTable,
} from '@tanstack/react-table/legacy';
import { ArrowUpDown, MapPin } from 'lucide-react';
import { formatAge, getAqiVisuals } from './KpiOverview';

const MAX_AQI_SCALE = 260;

function FreshnessTracker({ ageMinutes }) {
  const filledBars =
    ageMinutes <= 15
      ? 10
      : ageMinutes <= 30
      ? 8
      : ageMinutes <= 60
      ? 6
      : ageMinutes <= 120
      ? 4
      : 2;

  const isLive = ageMinutes < 20;
  const activeColor =
    ageMinutes <= 25
      ? 'bg-emerald-500'
      : ageMinutes <= 75
      ? 'bg-amber-500'
      : 'bg-rose-500';

  const textColor =
    ageMinutes <= 25
      ? 'text-emerald-700'
      : ageMinutes <= 75
      ? 'text-amber-700'
      : 'text-rose-700';

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-0.5" title={`Updated ${formatAge(ageMinutes)}`}>
        {Array.from({ length: 10 }).map((_, idx) => (
          <span
            key={idx}
            className={`h-3.5 w-1.5 rounded-[2px] ${
              idx < filledBars ? activeColor : 'bg-slate-200'
            }`}
          />
        ))}
        <span className={`ml-2 font-mono text-xs font-semibold tabular-nums ${textColor}`}>
          {formatAge(ageMinutes)}
        </span>
      </div>
      <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
        {isLive && (
          <span className="relative flex h-2 w-2 shrink-0" title="Fresh reading (<20m)">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
          </span>
        )}
        <span>
          {ageMinutes <= 25 ? 'Live cadence' : ageMinutes <= 75 ? 'Aging reading' : 'Stale sensor'}
        </span>
      </div>
    </div>
  );
}

function ConfidenceBandBar({ rawAqi, aqiRange, confidenceTier, confidenceScore }) {
  const [low, high] = aqiRange;
  const leftPct = Math.max(0, Math.min(95, (low / MAX_AQI_SCALE) * 100));
  const widthPct = Math.max(4, Math.min(100 - leftPct, ((high - low) / MAX_AQI_SCALE) * 100));
  const dotPct = Math.max(1, Math.min(98, (rawAqi / MAX_AQI_SCALE) * 100));

  const barColor =
    confidenceTier === 'High'
      ? 'bg-emerald-500/25 border-emerald-500'
      : confidenceTier === 'Medium'
      ? 'bg-amber-500/25 border-amber-500'
      : 'bg-rose-500/25 border-rose-500';

  const dotColor =
    confidenceTier === 'High'
      ? 'bg-emerald-600'
      : confidenceTier === 'Medium'
      ? 'bg-amber-600'
      : 'bg-rose-600';

  return (
    <div className="w-36 space-y-1.5">
      <div className="flex items-center justify-between font-mono text-xs tabular-nums">
        <span className="font-semibold text-slate-900">
          {low}–{high}
        </span>
        <span className="text-[11px] text-slate-500">{confidenceScore}% conf</span>
      </div>
      <div className="relative h-2 w-full rounded-full bg-slate-100 ring-1 ring-inset ring-slate-200/80">
        <div
          className={`absolute top-0 h-full rounded-full border ${barColor}`}
          style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
        />
        <div
          className={`absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white ${dotColor}`}
          style={{ left: `${dotPct}%` }}
        />
      </div>
    </div>
  );
}

function formatVerdictLabel(status) {
  if (status === 'Playable (Short Drills)') return 'Short Drills';
  return status;
}

function verdictPillClass(status) {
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

export default function GroundsTable({ grounds, selectedId, onSelectGround }) {
  const [sorting, setSorting] = useState([]);

  const rankById = useMemo(() => {
    const map = {};
    grounds.forEach((g, idx) => {
      map[g.id] = idx + 1;
    });
    return map;
  }, [grounds]);

  const columns = useMemo(
    () => [
      {
        accessorKey: 'name',
        header: 'Ground & Pitch',
        cell: ({ row }) => {
          const g = row.original;
          const rank = rankById[g.id];
          const isStale = g.ageMinutes > 60;
          return (
            <div className={`flex items-start gap-2.5 ${isStale ? 'opacity-65' : ''}`}>
              <span
                className={`mt-0.5 inline-flex h-5 w-6 shrink-0 items-center justify-center rounded font-mono text-[11px] font-bold tabular-nums ${
                  rank === 1
                    ? 'bg-[#0F2744] text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200'
                }`}
              >
                #{rank}
              </span>
              <div className="min-w-0">
                <div className="font-semibold text-slate-900">{g.name}</div>
                <div className="text-xs text-slate-500">
                  {g.area} · {g.pitchType}
                </div>
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: 'rawAqi',
        header: 'Raw AQI',
        cell: ({ row }) => {
          const g = row.original;
          const isStale = g.ageMinutes > 60;
          const aqiVis = getAqiVisuals(g.rawAqi);
          return (
            <div className={`flex items-center gap-2.5 tabular-nums ${isStale ? 'opacity-75' : ''}`}>
              <span
                className={`inline-flex h-8 w-10 items-center justify-center rounded-md font-mono text-sm font-bold shadow-2xs ${aqiVis.pillClass}`}
              >
                {g.rawAqi}
              </span>
              <span className="text-xs font-medium text-slate-600">{aqiVis.label}</span>
            </div>
          );
        },
      },
      {
        accessorKey: 'effectiveRiskAqi',
        header: 'Confidence Band',
        cell: ({ row }) => {
          const g = row.original;
          const isStale = g.ageMinutes > 60;
          return (
            <div className={isStale ? 'opacity-75' : ''}>
              <ConfidenceBandBar
                rawAqi={g.rawAqi}
                aqiRange={g.aqiRange}
                confidenceTier={g.confidenceTier}
                confidenceScore={g.confidenceScore}
              />
            </div>
          );
        },
      },
      {
        accessorKey: 'distanceKm',
        header: 'Nearest Station',
        cell: ({ row }) => {
          const g = row.original;
          const isStale = g.ageMinutes > 60;
          return (
            <div className={isStale ? 'opacity-65' : ''}>
              <div className="text-xs font-medium text-slate-800">{g.stationName}</div>
              <div className="mt-0.5 inline-flex items-center gap-1 font-mono text-xs text-slate-500 tabular-nums">
                <MapPin className="h-3 w-3 text-slate-400" />
                {g.distanceKm.toFixed(2)} km
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: 'ageMinutes',
        header: 'Freshness',
        cell: ({ row }) => <FreshnessTracker ageMinutes={row.original.ageMinutes} />,
      },
      {
        accessorKey: 'advisoryStatus',
        header: 'Playability Verdict',
        cell: ({ row }) => {
          const g = row.original;
          return (
            <div className="group/tip relative inline-block">
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${verdictPillClass(
                  g.advisoryStatus
                )}`}
              >
                {formatVerdictLabel(g.advisoryStatus)}
              </span>
              {/* Hover tooltip with full coaching guidance */}
              <div className="pointer-events-none invisible absolute right-0 bottom-full z-30 mb-2 w-64 rounded-xl border border-slate-900/10 bg-slate-900 px-3 py-2 text-[11px] leading-relaxed text-slate-100 opacity-0 shadow-lg transition-all group-hover/tip:visible group-hover/tip:opacity-100">
                <div className="font-semibold text-white">{g.advisoryStatus}</div>
                <div className="mt-0.5 text-slate-300">{g.advisoryReason}</div>
              </div>
            </div>
          );
        },
      },
    ],
    [rankById]
  );

  const table = useLegacyTable({
    data: grounds,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  return (
    <section className="console-card overflow-hidden rounded-xl">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-5 py-4">
        <div>
          <h2 className="font-display text-base font-bold tracking-tight text-slate-900">
            Ahmedabad Grounds Telemetry &amp; Confidence Ranking
          </h2>
          <p className="text-xs text-slate-500">
            Sorted by conservative worst-case AQI risk. Select any ground to sync the map, forecast ribbon, and drift inspector.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 font-mono text-xs font-medium text-slate-700 tabular-nums">
          <span className="h-1.5 w-1.5 rounded-full bg-blue-600" />
          {grounds.length} grounds active
        </span>
      </div>

      <div className="w-full overflow-x-auto lg:overflow-visible">
        <table className="w-full divide-y divide-slate-200 text-left text-sm">
          <thead className="bg-slate-50">
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <th
                    key={header.id}
                    scope="col"
                    onClick={header.column.getToggleSortingHandler()}
                    className="cursor-pointer select-none px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500 transition-colors hover:text-slate-900"
                  >
                    <div className="inline-flex items-center gap-1">
                      {flexRender(header.column.columnDef.header, header.getContext())}
                      <ArrowUpDown className="h-3 w-3 text-slate-400" />
                    </div>
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-slate-900/[0.06] bg-white">
            {table.getRowModel().rows.map((row) => {
              const g = row.original;
              const isSelected = g.id === selectedId;
              const isStale = g.ageMinutes > 60;
              return (
                <motion.tr
                  layout
                  transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                  key={g.id}
                  onClick={() => onSelectGround(g.id)}
                  className={`cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-blue-50/75 hover:bg-blue-50'
                      : isStale
                      ? 'bg-slate-50/60 hover:bg-slate-100/70'
                      : 'hover:bg-slate-50'
                  }`}
                >
                  {row.getVisibleCells().map((cell, cellIdx) => (
                    <td
                      key={cell.id}
                      className={`px-4 py-3.5 align-middle ${
                        cellIdx === 0
                          ? isSelected
                            ? 'border-l-4 border-l-blue-600'
                            : 'border-l-4 border-l-transparent'
                          : ''
                      }`}
                    >
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </motion.tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
