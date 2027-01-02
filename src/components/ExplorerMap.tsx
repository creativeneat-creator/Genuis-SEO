import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { ShieldCheck } from 'lucide-react';
import type { ExplorerRankedResult } from '../../shared/explorerContracts';

export interface ExplorerMapProps {
  items: ExplorerRankedResult[];
  selectedId?: string | null;
  onSelect: (explorerId: string) => void;
  lang: string;
}

/**
 * Carte interactive Leaflet — affiche uniquement les coordonnées publiques ou approximatives.
 * Aucune adresse personnelle privée n'est exposée, aucun asset image base64.
 */
function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const ExplorerMap: React.FC<ExplorerMapProps> = ({
  items,
  selectedId,
  onSelect,
  lang,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const lastBoundsKeyRef = useRef<string>('');

  const geoItems = React.useMemo(
    () =>
      items.filter((item) => {
        const loc = item.resource.publishableLocation;
        if (!loc || loc.precision === 'hidden') return false;
        return (
          typeof loc.lat === 'number' &&
          typeof loc.lng === 'number' &&
          Number.isFinite(loc.lat) &&
          Number.isFinite(loc.lng) &&
          Math.abs(loc.lat) <= 90 &&
          Math.abs(loc.lng) <= 180
        );
      }),
    [items]
  );

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: [6.3703, 2.3912],
      zoom: 10,
      scrollWheelZoom: true,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);
    const layer = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerRef.current = layer;

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
      lastBoundsKeyRef.current = '';
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const bounds: L.LatLngExpression[] = [];
    const boundsParts: string[] = [];

    for (const item of geoItems) {
      const r = item.resource;
      const loc = r.publishableLocation!;
      const lat = loc.lat!;
      const lng = loc.lng!;
      bounds.push([lat, lng]);
      boundsParts.push(`${r.explorerId}:${lat.toFixed(4)},${lng.toFixed(4)}`);

      const isSelected = selectedId === r.explorerId;
      const isSponsored = item.sponsored;
      const bg = isSponsored ? '#d97706' : isSelected ? '#0f766e' : '#0d9488';
      const ring = isSelected ? '0 0 0 4px rgba(13,148,136,0.32)' : '0 2px 6px rgba(15,23,42,0.3)';

      const icon = L.divIcon({
        className: 'gseo-explorer-pin',
        html: `<div style="width:${isSelected ? 22 : 18}px;height:${isSelected ? 22 : 18}px;border-radius:9999px;background:${bg};border:2.5px solid #fff;box-shadow:${ring};"></div>`,
        iconSize: [isSelected ? 22 : 18, isSelected ? 22 : 18],
        iconAnchor: [isSelected ? 11 : 9, isSelected ? 11 : 9],
      });

      const marker = L.marker([lat, lng], { icon });
      const labelEsc = escapeHtml(r.title);
      const placeEsc = escapeHtml(loc.displayLabel || loc.city || loc.countryCode || '');
      marker.bindTooltip(
        `<div style="font-size:12px;font-weight:700;color:#0f172a;">${labelEsc}</div><div style="font-size:11px;color:#475569;">${placeEsc}${loc.precision === 'neighborhood' ? ' (approx.)' : ''}</div>`,
        { direction: 'top', offset: [0, -10] }
      );
      marker.on('click', () => onSelect(r.explorerId));
      marker.addTo(layer);
    }

    const boundsKey = boundsParts.sort().join('|');
    if (boundsKey !== lastBoundsKeyRef.current) {
      lastBoundsKeyRef.current = boundsKey;
      if (bounds.length === 1) {
        map.setView(bounds[0], 13, { animate: true });
      } else if (bounds.length > 1) {
        map.fitBounds(L.latLngBounds(bounds).pad(0.18), { maxZoom: 13 });
      }
    }

    const t = window.setTimeout(() => map.invalidateSize(), 80);
    return () => window.clearTimeout(t);
  }, [geoItems, selectedId, onSelect]);

  return (
    <div className="relative flex-1 min-h-[380px] h-full w-full overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900">
      <div ref={containerRef} className="w-full h-full min-h-[380px] z-0" />
      <div className="pointer-events-none absolute bottom-3 left-3 right-3 z-[400] flex items-center justify-between gap-2 rounded-xl border border-slate-200/90 dark:border-slate-700/90 bg-white/95 dark:bg-slate-950/95 px-3 py-2 text-[11px] text-slate-600 dark:text-slate-300 shadow-md backdrop-blur-sm">
        <div className="flex items-center gap-1.5 min-w-0">
          <ShieldCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
          <span className="truncate">
            {lang === 'fr'
              ? 'Seules les coordonnées publiques ou approximatives sont affichées. Les adresses personnelles restent masquées.'
              : 'Only public or approximate coordinates are shown. Private residential addresses remain protected.'}
          </span>
        </div>
        <span className="font-mono text-[10px] font-bold text-slate-500 dark:text-slate-400 shrink-0">
          {geoItems.length} {lang === 'fr' ? 'repère(s)' : 'pin(s)'}
        </span>
      </div>
    </div>
  );
};
