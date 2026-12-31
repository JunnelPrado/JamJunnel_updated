import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { Loader2, MapPin, Navigation } from 'lucide-react';
import type { Memory } from '../types';
import { formatShortDate } from '../utils/archive';
import { searchLocations } from '../lib/locationApi';
import { MemoryMedia } from './MemoryMedia';

interface MemoryMapViewProps {
  items: Array<{ memory: Memory; isPrivateOwned: boolean }>;
  userUid?: string | null;
  onOpenMemory: (memory: Memory, isPrivateOwned: boolean) => void;
}

interface GeoCoords {
  lat: number;
  lon: number;
}

const GEO_CACHE_KEY = 'jam_junnel_geocode_cache_v1';

function readGeoCache(): Record<string, GeoCoords | null> {
  try {
    const raw = localStorage.getItem(GEO_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, GeoCoords | null>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeGeoCache(cache: Record<string, GeoCoords | null>): void {
  try {
    localStorage.setItem(GEO_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // ignore quota errors
  }
}

function parseLatLonString(input: string): GeoCoords | null {
  const m = input.trim().match(/^(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lon = Number(m[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  return { lat, lon };
}

function createPinIcon(count: number, selected: boolean): L.DivIcon {
  const bg = selected ? '#1E40AF' : '#0F172A';
  const ring = selected ? '0 0 0 4px rgba(30,64,175,0.28)' : '0 4px 12px rgba(15,23,42,0.35)';
  return L.divIcon({
    className: 'memory-map-pin-wrapper',
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    html: `<div style="width:34px;height:34px;border-radius:9999px;background:${bg};color:#fff;border:2.5px solid #fff;box-shadow:${ring};display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;font-family:var(--font-mono),monospace;">${count}</div>`,
  });
}

export function MemoryMapView({ items, userUid = null, onOpenMemory }: MemoryMapViewProps) {
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<L.LayerGroup | null>(null);

  const [geoMap, setGeoMap] = useState<Record<string, GeoCoords | null>>(() => readGeoCache());
  const [geocoding, setGeocoding] = useState(false);
  const [selectedLocKey, setSelectedLocKey] = useState<string | null>(null);

  const locationGroups = useMemo(() => {
    const grouped = new Map<
      string,
      { key: string; label: string; items: Array<{ memory: Memory; isPrivateOwned: boolean }> }
    >();
    for (const entry of items) {
      const raw = (entry.memory.location || '').trim();
      if (!raw) continue;
      const key = raw.toLowerCase();
      const existing = grouped.get(key);
      if (existing) {
        existing.items.push(entry);
      } else {
        grouped.set(key, { key, label: raw, items: [entry] });
      }
    }
    return Array.from(grouped.values()).sort((a, b) => b.items.length - a.items.length);
  }, [items]);

  // Geocode unique location names once and cache in localStorage
  useEffect(() => {
    const missing = locationGroups.filter((g) => !(g.key in geoMap));
    if (missing.length === 0) return;
    let active = true;
    const controller = new AbortController();
    setGeocoding(true);

    (async () => {
      const next: Record<string, GeoCoords | null> = { ...geoMap };
      let changed = false;
      for (const group of missing) {
        if (!active) break;
        const direct = parseLatLonString(group.label);
        if (direct) {
          next[group.key] = direct;
          changed = true;
          continue;
        }
        try {
          const results = await searchLocations(group.label, controller.signal);
          const first = results.find(
            (r) => Number.isFinite(r.lat) && Number.isFinite(r.lon) && (r.lat !== 0 || r.lon !== 0)
          );
          next[group.key] = first ? { lat: first.lat, lon: first.lon } : null;
          changed = true;
        } catch (err: any) {
          if (err?.name === 'AbortError') break;
          next[group.key] = null;
          changed = true;
        }
      }
      if (active && changed) {
        writeGeoCache(next);
        setGeoMap(next);
      }
      if (active) setGeocoding(false);
    })();

    return () => {
      active = false;
      controller.abort();
    };
  }, [locationGroups, geoMap]);

  const plottedGroups = useMemo(
    () =>
      locationGroups
        .map((g) => ({ ...g, coords: geoMap[g.key] || null }))
        .filter((g): g is typeof g & { coords: GeoCoords } => Boolean(g.coords)),
    [locationGroups, geoMap]
  );

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;
    const map = L.map(mapElRef.current, {
      center: [12.8797, 121.774], // Philippines default view
      zoom: 5,
      zoomControl: true,
      scrollWheelZoom: true,
    });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      className: 'memory-map-tiles',
      maxZoom: 18,
    }).addTo(map);
    markersRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      markersRef.current = null;
    };
  }, []);

  // Update markers whenever plotted groups or selected pin change
  useEffect(() => {
    const map = mapRef.current;
    const groupLayer = markersRef.current;
    if (!map || !groupLayer) return;

    groupLayer.clearLayers();
    if (plottedGroups.length === 0) return;

    for (const g of plottedGroups) {
      const marker = L.marker([g.coords.lat, g.coords.lon], {
        icon: createPinIcon(g.items.length, selectedLocKey === g.key),
        title: `${g.label} (${g.items.length})`,
      });
      marker.on('click', () => {
        setSelectedLocKey(g.key);
        map.flyTo([g.coords.lat, g.coords.lon], Math.max(map.getZoom(), 11), { duration: 0.45 });
      });
      marker.addTo(groupLayer);
    }

    if (!selectedLocKey) {
      if (plottedGroups.length === 1) {
        map.setView([plottedGroups[0].coords.lat, plottedGroups[0].coords.lon], 11);
      } else {
        const bounds = L.latLngBounds(plottedGroups.map((g) => [g.coords.lat, g.coords.lon]));
        map.fitBounds(bounds.pad(0.28), { maxZoom: 13 });
      }
    }
  }, [plottedGroups, selectedLocKey]);

  const activeGroup = useMemo(
    () => locationGroups.find((g) => g.key === selectedLocKey) || locationGroups[0] || null,
    [locationGroups, selectedLocKey]
  );

  const handleFocusGroup = (key: string) => {
    setSelectedLocKey(key);
    const coords = geoMap[key];
    if (coords && mapRef.current) {
      mapRef.current.flyTo([coords.lat, coords.lon], 12, { duration: 0.5 });
    }
  };

  if (locationGroups.length === 0) {
    return (
      <section className="space-y-6">
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Map
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Explore every place tagged across your saved memories.
          </p>
        </div>
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center dark:border-slate-700 dark:bg-[#111827]">
          <MapPin className="mb-3 h-7 w-7 text-slate-400" />
          <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold text-slate-900 dark:text-slate-100">
            No tagged locations yet
          </h2>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-500 dark:text-slate-400">
            Add a city, beach, or landmark to any memory&apos;s location field and it will appear automatically as a clickable pin here.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Map
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {locationGroups.length} {locationGroups.length === 1 ? 'place' : 'places'} tagged across{' '}
            {locationGroups.reduce((sum, g) => sum + g.items.length, 0)} memories.
          </p>
        </div>
        {geocoding && (
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1E40AF] dark:text-[#60A5FA]" />
            <span>Pinning locations…</span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]">
          <div
            ref={mapElRef}
            data-testid="memory-map-canvas"
            className="h-[340px] sm:h-[440px] w-full"
          />
        </div>

        <aside className="lg:col-span-4 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827] max-h-[440px] overflow-y-auto">
          <div className="text-[11px] font-semibold uppercase tracking-[0.07em] text-slate-400 px-1">
            Tagged Places
          </div>
          <div className="space-y-2">
            {locationGroups.map((group) => {
              const active = activeGroup?.key === group.key;
              const pinned = Boolean(geoMap[group.key]);
              return (
                <button
                  key={group.key}
                  type="button"
                  onClick={() => handleFocusGroup(group.key)}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                    active
                      ? 'border-[#1E40AF] bg-[#1E40AF]/10 text-[#1E40AF] dark:border-[#60A5FA] dark:bg-[#2563EB]/20 dark:text-[#93C5FD]'
                      : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div className="min-w-0 flex items-center gap-2">
                    {pinned ? (
                      <Navigation className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <MapPin className="h-3.5 w-3.5 shrink-0 opacity-60" />
                    )}
                    <span className="truncate text-sm font-medium">{group.label}</span>
                  </div>
                  <span className="font-mono text-xs tabular-nums opacity-75 shrink-0">
                    {group.items.length}
                  </span>
                </button>
              );
            })}
          </div>
        </aside>
      </div>

      {activeGroup && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold text-slate-900 dark:text-slate-100">
              {activeGroup.label}
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {activeGroup.items.length} {activeGroup.items.length === 1 ? 'memory' : 'memories'}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {activeGroup.items.map(({ memory: m, isPrivateOwned }) => (
              <button
                key={`${isPrivateOwned ? 'priv' : 'pub'}-${m.id}`}
                type="button"
                onClick={() => onOpenMemory(m, isPrivateOwned)}
                className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-2.5 text-left transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-[#111827] dark:hover:border-slate-700"
              >
                <MemoryMedia
                  memory={m}
                  privateVaultUid={isPrivateOwned ? userUid : null}
                  className="h-16 w-20 rounded-lg shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {m.title}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {formatShortDate(m.capturedAt)}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
