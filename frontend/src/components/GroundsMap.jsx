import React, { useEffect, useMemo, useRef } from 'react';
import L from 'leaflet';
import { Crosshair, Map as MapIcon, Maximize2 } from 'lucide-react';

const GROUND_FALLBACK_COORDS = {
  'gujarat-uni': { lat: 23.0365, lng: 72.546 },
  'riverfront-park': { lat: 23.0472, lng: 72.5735 },
  'ld-college': { lat: 23.0338, lng: 72.5466 },
  'motera-nets': { lat: 23.0917, lng: 72.5975 },
  'bopal-ground': { lat: 23.0182, lng: 72.4675 },
};

const STATION_COORDS = {
  'gujarat-uni': { lat: 23.0398, lng: 72.5492, name: 'Navrangpura Campus Monitor' },
  'riverfront-park': { lat: 23.0415, lng: 72.5712, name: 'Riverfront Promenade Sensor' },
  'ld-college': { lat: 23.0165, lng: 72.5598, name: 'Paldi Ashram Rd Station' },
  'motera-nets': { lat: 23.1352, lng: 72.581, name: 'Chandkheda Peripheral Station' },
  'bopal-ground': { lat: 23.0985, lng: 72.5265, name: 'Gota Highway Reference Station' },
};

function computeLiveConfidence(distanceKm, ageMinutes) {
  const d = Math.max(0, Number(distanceKm) || 0);
  const age = Math.max(0, Number(ageMinutes) || 0);
  const distanceFactor = Math.exp(-d / 6.0);
  const effectiveAge = Math.max(0, age - 10.0);
  const freshnessFactor = Math.exp(-effectiveAge / 120.0);
  const score = Math.max(
    5,
    Math.min(99, Math.round(100 * (0.55 * distanceFactor + 0.45 * freshnessFactor)))
  );
  const tier = score >= 70 ? 'High' : score >= 40 ? 'Medium' : 'Low';
  return { score, tier };
}

function tierColor(tier) {
  if (tier === 'High') return '#16A34A';
  if (tier === 'Medium') return '#D97706';
  return '#DC2626';
}

export default function GroundsMap({ grounds, selectedId, onSelectGround, previewOverride }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);
  const onSelectRef = useRef(onSelectGround);
  const lastFlownIdRef = useRef(null);

  useEffect(() => {
    onSelectRef.current = onSelectGround;
  }, [onSelectGround]);

  const enrichedGrounds = useMemo(() => {
    return (grounds || []).map((g, idx) => {
      const fallback = GROUND_FALLBACK_COORDS[g.id] || { lat: 23.04, lng: 72.55 };
      const gLat = Number(g.latitude ?? fallback.lat);
      const gLng = Number(g.longitude ?? fallback.lng);
      const station = STATION_COORDS[g.id] || {
        lat: gLat + 0.005,
        lng: gLng + 0.005,
        name: g.stationName,
      };

      const isOverridden = previewOverride && previewOverride.groundId === g.id;
      const distanceKm = isOverridden ? Number(previewOverride.distanceKm) : Number(g.distanceKm);
      const ageMinutes = isOverridden ? Number(previewOverride.ageMinutes) : Number(g.ageMinutes);
      const { score, tier } = isOverridden
        ? computeLiveConfidence(distanceKm, ageMinutes)
        : { score: g.confidenceScore, tier: g.confidenceTier };

      const radiusMeters = Math.round(
        260 + Math.max(0, distanceKm) * 205 + Math.min(Math.max(0, ageMinutes), 360) * 5.2
      );

      return {
        ...g,
        rank: idx + 1,
        gLat,
        gLng,
        sLat: station.lat,
        sLng: station.lng,
        effectiveDistanceKm: distanceKm,
        effectiveAgeMinutes: ageMinutes,
        effectiveTier: tier,
        effectiveScore: score,
        color: tierColor(tier),
        radiusMeters,
      };
    });
  }, [grounds, previewOverride]);

  const activeGround = enrichedGrounds.find((g) => g.id === selectedId) || enrichedGrounds[0];

  const fitAllGrounds = () => {
    const map = mapRef.current;
    if (!map || !enrichedGrounds.length) return;
    const bounds = L.latLngBounds([]);
    enrichedGrounds.forEach((g) => {
      bounds.extend([g.gLat, g.gLng]);
      bounds.extend([g.sLat, g.sLng]);
    });
    map.fitBounds(bounds, { padding: [44, 44], maxZoom: 13 });
  };

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return undefined;

    const map = L.map(containerRef.current, {
      center: [23.05, 72.55],
      zoom: 12,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  // Draw uncertainty halos, dashed sensor links, and ranked ground markers
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group || !enrichedGrounds.length) return;

    group.clearLayers();

    enrichedGrounds.forEach((g) => {
      const isSelected = g.id === selectedId;
      const groundPos = [g.gLat, g.gLng];
      const stationPos = [g.sLat, g.sLng];

      // 1. Dynamic Uncertainty Circle Halo
      L.circle(groundPos, {
        radius: g.radiusMeters,
        color: g.color,
        weight: isSelected ? 2 : 1,
        opacity: isSelected ? 0.9 : 0.45,
        fillColor: g.color,
        fillOpacity: isSelected ? 0.22 : 0.09,
        interactive: false,
      }).addTo(group);

      // 2. Dashed Ground-to-Sensor Polyline
      L.polyline([groundPos, stationPos], {
        color: isSelected ? g.color : '#475569',
        weight: isSelected ? 2.5 : 1.5,
        opacity: isSelected ? 0.9 : 0.45,
        dashArray: '6, 6',
        interactive: false,
      }).addTo(group);

      // 3. Sensor Marker
      L.circleMarker(stationPos, {
        radius: isSelected ? 6 : 4.5,
        color: '#FFFFFF',
        weight: 1.5,
        fillColor: '#0F2744',
        fillOpacity: 1,
      })
        .bindTooltip(`${g.stationName} (${g.effectiveDistanceKm.toFixed(2)} km)`, {
          direction: 'top',
        })
        .addTo(group);

      // 4. Ranked Cricket Ground Pin
      const bg = g.rank === 1 ? '#0F2744' : g.color;
      const ring = isSelected ? 'box-shadow: 0 0 0 4px rgba(37,99,235,0.28);' : '';
      const icon = L.divIcon({
        className: 'custom-ground-pin',
        html: `<div style="display:flex;align-items:center;justify-content:center;width:${
          isSelected ? 28 : 22
        }px;height:${
          isSelected ? 28 : 22
        }px;border-radius:9999px;background:${bg};color:#fff;font-family:JetBrains Mono,monospace;font-size:11px;font-weight:700;border:2px solid #fff;${ring}cursor:pointer;">${
          g.rank
        }</div>`,
        iconSize: isSelected ? [28, 28] : [22, 22],
        iconAnchor: isSelected ? [14, 14] : [11, 11],
      });

      const marker = L.marker(groundPos, { icon, zIndexOffset: isSelected ? 1000 : 100 })
        .bindTooltip(`#${g.rank} ${g.name} · Band ${g.aqiRange[0]}–${g.aqiRange[1]}`, {
          direction: 'top',
        })
        .addTo(group);

      marker.on('click', () => {
        onSelectRef.current?.(g.id);
      });
    });
  }, [enrichedGrounds, selectedId]);

  // Smoothly focus active ground when selection changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedId || !activeGround) return;
    if (lastFlownIdRef.current === selectedId) return;
    lastFlownIdRef.current = selectedId;

    const bounds = L.latLngBounds([
      [activeGround.gLat, activeGround.gLng],
      [activeGround.sLat, activeGround.sLng],
    ]);
    map.fitBounds(bounds, { padding: [64, 64], maxZoom: 13.5, animate: true });
  }, [selectedId, activeGround]);

  return (
    <section className="console-card flex h-full flex-col overflow-hidden rounded-xl">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-5 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-700 ring-1 ring-blue-600/15">
            <MapIcon className="h-4 w-4" />
          </div>
          <div>
            <h3 className="font-display text-base font-bold tracking-tight text-slate-900">
              Ahmedabad Ground-to-Sensor Map
            </h3>
            <p className="text-xs text-slate-500">
              Uncertainty halo &amp; station link distance scale dynamically with sensor drift.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {activeGround && (
            <span className="hidden items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[11px] font-medium text-slate-700 sm:inline-flex">
              <Crosshair className="h-3 w-3 text-blue-600" />
              Halo ~{(activeGround.radiusMeters / 1000).toFixed(2)} km
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              lastFlownIdRef.current = null;
              fitAllGrounds();
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            <Maximize2 className="h-3 w-3" />
            All Grounds
          </button>
        </div>
      </div>

      <div className="relative min-h-[360px] flex-1 bg-slate-100">
        <div ref={containerRef} className="z-0 h-full min-h-[360px] w-full" />

        {/* Bottom Spatial Telemetry Overlay */}
        <div className="pointer-events-none absolute inset-x-3 bottom-3 z-[400] flex flex-wrap items-center justify-between gap-2">
          <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white/95 px-3 py-1.5 text-[11px] text-slate-700 shadow-sm backdrop-blur-sm">
            {activeGround && (
              <>
                <span className="font-semibold text-slate-900">
                  #{activeGround.rank} {activeGround.area}
                </span>
                <span className="text-slate-300">|</span>
                <span className="font-mono tabular-nums">
                  Sensor: <strong>{activeGround.effectiveDistanceKm.toFixed(2)} km</strong>
                </span>
                <span className="text-slate-300">|</span>
                <span className="font-mono tabular-nums">
                  Confidence: <strong>{activeGround.effectiveScore}%</strong> ({activeGround.effectiveTier})
                </span>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
