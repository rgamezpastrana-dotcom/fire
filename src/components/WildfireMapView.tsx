import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  useMap,
} from '@vis.gl/react-google-maps';
import {
  Compass,
  FileDown,
  Flame,
  ImageDown,
  Layers,
  Loader2,
  Maximize2,
  Mountain,
  Pause,
  Play,
  RotateCcw,
  X,
} from 'lucide-react';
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

interface VectorOverlaysProps {
  layers: LayerVisibility;
  activeZone: FilterState['zone'];
  riskCells: RiskHexCell[];
  selectedHexId: string | null;
  onSelectHex: (cell: RiskHexCell | null) => void;
  mapBaseType: MapBaseType;
  targetCamera: MapTargetCamera | null;
  fitToken: number;
}

/**
 * Renders imperative Google Maps vector overlays (Park polygon, 3 km geodesic buffer ring,
 * dashed buffer boundary, and KDE hexagonal risk choropleth) using refs for clean lifecycle management.
 */
function GeospatialVectorOverlays({
  layers,
  activeZone,
  riskCells,
  selectedHexId,
  onSelectHex,
  mapBaseType,
  targetCamera,
  fitToken,
}: VectorOverlaysProps) {
  const map = useMap();
  const parkPolyRef = useRef<google.maps.Polygon | null>(null);
  const bufferRingPolyRef = useRef<google.maps.Polygon | null>(null);
  const bufferOutlineRef = useRef<google.maps.Polyline | null>(null);
  const hexPolysRef = useRef<google.maps.Polygon[]>([]);
  const onSelectHexRef = useRef(onSelectHex);

  useEffect(() => {
    onSelectHexRef.current = onSelectHex;
  }, [onSelectHex]);

  // Sync base map type
  useEffect(() => {
    if (!map) return;
    map.setMapTypeId(mapBaseType);
  }, [map, mapBaseType]);

  // Fit bounds when user clicks "Encuadrar área de estudio"
  useEffect(() => {
    if (!map || fitToken === 0) return;
    map.fitBounds(BUFFER_BOUNDS, { top: 44, bottom: 84, left: 44, right: 44 });
  }, [map, fitToken]);

  // Fly to requested target location (e.g. from Critical Zones or Table view)
  useEffect(() => {
    if (!map || !targetCamera) return;
    map.panTo({ lat: targetCamera.lat, lng: targetCamera.lng });
    map.setZoom(targetCamera.zoom);
  }, [map, targetCamera?.token]);

  // Park Polygon & 3 km Geodesic Buffer Ring
  useEffect(() => {
    if (!map || typeof google === 'undefined' || !google.maps) return;

    if (parkPolyRef.current) {
      parkPolyRef.current.setMap(null);
      parkPolyRef.current = null;
    }
    if (bufferRingPolyRef.current) {
      bufferRingPolyRef.current.setMap(null);
      bufferRingPolyRef.current = null;
    }
    if (bufferOutlineRef.current) {
      bufferOutlineRef.current.setMap(null);
      bufferOutlineRef.current = null;
    }

    const isDarkBase = mapBaseType === 'satellite' || mapBaseType === 'hybrid';
    const isParkMuted = activeZone === 'buffer_3km';
    const isBufferMuted = activeZone === 'parque';

    if (layers.buffer3km) {
      // Shaded annular 3 km ring around the Park polygon (muted when filtering strictly to Park)
      bufferRingPolyRef.current = new google.maps.Polygon({
        paths: BUFFER_3KM_RING_PATHS,
        strokeOpacity: 0,
        fillColor: '#D97706',
        fillOpacity: isBufferMuted ? 0 : isDarkBase ? 0.16 : 0.1,
        clickable: false,
        zIndex: 10,
        map,
      });

      // Dashed cartographic outer 3 km perimeter
      bufferOutlineRef.current = new google.maps.Polyline({
        path: BUFFER_3KM_OUTER_PATH,
        strokeOpacity: 0,
        clickable: false,
        zIndex: 16,
        icons: [
          {
            icon: {
              path: 'M 0,-1 0,1',
              strokeOpacity: isBufferMuted ? 0.35 : 0.92,
              strokeColor: isDarkBase ? '#FBBF24' : '#B45309',
              strokeWeight: isBufferMuted ? 1.8 : 2.5,
              scale: 3.2,
            },
            offset: '0',
            repeat: '14px',
          },
        ],
        map,
      });
    }

    if (layers.parkPolygon) {
      parkPolyRef.current = new google.maps.Polygon({
        paths: PARK_POLYGON_PATH,
        strokeColor: isDarkBase ? '#2DD4BF' : '#0F766E',
        strokeOpacity: isParkMuted ? 0.5 : 0.95,
        strokeWeight: isParkMuted ? 2.0 : 2.8,
        fillColor: '#0F766E',
        fillOpacity: isParkMuted ? 0 : isDarkBase ? 0.15 : 0.11,
        clickable: false,
        zIndex: 20,
        map,
      });
    }

    return () => {
      if (parkPolyRef.current) {
        parkPolyRef.current.setMap(null);
        parkPolyRef.current = null;
      }
      if (bufferRingPolyRef.current) {
        bufferRingPolyRef.current.setMap(null);
        bufferRingPolyRef.current = null;
      }
      if (bufferOutlineRef.current) {
        bufferOutlineRef.current.setMap(null);
        bufferOutlineRef.current = null;
      }
    };
  }, [map, layers.parkPolygon, layers.buffer3km, mapBaseType, activeZone]);

  // Hexagonal KDE Risk Density Layer
  useEffect(() => {
    if (!map || typeof google === 'undefined' || !google.maps) return;

    hexPolysRef.current.forEach((p) => p.setMap(null));
    hexPolysRef.current = [];

    if (!layers.riskHeatmap || riskCells.length === 0) return;

    const created: google.maps.Polygon[] = riskCells.map((cell) => {
      const palette = RISK_COLORS[cell.riskLevel];
      const isSelected = cell.id === selectedHexId;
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

      const poly = new google.maps.Polygon({
        paths: cell.path,
        strokeColor: isSelected ? '#0F172A' : palette.stroke,
        strokeOpacity: isSelected ? 0.95 : 0.32,
        strokeWeight: isSelected ? 2.2 : 0.8,
        fillColor: palette.fill,
        fillOpacity: isSelected ? Math.min(0.75, baseOpacity + 0.16) : baseOpacity,
        clickable: true,
        zIndex: isSelected ? 28 : 14,
        map,
      });

      poly.addListener('click', () => {
        onSelectHexRef.current(cell);
      });

      return poly;
    });

    hexPolysRef.current = created;

    return () => {
      hexPolysRef.current.forEach((p) => p.setMap(null));
      hexPolysRef.current = [];
    };
  }, [map, layers.riskHeatmap, riskCells, selectedHexId]);

  return null;
}

function getMarkerAppearance(record: WildfireRecord, isSelected: boolean) {
  let color = '#D97706';
  let size = 10;
  if (record.hectareasTotal >= 100) {
    color = '#991B1B';
    size = 18;
  } else if (record.hectareasTotal >= 40) {
    color = '#DC2626';
    size = 15;
  } else if (record.hectareasTotal >= 15) {
    color = '#EA580C';
    size = 12;
  } else {
    color = '#D97706';
    size = 9;
  }

  if (isSelected) {
    size += 5;
  }
  return { color, size };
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
  const [selectedHex, setSelectedHex] = useState<RiskHexCell | null>(null);
  const [fitToken, setFitToken] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  const yearsList = useMemo(() => {
    const arr: number[] = [];
    for (let y = yearBounds[0]; y <= yearBounds[1]; y++) arr.push(y);
    return arr;
  }, [yearBounds]);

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

  const handleSelectHex = (cell: RiskHexCell | null) => {
    setSelectedHex(cell);
    if (cell) onSelectIncident(null);
  };

  const handleSelectIncident = (inc: WildfireRecord | null) => {
    onSelectIncident(inc);
    if (inc) setSelectedHex(null);
  };

  return (
    <div className="relative flex-1 h-full min-h-[480px] bg-slate-100 overflow-hidden">
      <GoogleMap
        defaultCenter={PARK_CENTER}
        defaultZoom={11.6}
        mapId="DEMO_MAP_ID"
        mapTypeId={mapBaseType}
        gestureHandling="greedy"
        streetViewControl={false}
        mapTypeControl={false}
        fullscreenControl={false}
        zoomControl={true}
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        className="w-full h-full"
        onClick={() => {
          setSelectedHex(null);
          onSelectIncident(null);
        }}
      >
        <GeospatialVectorOverlays
          layers={layers}
          activeZone={activeZone}
          riskCells={riskCells}
          selectedHexId={selectedHex?.id ?? null}
          onSelectHex={handleSelectHex}
          mapBaseType={mapBaseType}
          targetCamera={targetCamera}
          fitToken={fitToken}
        />

        {/* Reference Landmarks (Summit & Key Parajes) */}
        {layers.landmarks &&
          COFRE_LANDMARKS.map((lm) => (
            <AdvancedMarker
              key={lm.id}
              position={{ lat: lm.lat, lng: lm.lng }}
              zIndex={35}
            >
              <div className="pointer-events-none flex items-center gap-1.5 bg-slate-900/85 text-white px-2 py-0.5 rounded text-[11px] font-medium shadow-sm whitespace-nowrap backdrop-blur-xs border border-white/15">
                {lm.category === 'cumbre' ? (
                  <Mountain className="w-3 h-3 text-teal-300 shrink-0" />
                ) : (
                  <Compass className="w-2.5 h-2.5 text-amber-300 shrink-0" />
                )}
                <span>{lm.name}</span>
                <span className="font-mono text-[10px] text-slate-300 tabular-nums">
                  {lm.elevationMsnm} m
                </span>
              </div>
            </AdvancedMarker>
          ))}

        {/* Wildfire Incidence Advanced Markers */}
        {layers.firePoints &&
          incidents.map((inc) => {
            const isSelected = selectedIncident?.id === inc.id;
            const { color, size } = getMarkerAppearance(inc, isSelected);
            return (
              <AdvancedMarker
                key={inc.id}
                position={{ lat: inc.lat, lng: inc.lng }}
                zIndex={isSelected ? 60 : inc.destacado ? 45 : 30}
                onClick={() => {
                  handleSelectIncident(inc);
                }}
              >
                <div
                  title={`${inc.paraje} (${inc.anio}) · ${inc.hectareasTotal} ha`}
                  style={{
                    width: `${size}px`,
                    height: `${size}px`,
                    backgroundColor: color,
                  }}
                  className={`rounded-full cursor-pointer transition-transform duration-150 hover:scale-125 ${
                    isSelected
                      ? 'ring-3 ring-slate-900 border-2 border-white shadow-lg scale-110'
                      : inc.destacado
                        ? 'border-2 border-white shadow-md'
                        : 'border border-white/90 shadow-xs opacity-90'
                  }`}
                />
              </AdvancedMarker>
            );
          })}

        {/* Selected Wildfire InfoWindow */}
        {selectedIncident && (
          <InfoWindow
            position={{ lat: selectedIncident.lat, lng: selectedIncident.lng }}
            onCloseClick={() => onSelectIncident(null)}
            maxWidth={320}
          >
            <div className="p-1 text-slate-900 font-sans min-w-[240px]">
              <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-200">
                <span className="font-mono text-[11px] font-semibold text-slate-600 tabular-nums">
                  {selectedIncident.clave}
                </span>
                <span className="text-[11px] font-medium text-slate-500">
                  {selectedIncident.fechaInicio}
                </span>
              </div>
              <h4 className="mt-2 text-sm font-bold text-slate-950 leading-snug">
                {selectedIncident.paraje}
              </h4>
              <p className="text-xs text-slate-600 mt-0.5">
                {selectedIncident.municipio} ·{' '}
                {selectedIncident.zona === 'parque'
                  ? 'Interior Parque Nacional'
                  : `Buffer 3 km (+${selectedIncident.distanciaPoligonalKm} km)`}
              </p>

              <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 mt-3 pt-2.5 border-t border-slate-100 text-xs">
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

              <div className="mt-2.5 pt-2 border-t border-slate-100 text-[11px] text-slate-600 grid grid-cols-2 gap-x-3 gap-y-0.5 tabular-nums">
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
          </InfoWindow>
        )}
      </GoogleMap>

      {/* Top-Right Compact Map Action Controls */}
      <div className="absolute top-3 right-3 flex flex-wrap items-center justify-end gap-2 z-20">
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

      {/* Selected Risk Hex Cell Inspector Panel (Top-Left floating when user clicks a KDE hexagon) */}
      {selectedHex && (
        <div className="absolute top-3 left-3 w-72 bg-white/96 backdrop-blur-xs border border-slate-200 rounded-lg shadow-md p-4 z-20">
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
            Referencia cercana: <span className="font-medium text-slate-800">{selectedHex.nearestParaje}</span>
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
      <div className="absolute bottom-4 left-3 bg-white/95 backdrop-blur-xs border border-slate-200 rounded-lg shadow-sm p-3 z-20 max-w-[235px]">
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

      {/* Annual Playback Scrubber Bar (Bottom-Right / Center) */}
      <div className="absolute bottom-4 right-3 left-[256px] hidden sm:flex items-center justify-end pointer-events-none z-20">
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
      <div className="pointer-events-none select-none absolute bottom-0.5 left-1/2 -translate-x-1/2 z-10 px-2 py-0.5 rounded bg-white/75 backdrop-blur-[2px] text-[10px] leading-tight text-slate-500 tracking-tight whitespace-nowrap">
        R Gamez-Pastrana · Universidad Veracruzana
      </div>
    </div>
  );
};
