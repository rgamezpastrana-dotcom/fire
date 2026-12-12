import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Eye, Upload } from 'lucide-react';
import { AnnualStatsView } from './components/AnnualStatsView';
import { CriticalZonesView } from './components/CriticalZonesView';
import { CsvImportModal } from './components/CsvImportModal';
import {
  ExportConfigModal,
  type ExportConfirmParams,
  type ExportModalMode,
} from './components/ExportConfigModal';
import { FilterSidebar } from './components/FilterSidebar';
import { IncidentLedgerView } from './components/IncidentLedgerView';
import { WildfireMapView } from './components/WildfireMapView';
import { computeRiskHexGrid } from './data/cofrePeroteGeo';
import { CONAFOR_DEFAULT_DATASET } from './data/conaforDataset';
import type {
  ActiveTab,
  DatasetSourceInfo,
  FilterState,
  LayerVisibility,
  MapBaseType,
  WildfireRecord,
} from './types/wildfire';
import { computeKpis, filterWildfires } from './utils/analytics';
import {
  downloadMapPng,
  ExportAbortError,
  type ExportProgressInfo,
} from './utils/exportMapPng';
import {
  generateFilteredStatsPdf,
  type GeneratedPdfReport,
} from './utils/exportStatsPdf';
import { recordAndFetchVisitCount } from './utils/visitCounter';

const DEFAULT_SOURCE_INFO: DatasetSourceInfo = {
  name: 'Serie histórica calibrada CONAFOR–CONANP (2010–2025)',
  isCustom: false,
  totalLoaded: CONAFOR_DEFAULT_DATASET.length,
  outsideBufferExcluded: 0,
  yearSpan: [2010, 2025],
};

function createInitialFilters(yearSpan: [number, number]): FilterState {
  return {
    yearMin: yearSpan[0],
    yearMax: yearSpan[1],
    selectedYear: null,
    zone: 'all',
    municipality: 'all',
    cause: 'all',
    season: 'all',
    minHectares: 0,
  };
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('mapa');
  const [dataset, setDataset] = useState<WildfireRecord[]>(CONAFOR_DEFAULT_DATASET);
  const [sourceInfo, setSourceInfo] = useState<DatasetSourceInfo>(DEFAULT_SOURCE_INFO);
  const [filters, setFilters] = useState<FilterState>(() =>
    createInitialFilters(DEFAULT_SOURCE_INFO.yearSpan)
  );
  const [layers, setLayers] = useState<LayerVisibility>({
    parkPolygon: true,
    buffer3km: true,
    riskHeatmap: true,
    firePoints: true,
    landmarks: true,
  });
  const [mapBaseType, setMapBaseType] = useState<MapBaseType>('terrain');
  const [selectedIncident, setSelectedIncident] = useState<WildfireRecord | null>(null);
  const [targetCamera, setTargetCamera] = useState<{
    lat: number;
    lng: number;
    zoom: number;
    token: number;
  } | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [exportModalMode, setExportModalMode] = useState<ExportModalMode | null>(null);
  const [isExportingPng, setIsExportingPng] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [exportProgress, setExportProgress] = useState<ExportProgressInfo | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [pdfPreview, setPdfPreview] = useState<GeneratedPdfReport | null>(null);
  const exportAbortRef = useRef<AbortController | null>(null);
  const [visitCount, setVisitCount] = useState<number | null>(null);

  // Revoke PDF preview Blob URL cleanly on unmount
  useEffect(() => {
    return () => {
      if (pdfPreview?.blobUrl) {
        URL.revokeObjectURL(pdfPreview.blobUrl);
      }
    };
  }, [pdfPreview]);

  // Record session visit and fetch live cumulative count from Firestore
  useEffect(() => {
    let active = true;
    recordAndFetchVisitCount()
      .then((count) => {
        if (active) setVisitCount(count);
      })
      .catch(() => {
        // Structured Firestore error is already logged inside handleFirestoreError
      });
    return () => {
      active = false;
    };
  }, []);

  const availableCauses = useMemo(
    () => Array.from(new Set(dataset.map((r) => r.causa))).sort(),
    [dataset]
  );

  const availableMunicipalities = useMemo(
    () => Array.from(new Set(dataset.map((r) => r.municipio))).sort(),
    [dataset]
  );

  const filteredIncidents = useMemo(
    () => filterWildfires(dataset, filters),
    [dataset, filters]
  );

  const kpis = useMemo(() => computeKpis(filteredIncidents), [filteredIncidents]);

  const riskCells = useMemo(
    () => computeRiskHexGrid(filteredIncidents, filters.zone),
    [filteredIncidents, filters.zone]
  );

  // Clear selected incident if filtered out
  useEffect(() => {
    if (selectedIncident && !filteredIncidents.some((r) => r.id === selectedIncident.id)) {
      setSelectedIncident(null);
    }
  }, [filteredIncidents, selectedIncident]);

  const handleToggleLayer = useCallback((key: keyof LayerVisibility) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const handleResetFilters = useCallback(() => {
    setFilters(createInitialFilters(sourceInfo.yearSpan));
  }, [sourceInfo.yearSpan]);

  const handleSelectYear = useCallback((year: number | null) => {
    setFilters((prev) => ({ ...prev, selectedYear: year }));
  }, []);

  const handleInspectYearOnMap = useCallback((year: number) => {
    setFilters((prev) => ({ ...prev, selectedYear: year }));
    setActiveTab('mapa');
  }, []);

  const handleFocusLocation = useCallback((lat: number, lng: number, zoom = 13.5) => {
    setActiveTab('mapa');
    setTargetCamera({ lat, lng, zoom, token: Date.now() });
  }, []);

  const handleLocateIncident = useCallback((incident: WildfireRecord) => {
    setSelectedIncident(incident);
    setActiveTab('mapa');
    setTargetCamera({ lat: incident.lat, lng: incident.lng, zoom: 14, token: Date.now() });
  }, []);

  const handleLoadDataset = useCallback(
    (records: WildfireRecord[], info: DatasetSourceInfo) => {
      setDataset(records);
      setSourceInfo(info);
      setFilters(createInitialFilters(info.yearSpan));
      setSelectedIncident(null);
    },
    []
  );

  const handleRestoreDefault = useCallback(() => {
    setDataset(CONAFOR_DEFAULT_DATASET);
    setSourceInfo(DEFAULT_SOURCE_INFO);
    setFilters(createInitialFilters(DEFAULT_SOURCE_INFO.yearSpan));
    setSelectedIncident(null);
  }, []);

  const clearPdfPreview = useCallback(() => {
    setPdfPreview((prev) => {
      if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
      return null;
    });
  }, []);

  const handleOpenExportPngModal = useCallback(() => {
    if (isExportingPng || isExportingPdf) return;
    clearPdfPreview();
    setExportError(null);
    setExportNotice(null);
    setExportProgress(null);
    setExportModalMode('png');
  }, [isExportingPng, isExportingPdf, clearPdfPreview]);

  const handleOpenExportPdfModal = useCallback(() => {
    if (isExportingPng || isExportingPdf) return;
    clearPdfPreview();
    setExportError(null);
    setExportNotice(null);
    setExportProgress(null);
    setExportModalMode('pdf');
  }, [isExportingPng, isExportingPdf, clearPdfPreview]);

  const handleCancelExport = useCallback(() => {
    if (exportAbortRef.current) {
      exportAbortRef.current.abort();
      exportAbortRef.current = null;
    }
    setIsExportingPng(false);
    setIsExportingPdf(false);
    setExportProgress(null);
    setExportNotice('Operación cancelada. Puedes ajustar las opciones o cerrar esta ventana.');
  }, []);

  const handleCloseExportModal = useCallback(() => {
    if (exportAbortRef.current) {
      exportAbortRef.current.abort();
      exportAbortRef.current = null;
    }
    setIsExportingPng(false);
    setIsExportingPdf(false);
    setExportProgress(null);
    setExportError(null);
    setExportNotice(null);
    clearPdfPreview();
    setExportModalMode(null);
  }, [clearPdfPreview]);

  const handleConfirmExport = useCallback(
    async ({
      mode,
      filters: exportFilters,
      layers: exportLayers,
      baseMapType,
      dpi,
      syncToWorkspace,
    }: ExportConfirmParams) => {
      if (isExportingPng || isExportingPdf) return;

      setExportError(null);
      setExportNotice(null);
      clearPdfPreview();

      if (syncToWorkspace) {
        setFilters(exportFilters);
        setLayers(exportLayers);
        setMapBaseType(baseMapType);
      }

      const exportIncidents = filterWildfires(dataset, exportFilters);
      const exportKpis = computeKpis(exportIncidents);
      const exportRiskCells = computeRiskHexGrid(exportIncidents, exportFilters.zone);

      const payload = {
        incidents: exportIncidents,
        riskCells: exportRiskCells,
        layers: exportLayers,
        filters: exportFilters,
        kpis: exportKpis,
        sourceInfo,
        baseMapType,
        dpi,
      };

      const controller = new AbortController();
      exportAbortRef.current = controller;

      const execOptions = {
        signal: controller.signal,
        onProgress: (info: ExportProgressInfo) => {
          if (!controller.signal.aborted) {
            setExportProgress(info);
          }
        },
      };

      if (mode === 'png') {
        setIsExportingPng(true);
        setExportProgress({ percent: 4, message: 'Iniciando exportación PNG...' });
        try {
          const result = await downloadMapPng(payload, execOptions);
          if (controller.signal.aborted) return;
          if (result.usedVectorFallback) {
            setExportNotice(
              `Descarga completada (${result.fileName}). No fue posible descargar las teselas externas, por lo que se utilizó relieve vectorial de respaldo.`
            );
          } else {
            setExportNotice(
              `Descarga completada: ${result.fileName} (${result.width} × ${result.height} px · ${result.dpi} DPI).`
            );
          }
        } catch (err) {
          if (err instanceof ExportAbortError || controller.signal.aborted) {
            setExportNotice('Operación cancelada. Puedes ajustar las opciones o cerrar esta ventana.');
          } else {
            const msg =
              err instanceof Error && err.message
                ? err.message
                : 'Ocurrió un error inesperado al generar la imagen PNG.';
            setExportError(
              `No se pudo completar la exportación PNG: ${msg} Intenta con 150 DPI o con la opción «Sin mapa base».`
            );
          }
        } finally {
          if (exportAbortRef.current === controller) {
            exportAbortRef.current = null;
          }
          setIsExportingPng(false);
          setExportProgress(null);
        }
      } else {
        setIsExportingPdf(true);
        setExportProgress({ percent: 4, message: 'Iniciando generación del reporte PDF...' });
        try {
          const report = await generateFilteredStatsPdf(payload, execOptions);
          if (controller.signal.aborted) {
            URL.revokeObjectURL(report.blobUrl);
            return;
          }
          setPdfPreview(report);
        } catch (err) {
          if (err instanceof ExportAbortError || controller.signal.aborted) {
            setExportNotice('Operación cancelada. Puedes ajustar las opciones o cerrar esta ventana.');
          } else {
            const msg =
              err instanceof Error && err.message
                ? err.message
                : 'Ocurrió un error inesperado al compilar el reporte PDF.';
            setExportError(`No se pudo generar el reporte PDF: ${msg}`);
          }
        } finally {
          if (exportAbortRef.current === controller) {
            exportAbortRef.current = null;
          }
          setIsExportingPdf(false);
          setExportProgress(null);
        }
      }
    },
    [isExportingPng, isExportingPdf, dataset, sourceInfo, clearPdfPreview]
  );

  const navItems: Array<{ id: ActiveTab; label: string }> = [
    { id: 'mapa', label: 'Mapa de Riesgo' },
    { id: 'estadisticas', label: 'Estadísticas Anuales' },
    { id: 'zonas', label: 'Zonas Críticas' },
    { id: 'registro', label: 'Registro CONAFOR' },
  ];

  return (
    <div className="h-screen w-screen flex flex-col bg-slate-50 text-slate-900 overflow-hidden">
      {/* Top Navigation Bar (Strict 3-Zone Contract) */}
      <header className="h-14 shrink-0 bg-white border-b border-slate-200 px-5 flex items-center justify-between gap-8 z-30">
        {/* Zone 1: Single-element Brand Wordmark */}
        <button
          type="button"
          onClick={() => setActiveTab('mapa')}
          className="text-base font-bold tracking-tight text-slate-950 whitespace-nowrap shrink-0 cursor-pointer font-display"
        >
          Cofre de Perote · Atlas de Incendios
        </button>

        {/* Zone 2: Clean Single-Line Text Navigation */}
        <nav
          aria-label="Navegación principal"
          className="hidden md:flex items-center gap-7 h-full"
        >
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`h-full inline-flex items-center text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'border-teal-700 text-slate-950'
                    : 'border-transparent text-slate-600 hover:text-slate-950 hover:border-slate-300'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={() => setImportModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Cargar CSV CONAFOR</span>
          </button>
        </div>
      </header>

      {/* Mobile Navigation Strip */}
      <nav
        aria-label="Navegación móvil"
        className="flex md:hidden items-center gap-1 px-3 py-1.5 bg-white border-b border-slate-200 overflow-x-auto shrink-0"
      >
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                isActive ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Active Workspace Viewport */}
      <main className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {activeTab === 'mapa' && (
          <>
            <FilterSidebar
              filters={filters}
              onChangeFilters={setFilters}
              onResetFilters={handleResetFilters}
              layers={layers}
              onToggleLayer={handleToggleLayer}
              mapBaseType={mapBaseType}
              onChangeMapBaseType={setMapBaseType}
              yearBounds={sourceInfo.yearSpan}
              kpis={kpis}
              availableCauses={availableCauses}
              availableMunicipalities={availableMunicipalities}
            />

            <WildfireMapView
              incidents={filteredIncidents}
              riskCells={riskCells}
              layers={layers}
              activeZone={filters.zone}
              mapBaseType={mapBaseType}
              selectedIncident={selectedIncident}
              onSelectIncident={setSelectedIncident}
              targetCamera={targetCamera}
              yearBounds={sourceInfo.yearSpan}
              selectedYear={filters.selectedYear}
              onSelectYear={handleSelectYear}
              onExportMapPng={handleOpenExportPngModal}
              onExportStatsPdf={handleOpenExportPdfModal}
              isExportingPng={isExportingPng}
              isExportingPdf={isExportingPdf}
            />
          </>
        )}

        {activeTab === 'estadisticas' && (
          <AnnualStatsView
            incidents={filteredIncidents}
            kpis={kpis}
            filters={filters}
            yearBounds={sourceInfo.yearSpan}
            availableMunicipalities={availableMunicipalities}
            availableCauses={availableCauses}
            onChangeFilters={setFilters}
            onResetFilters={handleResetFilters}
            onInspectYearOnMap={handleInspectYearOnMap}
            onExportStatsPdf={handleOpenExportPdfModal}
            onExportMapPng={handleOpenExportPngModal}
            isExportingPdf={isExportingPdf}
            isExportingPng={isExportingPng}
          />
        )}

        {activeTab === 'zonas' && (
          <CriticalZonesView
            incidents={filteredIncidents}
            riskCells={riskCells}
            kpis={kpis}
            filters={filters}
            yearBounds={sourceInfo.yearSpan}
            availableMunicipalities={availableMunicipalities}
            availableCauses={availableCauses}
            onChangeFilters={setFilters}
            onResetFilters={handleResetFilters}
            onFocusLocation={handleFocusLocation}
            onExportStatsPdf={handleOpenExportPdfModal}
            onExportMapPng={handleOpenExportPngModal}
            isExportingPdf={isExportingPdf}
            isExportingPng={isExportingPng}
          />
        )}

        {activeTab === 'registro' && (
          <IncidentLedgerView
            incidents={filteredIncidents}
            kpis={kpis}
            filters={filters}
            yearBounds={sourceInfo.yearSpan}
            availableMunicipalities={availableMunicipalities}
            availableCauses={availableCauses}
            onChangeFilters={setFilters}
            onResetFilters={handleResetFilters}
            onLocateIncident={handleLocateIncident}
          />
        )}
      </main>

      {/* Subtle Application Footer with Persistent Visit Counter */}
      <footer className="h-7 shrink-0 bg-white border-t border-slate-200 px-5 flex items-center justify-between gap-4 text-[11px] text-slate-500 z-20">
        <span className="truncate">
          Parque Nacional Cofre de Perote y Buffer 3 km · R Gamez-Pastrana · Universidad Veracruzana
        </span>
        <div
          className="inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap"
          title="Contador acumulado de visitas al Atlas"
        >
          <Eye className="w-3.5 h-3.5 text-slate-400" />
          <span>Visitas:</span>
          <span className="font-mono font-semibold text-slate-800 tabular-nums">
            {visitCount !== null ? visitCount.toLocaleString('es-MX') : '—'}
          </span>
        </div>
      </footer>

      {/* CSV Upload / Dataset Reset Modal */}
      <CsvImportModal
        isOpen={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        sourceInfo={sourceInfo}
        onLoadDataset={handleLoadDataset}
        onRestoreDefault={handleRestoreDefault}
      />

      {/* Unified Filtered Export Configuration Modal (PNG 96/150/300 DPI & PDF Report) */}
      <ExportConfigModal
        mode={exportModalMode}
        onClose={handleCloseExportModal}
        dataset={dataset}
        currentFilters={filters}
        currentLayers={layers}
        currentMapBaseType={mapBaseType}
        yearBounds={sourceInfo.yearSpan}
        availableMunicipalities={availableMunicipalities}
        availableCauses={availableCauses}
        isExporting={isExportingPng || isExportingPdf}
        progress={exportProgress}
        errorMessage={exportError}
        noticeMessage={exportNotice}
        pdfPreview={pdfPreview}
        onCancelExport={handleCancelExport}
        onClearPdfPreview={clearPdfPreview}
        onConfirmExport={handleConfirmExport}
      />
    </div>
  );
}
