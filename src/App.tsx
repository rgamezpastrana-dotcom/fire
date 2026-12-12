import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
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
import { downloadMapPng300Dpi } from './utils/exportMapPng';
import { downloadFilteredStatsPdf } from './utils/exportStatsPdf';
import { recordAndFetchVisitCount } from './utils/visitCounter';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';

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
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [isExportingPng, setIsExportingPng] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [visitCount, setVisitCount] = useState<number | null>(null);

  // Listen to global Tier 1 Google Maps quota/auth failure events
  useEffect(() => {
    const handleQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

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

  const handleOpenExportPngModal = useCallback(() => {
    if (isExportingPng || isExportingPdf) return;
    setExportModalMode('png');
  }, [isExportingPng, isExportingPdf]);

  const handleOpenExportPdfModal = useCallback(() => {
    if (isExportingPng || isExportingPdf) return;
    setExportModalMode('pdf');
  }, [isExportingPng, isExportingPdf]);

  const handleConfirmExport = useCallback(
    async ({
      mode,
      filters: exportFilters,
      layers: exportLayers,
      baseMapType,
      syncToWorkspace,
    }: ExportConfirmParams) => {
      if (isExportingPng || isExportingPdf) return;

      if (syncToWorkspace) {
        setFilters(exportFilters);
        setLayers(exportLayers);
        if (baseMapType !== 'cartographic') {
          setMapBaseType(baseMapType);
        }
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
      };

      if (mode === 'png') {
        setIsExportingPng(true);
        try {
          await downloadMapPng300Dpi(payload);
          setExportModalMode(null);
        } finally {
          setIsExportingPng(false);
        }
      } else {
        setIsExportingPdf(true);
        try {
          await downloadFilteredStatsPdf(payload);
          setExportModalMode(null);
        } finally {
          setIsExportingPdf(false);
        }
      }
    },
    [isExportingPng, isExportingPdf, dataset, sourceInfo]
  );

  const navItems: Array<{ id: ActiveTab; label: string }> = [
    { id: 'mapa', label: 'Mapa de Riesgo' },
    { id: 'estadisticas', label: 'Estadísticas Anuales' },
    { id: 'zonas', label: 'Zonas Críticas' },
    { id: 'registro', label: 'Registro CONAFOR' },
  ];

  return (
    <div className="h-screen w-screen flex flex-col bg-slate-50 text-slate-900 overflow-hidden">
      {/* Mandatory Demo Key Quota Notice Banner */}
      {quotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm shrink-0">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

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

            <APIProvider
              apiKey={MAPS_API_KEY}
              language="es"
              region="MX"
              libraries={['marker']}
            >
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
            </APIProvider>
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

      {/* Unified Filtered Export Configuration Modal (PNG 300 DPI & PDF Report) */}
      <ExportConfigModal
        mode={exportModalMode}
        onClose={() => setExportModalMode(null)}
        dataset={dataset}
        currentFilters={filters}
        currentLayers={layers}
        currentMapBaseType={mapBaseType}
        yearBounds={sourceInfo.yearSpan}
        availableMunicipalities={availableMunicipalities}
        availableCauses={availableCauses}
        isExporting={isExportingPng || isExportingPdf}
        onConfirmExport={handleConfirmExport}
      />
    </div>
  );
}
