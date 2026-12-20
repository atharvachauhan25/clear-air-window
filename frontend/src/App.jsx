import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, RefreshCw, Wind } from 'lucide-react';
import { fetchGrounds, getApiBase, runSimulation, triggerIngest } from './api';
import KpiOverview from './components/KpiOverview';
import GroundsTable from './components/GroundsTable';
import GroundsMap from './components/GroundsMap';
import HourlyChart from './components/HourlyChart';
import SimulatorPanel from './components/SimulatorPanel';

export default function App() {
  const [snapshot, setSnapshot] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [isSimulated, setIsSimulated] = useState(false);
  const [previewOverride, setPreviewOverride] = useState(null);
  const [error, setError] = useState('');

  const loadGrounds = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchGrounds();
      setSnapshot(data);
      setIsSimulated(false);
      setPreviewOverride(null);
      if (data.grounds?.length) {
        setSelectedId(data.topPickId || data.grounds[0].id);
      }
    } catch (err) {
      setError(err.message || 'Unable to reach Clear Air Window API.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGrounds();
  }, []);

  const handleIngest = async () => {
    setRefreshing(true);
    setError('');
    try {
      const data = await triggerIngest();
      setSnapshot(data);
      setIsSimulated(false);
      setPreviewOverride(null);
      if (data.grounds?.length) {
        setSelectedId(data.topPickId || data.grounds[0].id);
      }
    } catch (err) {
      setError(err.message || 'Failed to refresh ingestion.');
    } finally {
      setRefreshing(false);
    }
  };

  const handleSimulate = async (payload) => {
    setSimulating(true);
    setError('');
    try {
      const res = await runSimulation(payload);
      setSnapshot((prev) => ({
        ...(prev || {}),
        dataSource: res.dataSource,
        topPickId: res.topPickId,
        grounds: res.grounds,
        comparisonNote: `${res.simulatedGround.name} simulated at ${res.simulatedGround.distanceKm} km away and ${res.simulatedGround.ageMinutes}m old → ${res.simulatedGround.confidenceTier} confidence (${res.simulatedGround.confidenceScore}%), band ${res.simulatedGround.aqiRange[0]}–${res.simulatedGround.aqiRange[1]}. Top pick is now ${res.grounds[0].name}.`,
      }));
      setSelectedId(payload.groundId);
      setIsSimulated(true);
      setPreviewOverride(null);
    } catch (err) {
      setError(err.message || 'Simulation failed.');
    } finally {
      setSimulating(false);
    }
  };

  const handleSelectGround = (id) => {
    setSelectedId(id);
    setPreviewOverride(null);
  };

  const grounds = snapshot?.grounds || [];
  const topGround = grounds[0] || null;
  const selectedGround = useMemo(
    () => grounds.find((g) => g.id === selectedId) || topGround,
    [grounds, selectedId, topGround]
  );

  const sourceLabel =
    snapshot?.dataSource && snapshot.dataSource !== 'open-meteo'
      ? `EventBridge · ${snapshot.dataSource}`
      : 'EventBridge · Open-Meteo';

  return (
    <div className="min-h-screen bg-[#F1F4F8] text-slate-900">
      {/* Crisp Meteorological Navy Top Navigation (Weather.com / AccuWeather style) */}
      <header className="sticky top-0 z-40 border-b border-slate-800 bg-[#0F2744] text-white shadow-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#2563EB] text-white shadow-xs">
              <Wind className="h-4 w-4 stroke-[2.4]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-lg font-bold tracking-tight text-white leading-none">
                  Clear Air Window
                </h1>
                <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-sky-200">
                  Ahmedabad, IN
                </span>
              </div>
              <p className="mt-1 text-xs font-normal text-slate-300">
                Campus Cricket Air-Quality &amp; Sensor Confidence Forecast
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span
              title={snapshot?.storageMode ? `Storage: ${snapshot.storageMode}` : 'Live telemetry'}
              className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.08] px-3 py-1.5 font-mono text-[11px] font-medium text-slate-200"
            >
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              {sourceLabel}
            </span>

            <button
              type="button"
              onClick={handleIngest}
              disabled={refreshing || loading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#F97316] px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#EA580C] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              {refreshing ? 'Syncing...' : 'Sync Live AQI'}
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {error && (
          <div className="mb-6 flex items-start gap-3 rounded-2xl border border-rose-500/25 bg-rose-50 px-4 py-3 text-sm text-rose-900 shadow-xs">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <div>
              <span className="font-semibold">API Connection Issue ({getApiBase()}): </span>
              {error}
              <p className="mt-0.5 text-xs text-rose-700">
                Make sure the local backend (`python src/local_server.py`) or AWS API Gateway is running.
              </p>
            </div>
          </div>
        )}

        {loading && !snapshot ? (
          <div className="console-card rounded-2xl p-12 text-center text-sm text-slate-500">
            Loading Ahmedabad air quality &amp; station telemetry...
          </div>
        ) : (
          <main className="space-y-6">
            {/* 1. Unified Dark Captain's Call Hero */}
            <KpiOverview
              topGround={topGround}
              comparisonNote={snapshot?.comparisonNote}
              isSimulated={isSimulated}
            />

            {/* 2. Telemetry & Confidence Ranking Table */}
            <GroundsTable
              grounds={grounds}
              selectedId={selectedGround?.id}
              onSelectGround={handleSelectGround}
            />

            {/* 3. Spatial Distance & Uncertainty Map + Tactile Drift Inspector */}
            <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <GroundsMap
                  grounds={grounds}
                  selectedId={selectedGround?.id}
                  onSelectGround={handleSelectGround}
                  previewOverride={previewOverride}
                />
              </div>
              <div className="lg:col-span-5">
                <SimulatorPanel
                  grounds={grounds}
                  selectedGround={selectedGround}
                  onSelectGround={handleSelectGround}
                  onSimulate={handleSimulate}
                  onReset={loadGrounds}
                  onPreviewChange={setPreviewOverride}
                  simulating={simulating}
                  isSimulated={isSimulated}
                />
              </div>
            </section>

            {/* 4. 24-Hour Smog Forecast & Confidence Ribbon + 4 Session Cards */}
            <HourlyChart ground={selectedGround} />
          </main>
        )}

        <footer className="mt-10 border-t border-slate-900/[0.08] pt-5 text-center font-mono text-[11px] text-slate-400">
          EventBridge (15m schedule) → Lambda (Ingest &amp; API) → DynamoDB → Amplify · Open-Meteo
        </footer>
      </div>
    </div>
  );
}
