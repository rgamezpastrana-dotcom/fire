import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Download,
  FileDown,
  Filter,
  ImageDown,
  Layers,
  Loader2,
  RotateCcw,
  X,
} from 'lucide-react';
import { computeRiskHexGrid } from '../data/cofrePeroteGeo';
import type {
  ExportBaseMapType,
  FilterState,
  LayerVisibility,
  MapBaseType,
  SeasonFilter,
  WildfireRecord,
} from '../types/wildfire';
import { computeKpis, filterWildfires } from '../utils/analytics';
import { EXPORT_BASEMAP_METADATA } from '../utils/exportMapPng';

export type ExportModalMode = 'png' | 'pdf';

export interface ExportConfirmParams {
  mode: ExportModalMode;
  filters: FilterState;
  layers: LayerVisibility;
  baseMapType: ExportBaseMapType;
  syncToWorkspace: boolean;
}

interface ExportConfigModalProps {
  mode: ExportModalMode | null;
  onClose: () => void;
  dataset: WildfireRecord[];
  currentFilters: FilterState;
  currentLayers: LayerVisibility;
  currentMapBaseType: MapBaseType;
  yearBounds: [number, number];
  availableMunicipalities: string[];
  availableCauses: string[];
  isExporting: boolean;
  onConfirmExport: (params: ExportConfirmParams) => Promise<void>;
}

const BASEMAP_ORDER: ExportBaseMapType[] = [
  'terrain',
  'satellite',
  'hybrid',
  'roadmap',
  'cartographic',
];

const BasemapThumbnail: React.FC<{ type: ExportBaseMapType }> = ({ type }) => {
  if (type === 'terrain') {
    return (
      <svg
        viewBox="0 0 64 44"
        className="w-14 h-10 rounded border border-slate-200 shrink-0"
        aria-hidden="true"
      >
        <rect width="64" height="44" fill="#EFECE4" />
        <path
          d="M-4 34 Q 16 18 32 22 T 68 12"
          fill="none"
          stroke="#B9C4AE"
          strokeWidth="6"
        />
        <path
          d="M-2 26 Q 18 12 34 16 T 66 8"
          fill="none"
          stroke="#9BAE8E"
          strokeWidth="1.2"
        />
        <polygon
          points="24,13 38,11 45,21 37,32 23,30 18,21"
          fill="rgba(15,118,110,0.16)"
          stroke="#0F766E"
          strokeWidth="1.5"
        />
        <polygon
          points="19,8 43,6 52,21 41,37 18,35 12,21"
          fill="none"
          stroke="#D97706"
          strokeWidth="1.2"
          strokeDasharray="3 2"
        />
      </svg>
    );
  }

  if (type === 'satellite') {
    return (
      <svg
        viewBox="0 0 64 44"
        className="w-14 h-10 rounded border border-slate-300 shrink-0"
        aria-hidden="true"
      >
        <rect width="64" height="44" fill="#1E2F23" />
        <ellipse cx="32" cy="22" rx="22" ry="15" fill="#2A402F" />
        <ellipse cx="30" cy="21" rx="13" ry="9" fill="#3B523E" />
        <polygon
          points="24,13 38,11 45,21 37,32 23,30 18,21"
          fill="rgba(45,212,191,0.16)"
          stroke="#2DD4BF"
          strokeWidth="1.5"
        />
        <polygon
          points="19,8 43,6 52,21 41,37 18,35 12,21"
          fill="none"
          stroke="#FBBF24"
          strokeWidth="1.2"
          strokeDasharray="3 2"
        />
      </svg>
    );
  }

  if (type === 'hybrid') {
    return (
      <svg
        viewBox="0 0 64 44"
        className="w-14 h-10 rounded border border-slate-300 shrink-0"
        aria-hidden="true"
      >
        <rect width="64" height="44" fill="#1D2D24" />
        <ellipse cx="31" cy="22" rx="21" ry="14" fill="#2B4232" />
        <path
          d="M0 10 Q 22 14 44 6 T 64 12"
          fill="none"
          stroke="#F8FAFC"
          strokeOpacity="0.65"
          strokeWidth="1.1"
        />
        <rect x="6" y="4" width="14" height="3" rx="1" fill="#F8FAFC" opacity="0.85" />
        <polygon
          points="24,13 38,11 45,21 37,32 23,30 18,21"
          fill="rgba(45,212,191,0.15)"
          stroke="#2DD4BF"
          strokeWidth="1.5"
        />
        <polygon
          points="19,8 43,6 52,21 41,37 18,35 12,21"
          fill="none"
          stroke="#FBBF24"
          strokeWidth="1.2"
          strokeDasharray="3 2"
        />
      </svg>
    );
  }

  if (type === 'roadmap') {
    return (
      <svg
        viewBox="0 0 64 44"
        className="w-14 h-10 rounded border border-slate-200 shrink-0"
        aria-hidden="true"
      >
        <rect width="64" height="44" fill="#F4F6F8" />
        <rect x="14" y="8" width="36" height="28" rx="10" fill="#DCEBD9" />
        <path
          d="M0 11 L 64 7 M 0 36 L 64 31 M 12 0 L 8 44"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="2.4"
        />
        <polygon
          points="24,13 38,11 45,21 37,32 23,30 18,21"
          fill="rgba(15,118,110,0.14)"
          stroke="#0F766E"
          strokeWidth="1.5"
        />
        <polygon
          points="19,8 43,6 52,21 41,37 18,35 12,21"
          fill="none"
          stroke="#D97706"
          strokeWidth="1.2"
          strokeDasharray="3 2"
        />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 64 44"
      className="w-14 h-10 rounded border border-slate-200 shrink-0"
      aria-hidden="true"
    >
      <rect width="64" height="44" fill="#FAFBF9" />
      <path
        d="M0 11 H64 M0 22 H64 M0 33 H64 M16 0 V44 M32 0 V44 M48 0 V44"
        stroke="#E2E8F0"
        strokeWidth="0.7"
      />
      <polygon
        points="24,13 38,11 45,21 37,32 23,30 18,21"
        fill="rgba(15,118,110,0.13)"
        stroke="#0F766E"
        strokeWidth="1.5"
      />
      <polygon
        points="19,8 43,6 52,21 41,37 18,35 12,21"
        fill="none"
        stroke="#D97706"
        strokeWidth="1.2"
        strokeDasharray="3 2"
      />
    </svg>
  );
};

export const ExportConfigModal: React.FC<ExportConfigModalProps> = ({
  mode,
  onClose,
  dataset,
  currentFilters,
  currentLayers,
  currentMapBaseType,
  yearBounds,
  availableMunicipalities,
  availableCauses,
  isExporting,
  onConfirmExport,
}) => {
  const [draftFilters, setDraftFilters] = useState<FilterState>(currentFilters);
  const [draftLayers, setDraftLayers] = useState<LayerVisibility>(currentLayers);
  const [selectedBaseMap, setSelectedBaseMap] =
    useState<ExportBaseMapType>(currentMapBaseType);
  const [syncToWorkspace, setSyncToWorkspace] = useState(true);

  useEffect(() => {
    if (mode !== null) {
      setDraftFilters(currentFilters);
      setDraftLayers(currentLayers);
      setSelectedBaseMap(currentMapBaseType);
    }
  }, [mode, currentFilters, currentLayers, currentMapBaseType]);

  const yearsOptions = useMemo(() => {
    const arr: number[] = [];
    for (let y = yearBounds[0]; y <= yearBounds[1]; y++) arr.push(y);
    return arr;
  }, [yearBounds]);

  const previewIncidents = useMemo(
    () => filterWildfires(dataset, draftFilters),
    [dataset, draftFilters]
  );

  const previewKpis = useMemo(
    () => computeKpis(previewIncidents),
    [previewIncidents]
  );

  const previewHexCount = useMemo(
    () => computeRiskHexGrid(previewIncidents, draftFilters.zone).length,
    [previewIncidents, draftFilters.zone]
  );

  if (mode === null) return null;

  const isPdf = mode === 'pdf';
  const canSubmit = !isExporting && (!isPdf || previewIncidents.length > 0);

  const handleResetDraftFilters = () => {
    setDraftFilters({
      yearMin: yearBounds[0],
      yearMax: yearBounds[1],
      selectedYear: null,
      zone: 'all',
      municipality: 'all',
      cause: 'all',
      season: 'all',
      minHectares: 0,
    });
  };

  const handleToggleDraftLayer = (key: keyof LayerVisibility) => {
    setDraftLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    await onConfirmExport({
      mode,
      filters: draftFilters,
      layers: draftLayers,
      baseMapType: selectedBaseMap,
      syncToWorkspace,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-config-modal-title"
    >
      <div className="bg-white w-full max-w-2xl rounded-xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center shrink-0">
              {isPdf ? (
                <FileDown className="w-4 h-4 text-teal-700" />
              ) : (
                <ImageDown className="w-4 h-4 text-slate-800" />
              )}
            </div>
            <div className="min-w-0">
              <h2
                id="export-config-modal-title"
                className="text-base font-bold text-slate-950 font-display truncate"
              >
                {isPdf
                  ? 'Generar Reporte Estadístico Filtrado (PDF)'
                  : 'Exportar Mapa Cartográfico Filtrado (PNG 300 DPI)'}
              </h2>
              <p className="text-xs text-slate-500">
                {isPdf
                  ? 'Ajusta los criterios de filtro y el mapa base incluidos en el documento multipágina'
                  : 'Define los criterios de filtro, capas visibles y mapa base para la lámina A4 (3508 × 2480 px)'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isExporting}
            aria-label="Cerrar ventana"
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md transition-colors cursor-pointer disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-col min-h-0">
          <div className="p-5 space-y-5 overflow-y-auto">
            {/* Live Filtered Selection Preview Banner */}
            <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-medium text-slate-500">
                  Registros CONAFOR que cumplen los criterios actuales
                </p>
                <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 mt-0.5 font-mono tabular-nums">
                  <span className="text-base font-semibold text-slate-950">
                    {previewKpis.totalIncidents.toLocaleString('es-MX')} incendios
                  </span>
                  <span className="text-sm font-semibold text-red-700">
                    {previewKpis.totalHectares.toLocaleString('es-MX')} ha
                  </span>
                  <span className="text-xs text-slate-500">
                    ({previewKpis.parkIncidents} PNCP · {previewKpis.bufferIncidents} Buffer ·{' '}
                    {previewHexCount} celdas KDE)
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={handleResetDraftFilters}
                disabled={isExporting}
                className="inline-flex items-center gap-1 text-xs font-medium text-teal-800 hover:text-teal-950 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restablecer criterios</span>
              </button>
            </div>

            {isPdf && previewIncidents.length === 0 && (
              <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-lg px-3.5 py-2.5 text-xs">
                No hay incendios registrados con esta combinación de filtros. Ajusta los criterios para generar el reporte estadístico en PDF.
              </div>
            )}

            {/* Section 1: Filter Criteria */}
            <div className="space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <Filter className="w-3.5 h-3.5 text-teal-700" />
                <span>1. Criterios de filtrado de datos</span>
              </div>

              {/* Zone segmented control */}
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
                {(
                  [
                    { id: 'all', label: 'Parque + Buffer 3 km' },
                    { id: 'parque', label: 'Solo Parque Nacional' },
                    { id: 'buffer_3km', label: 'Solo Buffer 3 km' },
                  ] as const
                ).map((item) => {
                  const active = draftFilters.zone === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={isExporting}
                      onClick={() =>
                        setDraftFilters((prev) => ({ ...prev, zone: item.id }))
                      }
                      className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-white text-slate-950 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {/* Year min */}
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Año inicial
                  </label>
                  <select
                    disabled={isExporting}
                    value={draftFilters.selectedYear ?? draftFilters.yearMin}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setDraftFilters((prev) => ({
                        ...prev,
                        selectedYear: null,
                        yearMin: v,
                        yearMax: Math.max(v, prev.yearMax),
                      }));
                    }}
                    className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-700"
                  >
                    {yearsOptions.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Year max */}
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Año final
                  </label>
                  <select
                    disabled={isExporting}
                    value={draftFilters.selectedYear ?? draftFilters.yearMax}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setDraftFilters((prev) => ({
                        ...prev,
                        selectedYear: null,
                        yearMax: v,
                        yearMin: Math.min(prev.yearMin, v),
                      }));
                    }}
                    className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-700"
                  >
                    {yearsOptions.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Season */}
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Temporada climática
                  </label>
                  <select
                    disabled={isExporting}
                    value={draftFilters.season}
                    onChange={(e) =>
                      setDraftFilters((prev) => ({
                        ...prev,
                        season: e.target.value as SeasonFilter,
                      }))
                    }
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-700"
                  >
                    <option value="all">Todo el año (Ene–Dic)</option>
                    <option value="estiaje">Estiaje crítico (Feb–May)</option>
                    <option value="secas">Secas / Heladas (Nov–Ene)</option>
                    <option value="lluvias">Lluvias (Jun–Oct)</option>
                  </select>
                </div>

                {/* Municipality */}
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Municipio (Veracruz)
                  </label>
                  <select
                    disabled={isExporting}
                    value={draftFilters.municipality}
                    onChange={(e) =>
                      setDraftFilters((prev) => ({
                        ...prev,
                        municipality: e.target.value,
                      }))
                    }
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-700"
                  >
                    <option value="all">
                      Todos los municipios ({availableMunicipalities.length})
                    </option>
                    {availableMunicipalities.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Cause */}
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Causa probable (CONAFOR)
                  </label>
                  <select
                    disabled={isExporting}
                    value={draftFilters.cause}
                    onChange={(e) =>
                      setDraftFilters((prev) => ({
                        ...prev,
                        cause: e.target.value,
                      }))
                    }
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-700"
                  >
                    <option value="all">Todas las causas</option>
                    {availableCauses.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Min Hectares */}
                <div>
                  <div className="flex items-center justify-between text-[11px] mb-1">
                    <span className="font-medium text-slate-600">Superficie mínima</span>
                    <span className="font-mono text-slate-800 tabular-nums">
                      {draftFilters.minHectares === 0
                        ? 'Cualquiera'
                        : `≥ ${draftFilters.minHectares} ha`}
                    </span>
                  </div>
                  <input
                    type="range"
                    disabled={isExporting}
                    min={0}
                    max={100}
                    step={5}
                    value={draftFilters.minHectares}
                    onChange={(e) =>
                      setDraftFilters((prev) => ({
                        ...prev,
                        minHectares: Number(e.target.value),
                      }))
                    }
                    className="w-full accent-teal-700 cursor-pointer mt-1"
                  />
                </div>
              </div>
            </div>

            {/* Section 2: Base Map Selector */}
            <div className="space-y-2 pt-3 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">
                  2. Mapa base para {isPdf ? 'el mapa integrado en el PDF' : 'la lámina PNG 300 DPI'}
                </span>
                <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                  {isPdf ? 'PDF A4 + Mapa integrado' : '3508 × 2480 px · 300 DPI'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {BASEMAP_ORDER.map((type) => {
                  const meta = EXPORT_BASEMAP_METADATA[type];
                  const isSelected = selectedBaseMap === type;
                  return (
                    <button
                      key={type}
                      type="button"
                      disabled={isExporting}
                      onClick={() => setSelectedBaseMap(type)}
                      className={`text-left p-2 rounded-lg border transition-colors flex items-center gap-2.5 cursor-pointer disabled:opacity-60 ${
                        isSelected
                          ? 'border-teal-700 bg-teal-50/50 ring-1 ring-teal-700/20'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                      }`}
                    >
                      <BasemapThumbnail type={type} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-slate-950">
                            {meta.label}
                          </span>
                          {type === currentMapBaseType && (
                            <span className="text-[10px] font-medium text-teal-800">
                              · Visor
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 leading-tight line-clamp-1 mt-0.5">
                          {meta.shortDesc}
                        </p>
                      </div>
                      <div
                        className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                          isSelected
                            ? 'bg-teal-700 border-teal-700 text-white'
                            : 'border-slate-300 bg-white'
                        }`}
                      >
                        {isSelected && <Check className="w-2.5 h-2.5" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Section 3: Visible Cartographic Layers */}
            <div className="space-y-2 pt-3 border-t border-slate-100">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <Layers className="w-3.5 h-3.5 text-slate-500" />
                <span>3. Capas cartográficas incluidas en el mapa</span>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-2">
                {(
                  [
                    { key: 'parkPolygon', label: 'Poligonal PNCP' },
                    { key: 'buffer3km', label: 'Buffer 3 km' },
                    { key: 'riskHeatmap', label: 'Zonas de riesgo (KDE)' },
                    { key: 'firePoints', label: 'Incendios históricos' },
                    { key: 'landmarks', label: 'Parajes de referencia' },
                  ] as const
                ).map((layerItem) => (
                  <label
                    key={layerItem.key}
                    className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer select-none"
                  >
                    <input
                      type="checkbox"
                      disabled={isExporting}
                      checked={draftLayers[layerItem.key]}
                      onChange={() => handleToggleDraftLayer(layerItem.key)}
                      className="rounded border-slate-300 text-teal-700 focus:ring-teal-600 cursor-pointer"
                    />
                    <span>{layerItem.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Sync back to workspace */}
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none pt-1">
              <input
                type="checkbox"
                checked={syncToWorkspace}
                disabled={isExporting}
                onChange={(e) => setSyncToWorkspace(e.target.checked)}
                className="rounded border-slate-300 text-teal-700 focus:ring-teal-600 cursor-pointer"
              />
              <span>
                Aplicar también estos criterios de filtro y mapa base en la vista principal
              </span>
            </label>
          </div>

          {/* Footer */}
          <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
            <span className="text-[11px] text-slate-500 truncate">
              {EXPORT_BASEMAP_METADATA[selectedBaseMap].attribution}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onClose}
                disabled={isExporting}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={!canSubmit}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                {isExporting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{isPdf ? 'Generando PDF...' : 'Generando PNG 300 DPI...'}</span>
                  </>
                ) : (
                  <>
                    <Download className="w-3.5 h-3.5" />
                    <span>
                      {isPdf ? 'Descargar Reporte PDF' : 'Descargar PNG 300 DPI'}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
