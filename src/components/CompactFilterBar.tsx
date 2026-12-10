import React from 'react';
import { Filter, RotateCcw } from 'lucide-react';
import type { FilterState, SeasonFilter } from '../types/wildfire';

interface CompactFilterBarProps {
  filters: FilterState;
  onChangeFilters: (next: FilterState) => void;
  onResetFilters: () => void;
  yearBounds: [number, number];
  availableMunicipalities: string[];
  availableCauses: string[];
  matchedCount: number;
  matchedHectares: number;
}

export const CompactFilterBar: React.FC<CompactFilterBarProps> = ({
  filters,
  onChangeFilters,
  onResetFilters,
  yearBounds,
  availableMunicipalities,
  availableCauses,
  matchedCount,
  matchedHectares,
}) => {
  const years: number[] = [];
  for (let y = yearBounds[0]; y <= yearBounds[1]; y++) years.push(y);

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
    <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
          <Filter className="w-3.5 h-3.5 text-teal-700" />
          <span>Criterios de filtrado (aplicados a gráficos, mapas y reportes)</span>
        </div>

        <div className="flex items-center gap-3">
          <span className="font-mono text-xs text-slate-600 tabular-nums">
            <strong className="text-slate-950">{matchedCount.toLocaleString('es-MX')}</strong>{' '}
            incendios ·{' '}
            <strong className="text-red-700">{matchedHectares.toLocaleString('es-MX')} ha</strong>
          </span>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-800 hover:text-teal-950 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restablecer</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
        {/* Zone */}
        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">
            Delimitación espacial
          </label>
          <select
            value={filters.zone}
            onChange={(e) =>
              onChangeFilters({
                ...filters,
                zone: e.target.value as FilterState['zone'],
              })
            }
            className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-700"
          >
            <option value="all">Parque + Buffer 3 km</option>
            <option value="parque">Solo Parque Nacional</option>
            <option value="buffer_3km">Solo Buffer 3 km</option>
          </select>
        </div>

        {/* Year Range */}
        <div className="grid grid-cols-2 gap-1.5">
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              Año inicial
            </label>
            <select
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
              className="w-full px-2 py-1.5 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-700"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              Año final
            </label>
            <select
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
              className="w-full px-2 py-1.5 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-700"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Season */}
        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">
            Temporada climática
          </label>
          <select
            value={filters.season}
            onChange={(e) =>
              onChangeFilters({
                ...filters,
                season: e.target.value as SeasonFilter,
              })
            }
            className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-700"
          >
            <option value="all">Todo el año (Ene–Dic)</option>
            <option value="estiaje">Estiaje crítico (Feb–May)</option>
            <option value="secas">Secas / Heladas (Nov–Ene)</option>
            <option value="lluvias">Lluvias (Jun–Oct)</option>
          </select>
        </div>

        {/* Municipality */}
        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">
            Municipio
          </label>
          <select
            value={filters.municipality}
            onChange={(e) =>
              onChangeFilters({
                ...filters,
                municipality: e.target.value,
              })
            }
            className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-700"
          >
            <option value="all">Todos ({availableMunicipalities.length})</option>
            {availableMunicipalities.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>

        {/* Probable Cause */}
        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">
            Causa probable
          </label>
          <select
            value={filters.cause}
            onChange={(e) =>
              onChangeFilters({
                ...filters,
                cause: e.target.value,
              })
            }
            className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-700"
          >
            <option value="all">Todas las causas</option>
            {availableCauses.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        {/* Minimum Hectares */}
        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">
            Superficie mínima
          </label>
          <select
            value={filters.minHectares}
            onChange={(e) =>
              onChangeFilters({
                ...filters,
                minHectares: Number(e.target.value),
              })
            }
            className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-700"
          >
            <option value={0}>Cualquiera (≥ 0 ha)</option>
            <option value={5}>≥ 5 ha</option>
            <option value={10}>≥ 10 ha</option>
            <option value={25}>≥ 25 ha</option>
            <option value={50}>≥ 50 ha</option>
            <option value={100}>≥ 100 ha</option>
          </select>
        </div>
      </div>
    </div>
  );
};
