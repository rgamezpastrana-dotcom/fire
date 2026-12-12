import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Download,
  Eye,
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
import {
  EXPORT_BASEMAP_METADATA,
  EXPORT_DPI_SPECS,
  type ExportDpi,
  type ExportProgressInfo,
} from '../utils/exportMapPng';
import {
  triggerPdfReportDownload,
  type GeneratedPdfReport,
} from '../utils/exportStatsPdf';

export type ExportModalMode = 'png' | 'pdf';

export interface ExportConfirmParams {
  mode: ExportModalMode;
  filters: FilterState;
  layers: LayerVisibility;
  baseMapType: ExportBaseMapType;
  dpi: ExportDpi;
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
  progress: ExportProgressInfo | null;
  errorMessage: string | null;
  noticeMessage: string | null;
  pdfPreview: GeneratedPdfReport | null;
  onCancelExport: () => void;
  onClearPdfPreview: () => void;
  onConfirmExport: (params: ExportConfirmParams) => Promise<void>;
}

const BASEMAP_ORDER: ExportBaseMapType[] = [
  'terrain',
  'topo',
  'satellite',
  'hybrid',
  'roadmap',
  'none',
];

const DPI_ORDER: ExportDpi[] = [96, 150, 300];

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

  if (type === 'topo') {
    return (
      <svg
        viewBox="0 0 64 44"
        className="w-14 h-10 rounded border border-slate-200 shrink-0"
        aria-hidden="true"
      >
        <rect width="64" height="44" fill="#F3EFE4" />
        <ellipse cx="32" cy="22" rx="25" ry="17" fill="none" stroke="#C09A6B" strokeWidth="0.9" />
        <ellipse cx="32" cy="22" rx="18" ry="12" fill="none" stroke="#B68B56" strokeWidth="0.9" />
        <ellipse cx="31" cy="21" rx="10" ry="7" fill="none" stroke="#9C7141" strokeWidth="1" />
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
      <rect width="64" height="44" fill="#FFFFFF" />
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
  progress,
  errorMessage,
  noticeMessage,
  pdfPreview,
  onCancelExport,
  onClearPdfPreview,
  onConfirmExport,
}) => {
  const [draftFilters, setDraftFilters] = useState<FilterState>(currentFilters);
  const [draftLayers, setDraftLayers] = useState<LayerVisibility>(currentLayers);
  const [selectedBaseMap, setSelectedBaseMap] =
    useState<ExportBaseMapType>(currentMapBaseType);
  const [selectedDpi, setSelectedDpi] = useState<ExportDpi>(300);
  const [syncToWorkspace, setSyncToWorkspace] = useState(true);

  useEffect(() => {
    if (mode !== null) {
      setDraftFilters(currentFilters);
      setDraftLayers(currentLayers);
      setSelectedBaseMap(currentMapBaseType);
    }
  }, [mode, currentFilters, currentLayers, currentMapBaseType]);

  // Always allow closing with Escape (aborts active export safely if in progress)
  useEffect(() => {
    if (mode === null) return;
    const handleKeyDown = (evt: KeyboardEvent) => {
      if (evt.key === 'Escape') {
        if (isExporting) {
          onCancelExport();
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mode, isExporting, onCancelExport, onClose]);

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
  const dpiSpec = EXPORT_DPI_SPECS[selectedDpi];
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

  const handleSafeClose = () => {
    if (isExporting) {
      onCancelExport();
    }
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    await onConfirmExport({
      mode,
      filters: draftFilters,
      layers: draftLayers,
      baseMapType: selectedBaseMap,
      dpi: selectedDpi,
      syncToWorkspace,
    });
  };

  // Inline PDF Preview & Download Mode
  if (isPdf && pdfPreview) {
    return (
      <div
        className="fixed inset-0 z-[2000] bg-slate-950/55 backdrop-blur-[2px] flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pdf-preview-modal-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) handleSafeClose();
        }}
      >
        <div className="bg-white w-full max-w-4xl rounded-xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-800 flex items-center justify-center shrink-0">
                <Eye className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2
                  id="pdf-preview-modal-title"
                  className="text-base font-bold text-slate-950 font-display truncate"
                >
                  Vista previa del Reporte Estadístico (PDF)
                </h2>
                <p className="text-xs text-slate-500 font-mono truncate">
                  {pdfPreview.fileName} · {pdfPreview.pageCount} páginas
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSafeClose}
              aria-label="Cerrar vista previa"
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {pdfPreview.usedVectorFallback && (
            <div className="px-5 py-2 bg-amber-50 border-b border-amber-200 text-amber-900 text-xs flex items-center gap-2">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>
                No fue posible descargar las teselas del servidor externo; el mapa integrado se generó con relieve cartográfico vectorial de respaldo.
              </span>
            </div>
          )}

          <div className="flex-1 min-h-0 bg-slate-100">
            <iframe
              src={pdfPreview.blobUrl}
              title="Vista previa del reporte PDF"
              className="w-full h-[64vh] border-0"
            />
          </div>

          <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <span className="text-[11px] text-slate-500">
              Si tu navegador no muestra la vista previa embebida, usa el botón Descargar PDF.
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onClearPdfPreview}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Editar criterios</span>
              </button>
              <button
                type="button"
                onClick={() => triggerPdfReportDownload(pdfPreview)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Descargar PDF</span>
              </button>
              <button
                type="button"
                onClick={handleSafeClose}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-[2000] bg-slate-950/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-config-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isExporting) {
          onClose();
        }
      }}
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
                  : `Exportar Mapa Cartográfico Filtrado (PNG ${selectedDpi} DPI)`}
              </h2>
              <p className="text-xs text-slate-500">
                {isPdf
                  ? 'Ajusta los criterios de filtro y el mapa base; podrás visualizar y descargar el documento'
                  : `Define filtros, resolución (${dpiSpec.width} × ${dpiSpec.height} px), capas y mapa base abierto`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSafeClose}
            aria-label="Cerrar ventana"
            title={isExporting ? 'Cancelar operación y cerrar' : 'Cerrar ventana'}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-col min-h-0">
          <div className="p-5 space-y-5 overflow-y-auto">
            {/* Live Progress Indicator during Active Export */}
            {isExporting && (
              <div
                className="bg-teal-50/70 border border-teal-200 rounded-lg px-4 py-3 space-y-2"
                role="status"
                aria-live="polite"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <Loader2 className="w-4 h-4 text-teal-700 animate-spin shrink-0" />
                    <span className="text-xs font-medium text-teal-950 truncate">
                      {progress?.message ?? 'Procesando exportación cartográfica...'}
                    </span>
                  </div>
                  <span className="font-mono text-xs font-semibold text-teal-900 tabular-nums shrink-0">
                    {progress?.percent ?? 5}%
                  </span>
                </div>
                <div className="w-full h-2 bg-teal-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-teal-700 transition-all duration-200"
                    style={{ width: `${Math.max(4, Math.min(100, progress?.percent ?? 5))}%` }}
                  />
                </div>
              </div>
            )}

            {/* Descriptive Error Banner */}
            {errorMessage && !isExporting && (
              <div
                className="bg-red-50 border border-red-200 text-red-900 rounded-lg px-3.5 py-2.5 text-xs flex items-start gap-2"
                role="alert"
              >
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Non-blocking Notice / Completion Feedback */}
            {noticeMessage && !isExporting && !errorMessage && (
              <div className="bg-emerald-50 border border-emerald-200 text-emerald-950 rounded-lg px-3.5 py-2.5 text-xs flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <span>{noticeMessage}</span>
              </div>
            )}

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
                className="inline-flex items-center gap-1 text-xs font-medium text-teal-800 hover:text-teal-950 cursor-pointer whitespace-nowrap disabled:opacity-40"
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

            {/* PNG Resolution Selector (96 / 150 / 300 DPI) */}
            {!isPdf && (
              <div className="space-y-2 pt-3 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-800">
                    2. Resolución de salida (A4 horizontal)
                  </span>
                  <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                    {dpiSpec.width} × {dpiSpec.height} px
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-lg">
                  {DPI_ORDER.map((dpiVal) => {
                    const spec = EXPORT_DPI_SPECS[dpiVal];
                    const active = selectedDpi === dpiVal;
                    return (
                      <button
                        key={dpiVal}
                        type="button"
                        disabled={isExporting}
                        onClick={() => setSelectedDpi(dpiVal)}
                        className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 ${
                          active
                            ? 'bg-white text-slate-950 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {spec.label}
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-slate-500">{dpiSpec.usage}.</p>
              </div>
            )}

            {/* Base Map Selector */}
            <div className="space-y-2 pt-3 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">
                  {isPdf
                    ? '2. Mapa base para el mapa integrado en el PDF'
                    : '3. Mapa base para la lámina PNG'}
                </span>
                <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                  {isPdf ? 'PDF A4 + Mapa integrado' : `${selectedDpi} DPI · pHYs`}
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

            {/* Visible Cartographic Layers */}
            <div className="space-y-2 pt-3 border-t border-slate-100">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <Layers className="w-3.5 h-3.5 text-slate-500" />
                <span>
                  {isPdf ? '3.' : '4.'} Capas cartográficas incluidas en el mapa
                </span>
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
              {isExporting ? (
                <button
                  type="button"
                  onClick={onCancelExport}
                  className="px-3.5 py-2 text-xs font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  Cancelar operación
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  Cerrar
                </button>
              )}
              <button
                type="submit"
                disabled={!canSubmit}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
              >
                {isExporting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{isPdf ? 'Generando PDF...' : `Generando PNG ${selectedDpi} DPI...`}</span>
                  </>
                ) : (
                  <>
                    {isPdf ? (
                      <Eye className="w-3.5 h-3.5" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {isPdf ? 'Generar y Previsualizar PDF' : `Descargar PNG (${selectedDpi} DPI)`}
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
