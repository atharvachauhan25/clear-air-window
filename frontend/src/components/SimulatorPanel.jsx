import React, { useEffect, useRef, useState } from 'react';
import * as Select from '@radix-ui/react-select';
import * as Slider from '@radix-ui/react-slider';
import NumberFlow from '@number-flow/react';
import { Check, ChevronDown, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { formatAge } from './KpiOverview';

function getRiskTone(ratio) {
  if (ratio <= 0.33) {
    return {
      border: '#059669',
      ring: 'rgba(16, 185, 129, 0.22)',
      textClass: 'text-emerald-700',
    };
  }
  if (ratio <= 0.66) {
    return {
      border: '#d97706',
      ring: 'rgba(245, 158, 11, 0.24)',
      textClass: 'text-amber-700',
    };
  }
  return {
    border: '#e11d48',
    ring: 'rgba(244, 63, 94, 0.24)',
    textClass: 'text-rose-700',
  };
}

function RiskSlider({
  label,
  value,
  min,
  max,
  step,
  minLabel,
  maxLabel,
  onValueChange,
  readout,
}) {
  const ratio = Math.max(0, Math.min(1, (value - min) / (max - min)));
  const tone = getRiskTone(ratio);
  const pct = Math.max(2, ratio * 100);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-slate-700">{label}</span>
        <div className={`font-mono font-bold tabular-nums ${tone.textClass}`}>{readout}</div>
      </div>

      <Slider.Root
        min={min}
        max={max}
        step={step}
        value={[value]}
        onValueChange={([v]) => onValueChange(v)}
        aria-label={label}
        className="relative flex h-6 w-full touch-none select-none items-center"
      >
        <Slider.Track className="relative h-2 w-full grow overflow-hidden rounded-full bg-slate-200/80 ring-1 ring-inset ring-slate-900/[0.06]">
          <Slider.Range
            className="absolute h-full rounded-full transition-[background-size] duration-150"
            style={{
              background: 'linear-gradient(90deg, #10b981 0%, #f59e0b 52%, #f43f5e 100%)',
              backgroundSize: `${(100 / pct) * 100}% 100%`,
            }}
          />
        </Slider.Track>
        <Slider.Thumb
          className="block h-5 w-5 cursor-grab rounded-full border-2 bg-white shadow-[0_2px_8px_rgba(15,23,42,0.22)] transition-transform hover:scale-110 active:cursor-grabbing focus:outline-none"
          style={{
            borderColor: tone.border,
            boxShadow: `0 0 0 4px ${tone.ring}, 0 2px 8px rgba(15,23,42,0.22)`,
          }}
        />
      </Slider.Root>

      <div className="flex justify-between font-mono text-[11px] text-slate-400 tabular-nums">
        <span>{minLabel}</span>
        <span>{maxLabel}</span>
      </div>
    </div>
  );
}

export default function SimulatorPanel({
  grounds,
  selectedGround,
  onSelectGround,
  onSimulate,
  onReset,
  onPreviewChange,
  simulating,
  isSimulated,
}) {
  const [groundId, setGroundId] = useState(selectedGround?.id || '');
  const [distanceKm, setDistanceKm] = useState(selectedGround?.distanceKm ?? 5);
  const [ageMinutes, setAgeMinutes] = useState(selectedGround?.ageMinutes ?? 120);
  const [rawAqi, setRawAqi] = useState(selectedGround?.rawAqi ?? 130);
  const debounceRef = useRef(null);

  useEffect(() => {
    if (selectedGround) {
      setGroundId(selectedGround.id);
      setDistanceKm(selectedGround.distanceKm);
      setAgeMinutes(selectedGround.ageMinutes);
      setRawAqi(selectedGround.rawAqi);
    }
  }, [
    selectedGround?.id,
    selectedGround?.distanceKm,
    selectedGround?.ageMinutes,
    selectedGround?.rawAqi,
  ]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const scheduleSimulate = (nextValues) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      onSimulate(nextValues);
    }, 120);
  };

  const handleGroundChange = (id) => {
    setGroundId(id);
    onPreviewChange?.(null);
    const g = grounds.find((item) => item.id === id);
    if (g) {
      setDistanceKm(g.distanceKm);
      setAgeMinutes(g.ageMinutes);
      setRawAqi(g.rawAqi);
    }
    onSelectGround?.(id);
  };

  const updateSlider = (field, rawVal) => {
    const numVal = Number(rawVal);
    const next = {
      groundId,
      distanceKm: field === 'distanceKm' ? numVal : Number(distanceKm),
      ageMinutes: field === 'ageMinutes' ? numVal : Number(ageMinutes),
      rawAqi: field === 'rawAqi' ? numVal : Number(rawAqi),
    };
    if (field === 'distanceKm') setDistanceKm(numVal);
    if (field === 'ageMinutes') setAgeMinutes(numVal);
    if (field === 'rawAqi') setRawAqi(numVal);

    onPreviewChange?.(next);
    scheduleSimulate(next);
  };

  const handleResetClick = () => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    onPreviewChange?.(null);
    onReset();
  };

  const activeGround = grounds.find((g) => g.id === groundId) || selectedGround;

  return (
    <aside
      className={`console-card flex h-full flex-col justify-between overflow-hidden rounded-xl transition-colors ${
        isSimulated ? 'ring-2 ring-amber-500/40' : ''
      }`}
    >
      <div>
        {/* Inspector Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                <SlidersHorizontal className="h-3.5 w-3.5" />
              </div>
              <h3 className="font-display text-base font-bold tracking-tight text-slate-900">
                Staleness &amp; Distance Inspector
              </h3>
              {isSimulated && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-50 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-amber-800">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-500" />
                  Simulating Drift
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Drag any slider to watch confidence decay, map halos expand, and #1 ranks flip live.
            </p>
          </div>

          <button
            type="button"
            onClick={handleResetClick}
            disabled={!isSimulated && !simulating}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-40 ${
              isSimulated
                ? 'border-[#0F2744] bg-[#0F2744] text-white shadow-xs hover:bg-slate-800'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Live
          </button>
        </div>

        {/* Custom Radix Select + Risk Sliders */}
        <div className="space-y-5 px-5 pt-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Target Ground</label>
            <Select.Root value={groundId} onValueChange={handleGroundChange}>
              <Select.Trigger
                aria-label="Target Ground"
                className="mt-1.5 flex w-full items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left text-sm font-medium text-slate-900 shadow-2xs transition-colors hover:bg-white focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              >
                <Select.Value placeholder="Select cricket ground..." />
                <Select.Icon className="text-slate-500">
                  <ChevronDown className="h-4 w-4" />
                </Select.Icon>
              </Select.Trigger>

              <Select.Portal>
                <Select.Content
                  position="popper"
                  sideOffset={6}
                  className="z-50 w-[var(--radix-select-trigger-width)] overflow-hidden rounded-xl border border-slate-900/12 bg-white p-1.5 shadow-xl"
                >
                  <Select.Viewport>
                    {grounds.map((g) => (
                      <Select.Item
                        key={g.id}
                        value={g.id}
                        className="relative flex cursor-pointer select-none items-center justify-between rounded-lg px-3 py-2 text-xs font-medium text-slate-800 outline-none transition-colors data-[highlighted]:bg-emerald-50 data-[highlighted]:text-emerald-950"
                      >
                        <Select.ItemText>
                          {g.name} ({g.area})
                        </Select.ItemText>
                        <Select.ItemIndicator className="text-emerald-600">
                          <Check className="h-3.5 w-3.5" />
                        </Select.ItemIndicator>
                      </Select.Item>
                    ))}
                  </Select.Viewport>
                </Select.Content>
              </Select.Portal>
            </Select.Root>
          </div>

          <RiskSlider
            label="Nearest Station Distance"
            value={Number(distanceKm)}
            min={0.2}
            max={15}
            step={0.2}
            minLabel="0.2 km"
            maxLabel="15 km"
            onValueChange={(val) => updateSlider('distanceKm', val)}
            readout={
              <NumberFlow
                value={Number(distanceKm)}
                format={{ minimumFractionDigits: 2, maximumFractionDigits: 2 }}
                suffix=" km"
              />
            }
          />

          <RiskSlider
            label="Reading Staleness (Age)"
            value={Number(ageMinutes)}
            min={5}
            max={360}
            step={5}
            minLabel="5m"
            maxLabel="6h"
            onValueChange={(val) => updateSlider('ageMinutes', val)}
            readout={
              <span className="inline-flex items-center gap-1.5">
                <NumberFlow value={Number(ageMinutes)} suffix=" min" />
                <span className="text-[11px] font-medium text-slate-400">
                  ({formatAge(Number(ageMinutes))})
                </span>
              </span>
            }
          />

          <RiskSlider
            label="Reported Station AQI"
            value={Number(rawAqi)}
            min={50}
            max={260}
            step={2}
            minLabel="50 Good"
            maxLabel="260 Very Unhealthy"
            onValueChange={(val) => updateSlider('rawAqi', val)}
            readout={<NumberFlow value={Number(rawAqi)} suffix=" US-AQI" />}
          />
        </div>
      </div>

      {/* Selected Ground Live Summary Strip + Engine Status */}
      <div className="mt-5 space-y-2.5 border-t border-slate-200 bg-slate-50/70 px-5 py-4">
        {activeGround && (
          <div className="grid grid-cols-3 gap-2 rounded-lg border border-slate-800 bg-[#102A43] p-3.5 font-mono text-xs text-white shadow-xs tabular-nums">
            <div>
              <div className="font-sans text-[10px] font-medium uppercase tracking-wider text-sky-200/80">
                Band
              </div>
              <div className="mt-0.5 font-bold text-white">
                <NumberFlow value={activeGround.aqiRange[0]} />–
                <NumberFlow value={activeGround.aqiRange[1]} />
              </div>
            </div>
            <div>
              <div className="font-sans text-[10px] font-medium uppercase tracking-wider text-sky-200/80">
                Confidence
              </div>
              <div className="mt-0.5 font-bold text-emerald-300">
                <NumberFlow value={activeGround.confidenceScore} suffix="%" />{' '}
                <span className="font-sans text-[11px] font-medium text-slate-300">
                  {activeGround.confidenceTier}
                </span>
              </div>
            </div>
            <div>
              <div className="font-sans text-[10px] font-medium uppercase tracking-wider text-sky-200/80">
                Eff. Risk
              </div>
              <div className="mt-0.5 font-bold text-amber-300">
                <NumberFlow
                  value={activeGround.effectiveRiskAqi}
                  format={{ minimumFractionDigits: 1, maximumFractionDigits: 1 }}
                />
              </div>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-600 shadow-2xs">
          <span className="inline-flex items-center gap-2 font-medium">
            <span className={`h-2 w-2 rounded-full ${simulating ? 'animate-ping bg-amber-500' : 'bg-blue-600'}`} />
            Lambda Confidence Engine
          </span>
          <span className="font-mono text-[11px] font-semibold text-slate-800">
            {simulating
              ? 'Recalculating...'
              : isSimulated
              ? 'Simulated Drift'
              : 'Synced with Live'}
          </span>
        </div>
      </div>
    </aside>
  );
}
