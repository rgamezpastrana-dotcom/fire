import React from 'react';
import {
  Filter,
  Layers,
  Map as MapIcon,
  RotateCcw,
} from 'lucide-react';
import { INTERACTIVE_BASEMAP_ORDER, OPEN_BASEMAPS } from '../data/basemaps';
import {
  BUFFER_RING_AREA_HA,
  PARK_AREA_HA,
  PARK_PERIMETER_KM,
  TOTAL_STUDY_AREA_HA,
} from '../data/cofrePeroteGeo';
import { ALL_CAUSES, ALL_MUNICIPALITIES } from '../data/conaforDataset';
import type {
  FilterState,
  LayerVisibility,
  MapBaseType,
  SeasonFilter,
} from '../types/wildfire';
import type { KpiSummary } from '../utils/analytics';

interface FilterSidebarProps {
  filters: FilterState;
  onChangeFilters: (next: FilterState) => void;
  onResetFilters: () => void;
  layers: LayerVisibility;
  onToggleLayer: (key: keyof LayerVisibility) => void;
  mapBaseType: MapBaseType;
  onChangeMapBaseType: (next: MapBaseType) => void;
  yearBounds: [number, number];
  kpis: KpiSummary;
  availableCauses: string[];
  availableMunicipalities: string[];
}

export const FilterSidebar: React.FC<FilterSidebarProps> = ({
  filters,
  onChangeFilters,
  onResetFilters,
  layers,
  onToggleLayer,
  mapBaseType,
  onChangeMapBaseType,
  yearBounds,
  kpis,
  availableCauses,
  availableMunicipalities,
}) => {
  const yearsOptions: number[] = [];
  for (let y = yearBounds[0]; y <= yearBounds[1]; y++) yearsOptions.push(y);

  const causesList = availableCauses.length > 0 ? availableCauses : ALL_CAUSES;
  const munList = availableMunicipalities.length > 0 ? availableMunicipalities : ALL_MUNICIPALITIES;

  const hasActiveFilters =
    filters.selectedYear !== null ||
    filters.yearMin !== yearBounds[0] ||
    filters.yearMax !== yearBounds[1] ||
    filters.zone !== 'all' ||
    filters.municipality !== 'all' ||
    filters.cause !== 'all' ||
    filters.season !== 'all' ||
    filters.minHectares > 0;

  return (
    <aside className="w-full lg:w-[320px] xl:w-[336px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col lg:h-full lg:overflow-y-auto">
      {/* Compact Live Summary Strip */}
      <div className="p-4 border-b border-slate-200 bg-slate-50/70">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold text-slate-800">
            Área de Estudio · PNCP + Buffer 3 km
          </h2>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-800 hover:text-teal-950 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Limpiar</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 mt-3">
          <div>
            <span className="text-[11px] text-slate-500 block">Incendios filtrados</span>
            <span className="font-mono text-xl font-semibold text-slate-950 tabular-nums">
              {kpis.totalIncidents}
            </span>
            <span className="block text-[11px] text-slate-500 font-mono tabular-nums">
              {kpis.parkIncidents} PNCP · {kpis.bufferIncidents} buffer
            </span>
          </div>
          <div>
            <span className="text-[11px] text-slate-500 block">Superficie afectada</span>
            <span className="font-mono text-xl font-semibold text-red-700 tabular-nums">
              {kpis.totalHectares.toLocaleString('es-MX')} ha
            </span>
            <span className="block text-[11px] text-slate-500 font-mono tabular-nums">
              Prom. {kpis.avgHectaresPerFire} ha/evento
            </span>
          </div>
        </div>
      </div>

      {/* Filters Section */}
      <div className="p-4 space-y-4 border-b border-slate-200">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
          <Filter className="w-3.5 h-3.5 text-slate-500" />
          <span>Filtros CONAFOR</span>
        </div>

        {/* Spatial Zone Segmented Control */}
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1.5">
            Delimitación espacial
          </label>
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
            {[
              { id: 'all', label: 'Todo' },
              { id: 'parque', label: 'Parque' },
              { id: 'buffer_3km', label: 'Buffer 3 km' },
            ].map((item) => {
              const active = filters.zone === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    onChangeFilters({
                      ...filters,
                      zone: item.id as FilterState['zone'],
                    })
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
        </div>

        {/* Period / Year Range */}
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label htmlFor="filter-year-min" className="block text-xs font-medium text-slate-600 mb-1">
              Año inicial
            </label>
            <select
              id="filter-year-min"
              value={filters.selectedYear ?? filters.yearMin}
              onChange={(e) => {
                const v = Number(e.target.value);
                onChangeFilters({
                  ...filters,
                  selectedYear: null,
                  yearMin: v,
                  yearMax: Math.max(v, filters.yearMax),
                });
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
          <div>
            <label htmlFor="filter-year-max" className="block text-xs font-medium text-slate-600 mb-1">
              Año final
            </label>
            <select
              id="filter-year-max"
              value={filters.selectedYear ?? filters.yearMax}
              onChange={(e) => {
                const v = Number(e.target.value);
                onChangeFilters({
                  ...filters,
                  selectedYear: null,
                  yearMax: v,
                  yearMin: Math.min(filters.yearMin, v),
                });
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
        </div>

        {/* Seasonality */}
        <div>
          <label htmlFor="filter-season" className="block text-xs font-medium text-slate-600 mb-1">
            Temporada climática
          </label>
          <select
            id="filter-season"
            value={filters.season}
            onChange={(e) =>
              onChangeFilters({
                ...filters,
                season: e.target.value as SeasonFilter,
              })
            }
            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-700"
          >
            <option value="all">Todo el año (Ene–Dic)</option>
            <option value="estiaje">Estiaje crítico (Feb–May)</option>
            <option value="secas">Secas / Heladas (Nov–Ene)</option>
            <option value="lluvias">Temporada de lluvias (Jun–Oct)</option>
          </select>
        </div>

        {/* Municipality */}
        <div>
          <label htmlFor="filter-municipality" className="block text-xs font-medium text-slate-600 mb-1">
            Municipio (Veracruz)
          </label>
          <select
            id="filter-municipality"
            value={filters.municipality}
            onChange={(e) =>
              onChangeFilters({
                ...filters,
                municipality: e.target.value,
              })
            }
            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-700"
          >
            <option value="all">Todos los municipios ({munList.length})</option>
            {munList.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>

        {/* Probable Cause */}
        <div>
          <label htmlFor="filter-cause" className="block text-xs font-medium text-slate-600 mb-1">
            Causa probable (Catálogo CONAFOR)
          </label>
          <select
            id="filter-cause"
            value={filters.cause}
            onChange={(e) =>
              onChangeFilters({
                ...filters,
                cause: e.target.value,
              })
            }
            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-700"
          >
            <option value="all">Todas las causas</option>
            {causesList.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        {/* Minimum affected area */}
        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <label htmlFor="filter-min-ha" className="font-medium text-slate-600">
              Superficie mínima
            </label>
            <span className="font-mono text-slate-800 tabular-nums">
              {filters.minHectares === 0 ? 'Cualquiera' : `≥ ${filters.minHectares} ha`}
            </span>
          </div>
          <input
            id="filter-min-ha"
            type="range"
            min={0}
            max={100}
            step={5}
            value={filters.minHectares}
            onChange={(e) =>
              onChangeFilters({
                ...filters,
                minHectares: Number(e.target.value),
              })
            }
            className="w-full accent-teal-700 cursor-pointer"
          />
        </div>
      </div>

      {/* Layers Section */}
      <div className="p-4 space-y-2.5 border-b border-slate-200">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 mb-1">
          <Layers className="w-3.5 h-3.5 text-slate-500" />
          <span>Capas Geoespaciales</span>
        </div>

        {(
          [
            {
              key: 'parkPolygon',
              label: 'Poligonal oficial PNCP (cota 3,000 m)',
              meta: `${PARK_AREA_HA.toLocaleString('es-MX')} ha`,
              swatch: 'bg-teal-700',
            },
            {
              key: 'buffer3km',
              label: 'Buffer geodésico 3.0 km',
              meta: `${BUFFER_RING_AREA_HA.toLocaleString('es-MX')} ha`,
              swatch: 'bg-amber-600',
            },
            {
              key: 'riskHeatmap',
              label: 'Zonas de mayor riesgo (KDE)',
              meta: 'Malla 0.85 km',
              swatch: 'bg-red-700',
            },
            {
              key: 'firePoints',
              label: 'Incendios históricos (CONAFOR)',
              meta: `${kpis.totalIncidents} pts`,
              swatch: 'bg-orange-600',
            },
            {
              key: 'landmarks',
              label: 'Cumbre y parajes de referencia',
              meta: '8 sitios',
              swatch: 'bg-slate-800',
            },
          ] as const
        ).map((item) => (
          <label
            key={item.key}
            className="flex items-center justify-between gap-2 py-1 text-xs text-slate-700 cursor-pointer select-none hover:text-slate-950"
          >
            <span className="flex items-center gap-2 min-w-0">
              <input
                type="checkbox"
                checked={layers[item.key]}
                onChange={() => onToggleLayer(item.key)}
                className="rounded border-slate-300 text-teal-700 focus:ring-teal-600 cursor-pointer"
              />
              <span className={`w-2 h-2 rounded-xs shrink-0 ${item.swatch}`} />
              <span className="truncate">{item.label}</span>
            </span>
            <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
              {item.meta}
            </span>
          </label>
        ))}

        <p className="pt-2 text-[11px] text-slate-500 font-mono tabular-nums border-t border-slate-100">
          Perímetro PNCP: {PARK_PERIMETER_KM} km · Total estudio:{' '}
          {TOTAL_STUDY_AREA_HA.toLocaleString('es-MX')} ha
        </p>
      </div>

      {/* Base Map Type */}
      <div className="p-4">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 mb-2">
          <MapIcon className="w-3.5 h-3.5 text-slate-500" />
          <span>Mapa Base (Acceso abierto)</span>
        </div>
        <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
          {INTERACTIVE_BASEMAP_ORDER.map((id) => {
            const base = OPEN_BASEMAPS[id];
            return (
              <button
                key={id}
                type="button"
                onClick={() => onChangeMapBaseType(id)}
                title={base.shortDesc}
                className={`px-1.5 py-1.5 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  mapBaseType === id
                    ? 'bg-white text-slate-950 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {base.shortLabel}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-[11px] text-slate-500 leading-snug">
          {(OPEN_BASEMAPS[mapBaseType] ?? OPEN_BASEMAPS.terrain).shortDesc}. Se aplica también como base predeterminada en PNG y PDF.
        </p>
      </div>
    </aside>
  );
};
