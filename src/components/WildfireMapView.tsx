import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  AlertTriangle,
  FileDown,
  Flame,
  ImageDown,
  Layers,
  Loader2,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  X,
} from 'lucide-react';
import { OPEN_BASEMAPS, OSM_LIVE_MIRROR_LAYER } from '../data/basemaps';
import {
  BUFFER_3KM_OUTER_PATH,
  BUFFER_3KM_RING_PATHS,
  BUFFER_BOUNDS,
  COFRE_LANDMARKS,
  PARK_CENTER,
  PARK_POLYGON_PATH,
  RISK_COLORS,
} from '../data/cofrePeroteGeo';
import type {
  FilterState,
  LayerVisibility,
  MapBaseType,
  RiskHexCell,
  WildfireRecord,
} from '../types/wildfire';

interface MapTargetCamera {
  lat: number;
  lng: number;
  zoom: number;
  token: number;
}

interface WildfireMapViewProps {
  incidents: WildfireRecord[];
  riskCells: RiskHexCell[];
  layers: LayerVisibility;
  activeZone: FilterState['zone'];
  mapBaseType: MapBaseType;
  selectedIncident: WildfireRecord | null;
  onSelectIncident: (incident: WildfireRecord | null) => void;
  targetCamera: MapTargetCamera | null;
  yearBounds: [number, number];
  selectedYear: number | null;
  onSelectYear: (year: number | null) => void;
  onExportMapPng: () => void;
  onExportStatsPdf: () => void;
  isExportingPng: boolean;
  isExportingPdf: boolean;
}

function getMarkerAppearance(record: WildfireRecord, isSelected: boolean) {
  let color = '#D97706';
  let radius = 4.5;
  if (record.hectareasTotal >= 100) {
    color = '#991B1B';
    radius = 9;
  } else if (record.hectareasTotal >= 40) {
    color = '#DC2626';
    radius = 7.5;
  } else if (record.hectareasTotal >= 15) {
    color = '#EA580C';
    radius = 6;
  } else {
    color = '#D97706';
    radius = 4.5;
  }

  if (isSelected) {
    radius += 2.5;
  }
  return { color, radius };
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function toLatLngTuple(pt: { lat: number; lng: number }): [number, number] {
  return [pt.lat, pt.lng];
}

export const WildfireMapView: React.FC<WildfireMapViewProps> = ({
  incidents,
  riskCells,
  layers,
  activeZone,
  mapBaseType,
  selectedIncident,
  onSelectIncident,
  targetCamera,
  yearBounds,
  selectedYear,
  onSelectYear,
  onExportMapPng,
  onExportStatsPdf,
  isExportingPng,
  isExportingPdf,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseLayerGroupRef = useRef<L.LayerGroup | null>(null);
  const boundaryGroupRef = useRef<L.LayerGroup | null>(null);
  const hexGroupRef = useRef<L.LayerGroup | null>(null);
  const landmarksGroupRef = useRef<L.LayerGroup | null>(null);
  const firesGroupRef = useRef<L.LayerGroup | null>(null);

  const [selectedHex, setSelectedHex] = useState<RiskHexCell | null>(null);
  const [fitToken, setFitToken] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeBaseId, setActiveBaseId] = useState<MapBaseType>(mapBaseType);
  const [useOsmMirror, setUseOsmMirror] = useState(false);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);

  // Reset active basemap & clear fallback state whenever the user chooses a new basemap
  useEffect(() => {
    setActiveBaseId(mapBaseType);
    setUseOsmMirror(false);
    setFallbackNotice(null);
  }, [mapBaseType]);

  const onSelectIncidentRef = useRef(onSelectIncident);
  useEffect(() => {
    onSelectIncidentRef.current = onSelectIncident;
  }, [onSelectIncident]);

  // Clear selected hex if it's no longer in the filtered grid
  useEffect(() => {
    if (selectedHex && !riskCells.some((c) => c.id === selectedHex.id)) {
      setSelectedHex(null);
    }
  }, [riskCells, selectedHex]);

  // Playback timer for annual animation (2010 → 2025)
  useEffect(() => {
    if (!isPlaying) return;
    const interval = window.setInterval(() => {
      onSelectYear(
        selectedYear === null || selectedYear >= yearBounds[1]
          ? yearBounds[0]
          : selectedYear + 1
      );
    }, 1150);
    return () => window.clearInterval(interval);
  }, [isPlaying, selectedYear, yearBounds, onSelectYear]);

  // Initialize Leaflet Map instance once
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapRef.current) return;

    const map = L.map(container, {
      center: [PARK_CENTER.lat, PARK_CENTER.lng],
      zoom: 11.5,
      minZoom: 9,
      maxZoom: 18,
      zoomSnap: 0.25,
      zoomDelta: 0.5,
      zoomControl: false,
      attributionControl: false,
      preferCanvas: false,
    });

    // Dedicated cartographic panes for deterministic layer stacking
    const bufferPane = map.createPane('bufferPane');
    bufferPane.style.zIndex = '410';
    bufferPane.style.pointerEvents = 'none';

    const kdePane = map.createPane('kdePane');
    kdePane.style.zIndex = '420';

    const parkPane = map.createPane('parkPane');
    parkPane.style.zIndex = '430';
    parkPane.style.pointerEvents = 'none';

    const landmarksPane = map.createPane('landmarksPane');
    landmarksPane.style.zIndex = '440';
    landmarksPane.style.pointerEvents = 'none';

    const firePointsPane = map.createPane('firePointsPane');
    firePointsPane.style.zIndex = '450';

    // Native Zoom Control (Top-Left) & Open Attribution Control (Bottom-Right)
    L.control.zoom({ position: 'topleft' }).addTo(map);
    L.control
      .attribution({
        position: 'bottomright',
        prefix:
          '<a href="https://leafletjs.com" target="_blank" rel="noopener noreferrer">Leaflet</a>',
      })
      .addTo(map);

    baseLayerGroupRef.current = L.layerGroup().addTo(map);
    boundaryGroupRef.current = L.layerGroup().addTo(map);
    hexGroupRef.current = L.layerGroup().addTo(map);
    landmarksGroupRef.current = L.layerGroup().addTo(map);
    firesGroupRef.current = L.layerGroup().addTo(map);

    map.on('click', () => {
      setSelectedHex(null);
      onSelectIncidentRef.current(null);
    });

    // Initial crisp fit around PNCP + 3 km buffer
    map.fitBounds(
      [
        [BUFFER_BOUNDS.south, BUFFER_BOUNDS.west],
        [BUFFER_BOUNDS.north, BUFFER_BOUNDS.east],
      ],
      {
        paddingTopLeft: [44, 48],
        paddingBottomRight: [44, 92],
        animate: false,
      }
    );

    mapRef.current = map;

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      baseLayerGroupRef.current = null;
      boundaryGroupRef.current = null;
      hexGroupRef.current = null;
      landmarksGroupRef.current = null;
      firesGroupRef.current = null;
    };
  }, []);

  // Sync open-source basemap tile layers, pure white 'none' mode, and automatic failover on tile errors
  useEffect(() => {
    const baseGroup = baseLayerGroupRef.current;
    const container = mapContainerRef.current;
    if (!baseGroup) return;

    baseGroup.clearLayers();
    const spec = OPEN_BASEMAPS[activeBaseId] ?? OPEN_BASEMAPS.terrain;

    if (container) {
      container.style.backgroundColor = spec.isBlankWhite
        ? '#FFFFFF'
        : spec.isDark
          ? '#0F172A'
          : '#EEF2F0';
    }

    if (spec.layers.length === 0) {
      return;
    }

    const effectiveLayers =
      activeBaseId === 'roadmap' && useOsmMirror ? [OSM_LIVE_MIRROR_LAYER] : spec.layers;
    const attributionText =
      activeBaseId === 'roadmap' && useOsmMirror
        ? '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors · Estilo HOT (OSM France)'
        : spec.attributionHtml;

    let cancelled = false;
    let errorCount = 0;
    let loadCount = 0;
    let failoverTriggered = false;

    const triggerAutomaticFailover = () => {
      if (cancelled || failoverTriggered) return;
      failoverTriggered = true;

      if (activeBaseId === 'roadmap' && !useOsmMirror) {
        setUseOsmMirror(true);
        setFallbackNotice(
          'OpenStreetMap Standard no respondió; se activó automáticamente el espejo abierto OSM France (HOT).'
        );
        return;
      }

      const nextId = spec.fallbackId;
      if (nextId && nextId !== activeBaseId) {
        const nextSpec = OPEN_BASEMAPS[nextId];
        setUseOsmMirror(false);
        setActiveBaseId(nextId);
        setFallbackNotice(
          `El proveedor «${spec.label}» no respondió; se activó automáticamente el respaldo «${nextSpec.label}».`
        );
      } else {
        setActiveBaseId('none');
        setFallbackNotice(
          'Los servidores de teselas externos no respondieron; se activó el modo «Sin mapa base» para continuar sin interrupciones.'
        );
      }
    };

    effectiveLayers.forEach((layerSpec, idx) => {
      const tileLayer = L.tileLayer(layerSpec.url, {
        subdomains: layerSpec.subdomains ?? 'abc',
        maxZoom: layerSpec.maxZoom,
        maxNativeZoom: layerSpec.maxNativeZoom,
        opacity: layerSpec.opacity ?? 1,
        crossOrigin: true,
        attribution: idx === 0 ? attributionText : '',
      });

      if (idx === 0) {
        tileLayer.on('tileload', () => {
          loadCount += 1;
        });
        tileLayer.on('tileerror', () => {
          errorCount += 1;
          if (errorCount >= 4 && loadCount === 0) {
            triggerAutomaticFailover();
          } else if (errorCount >= 8 && errorCount > loadCount * 2) {
            triggerAutomaticFailover();
          }
        });
      }

      tileLayer.addTo(baseGroup);
    });

    return () => {
      cancelled = true;
    };
  }, [activeBaseId, useOsmMirror]);

  // Fit bounds when user clicks "Encuadrar 3 km"
  useEffect(() => {
    const map = mapRef.current;
    if (!map || fitToken === 0) return;
    map.fitBounds(
      [
        [BUFFER_BOUNDS.south, BUFFER_BOUNDS.west],
        [BUFFER_BOUNDS.north, BUFFER_BOUNDS.east],
      ],
      {
        paddingTopLeft: [44, 48],
        paddingBottomRight: [44, 92],
        animate: true,
        duration: 0.45,
      }
    );
  }, [fitToken]);

  // Fly to requested target location (e.g. from Critical Zones or Table view)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !targetCamera) return;
    map.flyTo([targetCamera.lat, targetCamera.lng], targetCamera.zoom, {
      duration: 0.55,
    });
  }, [targetCamera?.token]);

  // Park Polygon & 3 km Geodesic Buffer Ring
  useEffect(() => {
    const boundaryGroup = boundaryGroupRef.current;
    if (!boundaryGroup) return;

    boundaryGroup.clearLayers();

    const baseSpec = OPEN_BASEMAPS[activeBaseId] ?? OPEN_BASEMAPS.terrain;
    const isDarkBase = baseSpec.isDark;
    const isParkMuted = activeZone === 'buffer_3km';
    const isBufferMuted = activeZone === 'parque';

    if (layers.buffer3km) {
      // Annular 3 km ring around the Park polygon (outer ring + park hole)
      const ringLatLngs = BUFFER_3KM_RING_PATHS.map((ring) => ring.map(toLatLngTuple));
      L.polygon(ringLatLngs, {
        pane: 'bufferPane',
        stroke: false,
        fillColor: '#D97706',
        fillOpacity: isBufferMuted ? 0 : isDarkBase ? 0.17 : 0.11,
        interactive: false,
      }).addTo(boundaryGroup);

      // Dashed cartographic outer 3 km perimeter
      L.polyline(BUFFER_3KM_OUTER_PATH.map(toLatLngTuple), {
        pane: 'bufferPane',
        color: isDarkBase ? '#FBBF24' : '#B45309',
        weight: isBufferMuted ? 1.8 : 2.5,
        opacity: isBufferMuted ? 0.35 : 0.92,
        dashArray: '8 6',
        interactive: false,
      }).addTo(boundaryGroup);
    }

    if (layers.parkPolygon) {
      L.polygon(PARK_POLYGON_PATH.map(toLatLngTuple), {
        pane: 'parkPane',
        color: isDarkBase ? '#2DD4BF' : '#0F766E',
        weight: isParkMuted ? 2.0 : 2.8,
        opacity: isParkMuted ? 0.5 : 0.96,
        fillColor: '#0F766E',
        fillOpacity: isParkMuted ? 0 : isDarkBase ? 0.16 : 0.11,
        interactive: false,
      }).addTo(boundaryGroup);
    }
  }, [layers.parkPolygon, layers.buffer3km, activeBaseId, activeZone]);

  // Hexagonal KDE Risk Density Layer
  useEffect(() => {
    const hexGroup = hexGroupRef.current;
    if (!hexGroup) return;

    hexGroup.clearLayers();

    if (!layers.riskHeatmap || riskCells.length === 0) return;

    riskCells.forEach((cell) => {
      const palette = RISK_COLORS[cell.riskLevel];
      const isSelected = cell.id === selectedHex?.id;
      const baseOpacity =
        cell.riskLevel === 'Muy Alto'
          ? 0.56
          : cell.riskLevel === 'Alto'
            ? 0.46
            : cell.riskLevel === 'Medio'
              ? 0.36
              : cell.riskLevel === 'Moderado'
                ? 0.25
                : 0.16;

      const poly = L.polygon(cell.path.map(toLatLngTuple), {
        pane: 'kdePane',
        color: isSelected ? '#0F172A' : palette.stroke,
        opacity: isSelected ? 0.95 : 0.35,
        weight: isSelected ? 2.2 : 0.85,
        fillColor: palette.fill,
        fillOpacity: isSelected ? Math.min(0.75, baseOpacity + 0.16) : baseOpacity,
        interactive: true,
      });

      poly.on('click', (evt) => {
        L.DomEvent.stopPropagation(evt);
        setSelectedHex(cell);
        onSelectIncidentRef.current(null);
      });

      poly.addTo(hexGroup);
    });
  }, [layers.riskHeatmap, riskCells, selectedHex?.id]);

  // Reference Landmarks (Summit & Key Parajes)
  useEffect(() => {
    const lmGroup = landmarksGroupRef.current;
    if (!lmGroup) return;

    lmGroup.clearLayers();
    if (!layers.landmarks) return;

    COFRE_LANDMARKS.forEach((lm) => {
      const iconDotColor = lm.category === 'cumbre' ? '#5EEAD4' : '#FCD34D';
      const safeName = escapeHtml(lm.name);
      const safeElev = `${lm.elevationMsnm} m`;

      const html = `<div style="display:inline-flex;align-items:center;gap:5px;background:rgba(15,23,42,0.84);color:#FFFFFF;padding:2px 7px;border-radius:4px;font-size:11px;font-weight:500;white-space:nowrap;border:1px solid rgba(255,255,255,0.16);box-shadow:0 1px 3px rgba(15,23,42,0.28);transform:translate(-50%,-50%);pointer-events:none;">
        <span style="width:6px;height:6px;border-radius:9999px;background:${iconDotColor};flex-shrink:0;"></span>
        <span>${safeName}</span>
        <span style="font-family:var(--font-mono);font-size:10px;color:#CBD5E1;font-variant-numeric:tabular-nums;">${safeElev}</span>
      </div>`;

      const icon = L.divIcon({
        html,
        className: 'pncp-landmark-divicon',
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      L.marker([lm.lat, lm.lng], {
        pane: 'landmarksPane',
        icon,
        interactive: false,
      }).addTo(lmGroup);
    });
  }, [layers.landmarks]);

  // Wildfire Incidence Circle Markers
  useEffect(() => {
    const firesGroup = firesGroupRef.current;
    if (!firesGroup) return;

    firesGroup.clearLayers();
    if (!layers.firePoints || incidents.length === 0) return;

    // Draw smaller fires first and larger/selected fires on top for optimal readability
    const sorted = [...incidents].sort((a, b) => {
      const aSel = selectedIncident?.id === a.id ? 1 : 0;
      const bSel = selectedIncident?.id === b.id ? 1 : 0;
      if (aSel !== bSel) return aSel - bSel;
      return a.hectareasTotal - b.hectareasTotal;
    });

    sorted.forEach((inc) => {
      const isSelected = selectedIncident?.id === inc.id;
      const { color, radius } = getMarkerAppearance(inc, isSelected);

      if (isSelected) {
        // Outer dark selection halo around active fire
        L.circleMarker([inc.lat, inc.lng], {
          pane: 'firePointsPane',
          radius: radius + 4.5,
          color: '#0F172A',
          weight: 2.5,
          opacity: 0.9,
          fillColor: '#0F172A',
          fillOpacity: 0.14,
          interactive: false,
        }).addTo(firesGroup);
      }

      const marker = L.circleMarker([inc.lat, inc.lng], {
        pane: 'firePointsPane',
        radius,
        color: '#FFFFFF',
        weight: isSelected ? 2.2 : inc.destacado ? 1.8 : 1.2,
        opacity: 0.96,
        fillColor: color,
        fillOpacity: isSelected ? 1 : 0.9,
        interactive: true,
      });

      const tooltipText = `${inc.paraje} (${inc.anio}) · ${inc.hectareasTotal.toLocaleString('es-MX')} ha`;
      marker.bindTooltip(escapeHtml(tooltipText), {
        direction: 'top',
        offset: [0, -radius - 2],
        className: 'pncp-fire-tooltip',
      });

      marker.on('click', (evt) => {
        L.DomEvent.stopPropagation(evt);
        setSelectedHex(null);
        onSelectIncidentRef.current(inc);
      });

      marker.addTo(firesGroup);
    });
  }, [layers.firePoints, incidents, selectedIncident?.id]);

  const handleTogglePlay = () => {
    if (isPlaying) {
      setIsPlaying(false);
    } else {
      if (selectedYear === null || selectedYear >= yearBounds[1]) {
        onSelectYear(yearBounds[0]);
      }
      setIsPlaying(true);
    }
  };

  return (
    <div className="relative isolate z-0 flex-1 h-full min-h-[480px] bg-slate-100 overflow-hidden">
      {/* Leaflet Interactive Map Canvas */}
      <div
        ref={mapContainerRef}
        className="w-full h-full"
        aria-label="Mapa interactivo de incidencia de incendios en el Parque Nacional Cofre de Perote y su buffer de 3 km"
      />

      {/* Non-blocking Automatic Basemap Failover Notice */}
      {fallbackNotice && (
        <div
          className="absolute top-14 left-1/2 -translate-x-1/2 z-[1000] max-w-md bg-amber-50/95 border border-amber-200 text-amber-950 rounded-lg shadow-sm px-3 py-2 text-xs flex items-center gap-2"
          role="status"
        >
          <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
          <span className="leading-snug">{fallbackNotice}</span>
          <button
            type="button"
            onClick={() => setFallbackNotice(null)}
            className="p-0.5 text-amber-700 hover:text-amber-950 rounded cursor-pointer shrink-0"
            aria-label="Ocultar aviso de mapa base"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Top-Right Compact Map Action Controls */}
      <div className="absolute top-3 right-3 flex flex-wrap items-center justify-end gap-2 z-[1000]">
        <button
          type="button"
          onClick={onExportMapPng}
          disabled={isExportingPng}
          className="flex items-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-medium rounded-lg shadow-sm transition-colors cursor-pointer whitespace-nowrap"
          title="Descargar mapa cartográfico de alta resolución (3508×2480 px · 300 DPI)"
        >
          {isExportingPng ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <ImageDown className="w-3.5 h-3.5" />
          )}
          <span>{isExportingPng ? 'Generando PNG...' : 'Mapa PNG 300 DPI'}</span>
        </button>

        <button
          type="button"
          onClick={onExportStatsPdf}
          disabled={isExportingPdf}
          className="flex items-center gap-1.5 px-3 py-2 bg-white/95 hover:bg-white disabled:opacity-60 text-slate-800 text-xs font-medium rounded-lg border border-slate-200 shadow-sm transition-colors cursor-pointer whitespace-nowrap"
          title="Descargar reporte en PDF con las estadísticas filtradas y el mapa"
        >
          {isExportingPdf ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-600" />
          ) : (
            <FileDown className="w-3.5 h-3.5 text-teal-700" />
          )}
          <span>{isExportingPdf ? 'Generando PDF...' : 'Estadísticas PDF'}</span>
        </button>

        <button
          type="button"
          onClick={() => setFitToken((t) => t + 1)}
          className="flex items-center gap-1.5 px-3 py-2 bg-white/95 hover:bg-white text-slate-800 text-xs font-medium rounded-lg border border-slate-200 shadow-sm transition-colors cursor-pointer whitespace-nowrap"
          title="Encuadrar poligonal y buffer de 3 km"
        >
          <Maximize2 className="w-3.5 h-3.5 text-slate-600" />
          <span>Encuadrar 3 km</span>
        </button>
      </div>

      {/* Selected Wildfire Detail Card (Floating beside Zoom Controls) */}
      {selectedIncident && (
        <div className="absolute top-3 left-14 w-80 max-w-[calc(100vw-4.5rem)] bg-white/96 backdrop-blur-xs border border-slate-200 rounded-lg shadow-md p-4 z-[1000]">
          <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-200">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] font-semibold text-slate-600 tabular-nums">
                  {selectedIncident.clave}
                </span>
                <span className="text-[11px] font-medium text-slate-500 font-mono tabular-nums">
                  {selectedIncident.fechaInicio}
                </span>
              </div>
              <h4 className="mt-1 text-sm font-bold text-slate-950 leading-snug">
                {selectedIncident.paraje}
              </h4>
              <p className="text-xs text-slate-600 mt-0.5">
                {selectedIncident.municipio} ·{' '}
                {selectedIncident.zona === 'parque'
                  ? 'Interior Parque Nacional'
                  : `Buffer 3 km (+${selectedIncident.distanciaPoligonalKm} km)`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectIncident(null)}
              className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer shrink-0"
              aria-label="Cerrar ficha de incendio"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-x-4 gap-y-2 mt-3 text-xs">
            <div>
              <span className="text-slate-500 block text-[11px]">Superficie afectada</span>
              <span className="font-mono font-semibold text-red-700 tabular-nums">
                {selectedIncident.hectareasTotal.toLocaleString('es-MX')} ha
              </span>
            </div>
            <div>
              <span className="text-slate-500 block text-[11px]">Tipo / Duración</span>
              <span className="font-medium text-slate-800">
                {selectedIncident.tipoIncendio} · {selectedIncident.duracionHoras} h
              </span>
            </div>
            <div>
              <span className="text-slate-500 block text-[11px]">Causa probable</span>
              <span className="font-medium text-slate-800">{selectedIncident.causa}</span>
            </div>
            <div>
              <span className="text-slate-500 block text-[11px]">Elevación / Personal</span>
              <span className="font-mono text-slate-800 tabular-nums">
                {selectedIncident.elevacionMsnm} m · {selectedIncident.brigadistas} brig.
              </span>
            </div>
          </div>

          <div className="mt-2.5 pt-2 border-t border-slate-100 text-[11px] text-slate-600 grid grid-cols-2 gap-x-3 gap-y-0.5 font-mono tabular-nums">
            <span>Herbáceo: {selectedIncident.hectareasHerbaceo} ha</span>
            <span>Arbustivo: {selectedIncident.hectareasArbustivo} ha</span>
            <span>Renuevo: {selectedIncident.hectareasRenuevo} ha</span>
            <span>Arbolado: {selectedIncident.hectareasArboladoAdulto} ha</span>
          </div>

          {selectedIncident.notas && (
            <p className="mt-2 pt-2 border-t border-slate-100 text-[11px] text-slate-600 leading-relaxed">
              {selectedIncident.notas}
            </p>
          )}
        </div>
      )}

      {/* Selected Risk Hex Cell Inspector Panel (Floating beside Zoom Controls) */}
      {selectedHex && !selectedIncident && (
        <div className="absolute top-3 left-14 w-72 max-w-[calc(100vw-4.5rem)] bg-white/96 backdrop-blur-xs border border-slate-200 rounded-lg shadow-md p-4 z-[1000]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-medium text-slate-500">
                Celda de densidad KDE ·{' '}
                {selectedHex.zone === 'parque' ? 'Parque Nacional' : 'Buffer 3 km'}
              </p>
              <h4 className="text-sm font-bold text-slate-900 mt-0.5">
                Riesgo {selectedHex.riskLevel} ({selectedHex.riskScore}/100)
              </h4>
            </div>
            <button
              type="button"
              onClick={() => setSelectedHex(null)}
              className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
              aria-label="Cerrar inspector de celda"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-xs text-slate-600 mt-1.5">
            Referencia cercana:{' '}
            <span className="font-medium text-slate-800">{selectedHex.nearestParaje}</span>
          </p>

          <div className="grid grid-cols-2 gap-3 mt-3 pt-3 border-t border-slate-100">
            <div>
              <span className="text-[11px] text-slate-500 block">Incendios en celda</span>
              <span className="font-mono text-base font-semibold text-slate-900 tabular-nums">
                {selectedHex.fireCount}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">Superficie acumulada</span>
              <span className="font-mono text-base font-semibold text-red-700 tabular-nums">
                {selectedHex.totalHectares.toLocaleString('es-MX')} ha
              </span>
            </div>
          </div>

          <div className="mt-2.5 pt-2.5 border-t border-slate-100 text-xs">
            <span className="text-slate-500">Causa predominante: </span>
            <span className="font-medium text-slate-800">{selectedHex.dominantCause}</span>
          </div>
          <div className="mt-1 font-mono text-[11px] text-slate-500 tabular-nums">
            {selectedHex.center.lat.toFixed(4)}° N, {Math.abs(selectedHex.center.lng).toFixed(4)}° O
          </div>
        </div>
      )}

      {/* Cartographic Legend (Bottom-Left) */}
      <div className="absolute bottom-4 left-3 bg-white/95 backdrop-blur-xs border border-slate-200 rounded-lg shadow-sm p-3 z-[1000] max-w-[235px]">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 mb-2">
          <Layers className="w-3.5 h-3.5 text-slate-500" />
          <span>Simbología Cartográfica</span>
        </div>

        <div className="space-y-1.5 text-[11px] text-slate-700">
          <div className="flex items-center gap-2">
            <span className="w-4 h-2.5 rounded-xs border-2 border-teal-700 bg-teal-700/15 shrink-0" />
            <span>Poligonal PN Cofre de Perote</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-4 h-2.5 rounded-xs border border-dashed border-amber-700 bg-amber-600/15 shrink-0" />
            <span>Buffer de amortiguamiento (3 km)</span>
          </div>
        </div>

        {layers.riskHeatmap && (
          <div className="mt-2.5 pt-2 border-t border-slate-100">
            <p className="text-[11px] font-medium text-slate-600 mb-1.5">
              Índice de riesgo (KDE CONAFOR)
            </p>
            <div className="grid grid-cols-5 gap-1">
              {(['Bajo', 'Moderado', 'Medio', 'Alto', 'Muy Alto'] as const).map((tier) => (
                <div key={tier} className="flex flex-col items-center">
                  <span
                    className="w-full h-2 rounded-xs"
                    style={{ backgroundColor: RISK_COLORS[tier].fill }}
                  />
                  <span className="text-[9px] text-slate-600 mt-0.5 leading-tight text-center">
                    {tier === 'Muy Alto' ? 'Crítico' : tier === 'Moderado' ? 'Mod.' : tier}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {layers.firePoints && (
          <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-600">
            <span className="flex items-center gap-1">
              <Flame className="w-3 h-3 text-red-600" />
              Incendio (ha)
            </span>
            <div className="flex items-center gap-1.5 font-mono tabular-nums">
              <span className="inline-block w-2 h-2 rounded-full bg-amber-600" />
              <span>&lt;15</span>
              <span className="inline-block w-3 h-3 rounded-full bg-red-600" />
              <span>40+</span>
              <span className="inline-block w-3.5 h-3.5 rounded-full bg-red-900" />
              <span>100+</span>
            </div>
          </div>
        )}
      </div>

      {/* Annual Playback Scrubber Bar (Bottom-Right above Attribution) */}
      <div className="absolute bottom-7 right-3 left-[256px] hidden sm:flex items-center justify-end pointer-events-none z-[1000]">
        <div className="pointer-events-auto flex items-center gap-2.5 bg-white/95 backdrop-blur-xs border border-slate-200 rounded-lg shadow-sm px-3 py-2 max-w-full">
          <button
            type="button"
            onClick={handleTogglePlay}
            className="flex items-center justify-center w-7 h-7 rounded-md bg-slate-900 hover:bg-slate-800 text-white transition-colors shrink-0 cursor-pointer"
            title={isPlaying ? 'Pausar serie anual' : 'Reproducir evolución anual'}
            aria-label={isPlaying ? 'Pausar serie anual' : 'Reproducir evolución anual'}
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[11px] font-medium text-slate-600 whitespace-nowrap">
              {selectedYear !== null ? `Año ${selectedYear}` : `Serie ${yearBounds[0]}–${yearBounds[1]}`}
            </span>
            <input
              type="range"
              min={yearBounds[0]}
              max={yearBounds[1]}
              value={selectedYear ?? yearBounds[1]}
              onChange={(e) => {
                setIsPlaying(false);
                onSelectYear(Number(e.target.value));
              }}
              aria-label="Seleccionar año específico"
              className="w-28 md:w-36 accent-teal-700 cursor-pointer"
            />
          </div>

          {selectedYear !== null && (
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                onSelectYear(null);
              }}
              className="flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 hover:text-slate-950 bg-slate-100 hover:bg-slate-200 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Todos</span>
            </button>
          )}

          <span className="hidden xl:inline text-[11px] text-slate-500 border-l border-slate-200 pl-2.5 font-mono tabular-nums whitespace-nowrap">
            {incidents.length} incendios visibles
          </span>
        </div>
      </div>

      {/* Discreet Map Author Credit */}
      <div className="pointer-events-none select-none absolute bottom-0.5 left-1/2 -translate-x-1/2 z-[1000] px-2 py-0.5 rounded bg-white/80 backdrop-blur-[2px] text-[10px] leading-tight text-slate-500 tracking-tight whitespace-nowrap">
        R Gamez-Pastrana · Universidad Veracruzana
      </div>
    </div>
  );
};
