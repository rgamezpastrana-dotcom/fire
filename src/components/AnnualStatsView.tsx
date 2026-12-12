import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowUpRight, FileDown, ImageDown, Loader2, RotateCcw } from 'lucide-react';
import {
  computeAnnualSeries,
  computeCauseBreakdown,
  computeMonthlySeries,
  computeMunicipalityBreakdown,
  computeStratumBreakdown,
  type KpiSummary,
} from '../utils/analytics';
import type { FilterState, WildfireRecord } from '../types/wildfire';
import { CompactFilterBar } from './CompactFilterBar';

interface AnnualStatsViewProps {
  incidents: WildfireRecord[];
  kpis: KpiSummary;
  filters: FilterState;
  yearBounds: [number, number];
  availableMunicipalities: string[];
  availableCauses: string[];
  onChangeFilters: (next: FilterState) => void;
  onResetFilters: () => void;
  onInspectYearOnMap: (year: number) => void;
  onExportStatsPdf: () => void;
  onExportMapPng: () => void;
  isExportingPdf: boolean;
  isExportingPng: boolean;
}

export const AnnualStatsView: React.FC<AnnualStatsViewProps> = ({
  incidents,
  kpis,
  filters,
  yearBounds,
  availableMunicipalities,
  availableCauses,
  onChangeFilters,
  onResetFilters,
  onInspectYearOnMap,
  onExportStatsPdf,
  onExportMapPng,
  isExportingPdf,
  isExportingPng,
}) => {
  const effectiveYearMin = filters.selectedYear ?? filters.yearMin;
  const effectiveYearMax = filters.selectedYear ?? filters.yearMax;

  const annualSeries = useMemo(
    () => computeAnnualSeries(incidents, effectiveYearMin, effectiveYearMax),
    [incidents, effectiveYearMin, effectiveYearMax]
  );

  const monthlySeries = useMemo(
    () => computeMonthlySeries(incidents, filters.season),
    [incidents, filters.season]
  );
  const causeBreakdown = useMemo(() => computeCauseBreakdown(incidents), [incidents]);
  const municipalityBreakdown = useMemo(
    () => computeMunicipalityBreakdown(incidents),
    [incidents]
  );
  const stratumBreakdown = useMemo(() => computeStratumBreakdown(incidents), [incidents]);

  const maxCauseCount = Math.max(1, ...causeBreakdown.map((c) => c.incendios));

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50">
      <div className="max-w-[1360px] mx-auto px-6 py-6 space-y-6">
        {/* Header & Inline Scope Filter Bar */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <p className="text-xs text-slate-500">
              Comisión Nacional Forestal (CONAFOR) · Serie {effectiveYearMin}–{effectiveYearMax}
            </p>
            <h1 className="text-2xl font-bold text-slate-950 tracking-tight mt-0.5">
              Estadísticas Anuales de Incidencia Forestal
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {filters.selectedYear !== null && (
              <button
                type="button"
                onClick={() => onChangeFilters({ ...filters, selectedYear: null })}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Ver serie completa ({yearBounds[0]}–{yearBounds[1]})</span>
              </button>
            )}

            <button
              type="button"
              onClick={onExportMapPng}
              disabled={isExportingPng}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-white hover:bg-slate-100 disabled:opacity-50 border border-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {isExportingPng ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ImageDown className="w-3.5 h-3.5 text-slate-600" />
              )}
              <span>{isExportingPng ? 'Generando PNG...' : 'Mapa PNG 300 DPI'}</span>
            </button>

            <button
              type="button"
              onClick={onExportStatsPdf}
              disabled={isExportingPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {isExportingPdf ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileDown className="w-3.5 h-3.5" />
              )}
              <span>{isExportingPdf ? 'Generando PDF...' : 'Descargar PDF'}</span>
            </button>
          </div>
        </div>

        {/* Synchronized Full Filter Criteria Bar */}
        <CompactFilterBar
          filters={filters}
          onChangeFilters={onChangeFilters}
          onResetFilters={onResetFilters}
          yearBounds={yearBounds}
          availableMunicipalities={availableMunicipalities}
          availableCauses={availableCauses}
          matchedCount={kpis.totalIncidents}
          matchedHectares={kpis.totalHectares}
        />

        {/* Empty State */}
        {incidents.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
            <h2 className="text-base font-semibold text-slate-900">
              No hay registros para la combinación de filtros actual
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Ajusta el rango de años, municipio, causa o superficie mínima para visualizar las estadísticas.
            </p>
            <button
              type="button"
              onClick={onResetFilters}
              className="mt-4 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
            >
              Restablecer filtros
            </button>
          </div>
        ) : (
          <>
            {/* 4-Column Tabular KPI Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
              <div className="p-5">
                <p className="text-xs font-medium text-slate-500">Total de incendios</p>
                <p className="font-mono text-3xl font-semibold text-slate-950 tabular-nums mt-1">
                  {kpis.totalIncidents.toLocaleString('es-MX')}
                </p>
                <p className="text-xs text-slate-500 mt-1.5 font-mono tabular-nums">
                  {kpis.parkIncidents} interior PNCP · {kpis.bufferIncidents} buffer 3 km
                </p>
              </div>

              <div className="p-5">
                <p className="text-xs font-medium text-slate-500">Superficie total afectada</p>
                <p className="font-mono text-3xl font-semibold text-red-700 tabular-nums mt-1">
                  {kpis.totalHectares.toLocaleString('es-MX')}{' '}
                  <span className="text-base font-medium text-red-700/80">ha</span>
                </p>
                <p className="text-xs text-slate-500 mt-1.5 font-mono tabular-nums">
                  {kpis.parkHectares.toLocaleString('es-MX')} ha PNCP ·{' '}
                  {kpis.bufferHectares.toLocaleString('es-MX')} ha buffer
                </p>
              </div>

              <div className="p-5">
                <p className="text-xs font-medium text-slate-500">Año de mayor incidencia</p>
                <p className="font-mono text-3xl font-semibold text-slate-950 tabular-nums mt-1">
                  {kpis.peakYear ?? '—'}
                </p>
                <p className="text-xs text-slate-500 mt-1.5 font-mono tabular-nums">
                  {kpis.peakYearCount} eventos · {kpis.peakYearHectares.toLocaleString('es-MX')} ha
                </p>
              </div>

              <div className="p-5">
                <p className="text-xs font-medium text-slate-500">Concentración en Buffer 3 km</p>
                <p className="font-mono text-3xl font-semibold text-amber-700 tabular-nums mt-1">
                  {kpis.bufferSharePct}%
                </p>
                <p className="text-xs text-slate-500 mt-1.5 font-mono tabular-nums">
                  vs {kpis.parkSharePct}% dentro de la poligonal · Prom. {kpis.avgHectaresPerFire} ha
                </p>
              </div>
            </div>

            {/* Primary Full-Width Chart: Annual Evolution */}
            <section className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-base font-bold text-slate-950">
                    Evolución Anual de Incendios y Superficie Afectada
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Comparativa anual entre el interior del Parque Nacional Cofre de Perote y el buffer externo de 3 km. Haz clic en un año para inspeccionarlo en el mapa.
                  </p>
                </div>
                {kpis.peakYear && (
                  <button
                    type="button"
                    onClick={() => onInspectYearOnMap(kpis.peakYear!)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-teal-800 hover:text-teal-950 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Ver año pico ({kpis.peakYear}) en mapa</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="h-[320px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={annualSeries}
                    margin={{ top: 10, right: 16, left: 0, bottom: 4 }}
                    onClick={(state) => {
                      const yr = state?.activeLabel ? Number(state.activeLabel) : NaN;
                      if (Number.isFinite(yr)) {
                        onInspectYearOnMap(yr);
                      }
                    }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="anio"
                      tick={{ fontSize: 12, fill: '#475569', fontFamily: 'IBM Plex Mono' }}
                      axisLine={{ stroke: '#CBD5E1' }}
                      tickLine={false}
                    />
                    <YAxis
                      yAxisId="left"
                      tick={{ fontSize: 11, fill: '#475569', fontFamily: 'IBM Plex Mono' }}
                      axisLine={false}
                      tickLine={false}
                      label={{
                        value: 'Incendios',
                        angle: -90,
                        position: 'insideLeft',
                        style: { fontSize: 11, fill: '#64748B' },
                      }}
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      tick={{ fontSize: 11, fill: '#B91C1C', fontFamily: 'IBM Plex Mono' }}
                      axisLine={false}
                      tickLine={false}
                      label={{
                        value: 'Hectáreas (ha)',
                        angle: 90,
                        position: 'insideRight',
                        style: { fontSize: 11, fill: '#B91C1C' },
                      }}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#CBD5E1',
                        borderRadius: '8px',
                        fontSize: '12px',
                        boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
                      }}
                      formatter={(value, name) => {
                        const label = String(name ?? '');
                        const num = Number(value ?? 0);
                        if (label === 'Superficie afectada (ha)') {
                          return [`${num.toLocaleString('es-MX')} ha`, label];
                        }
                        return [num, label];
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                    <Bar
                      yAxisId="left"
                      dataKey="parqueCount"
                      stackId="fires"
                      name="Interior PNCP"
                      fill="#0F766E"
                      radius={[0, 0, 0, 0]}
                      maxBarSize={34}
                      cursor="pointer"
                    />
                    <Bar
                      yAxisId="left"
                      dataKey="bufferCount"
                      stackId="fires"
                      name="Buffer 3 km"
                      fill="#D97706"
                      radius={[3, 3, 0, 0]}
                      maxBarSize={34}
                      cursor="pointer"
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="totalHa"
                      name="Superficie afectada (ha)"
                      stroke="#B91C1C"
                      strokeWidth={2.5}
                      dot={{ r: 3.5, fill: '#B91C1C', strokeWidth: 0 }}
                      activeDot={{ r: 5.5 }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* Secondary Row: Monthly Seasonality + CONAFOR Causes */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Monthly Seasonality */}
              <section className="bg-white border border-slate-200 rounded-xl p-5">
                <h2 className="text-base font-bold text-slate-950">
                  Estacionalidad Mensual (
                  {filters.season === 'estiaje'
                    ? 'Feb–May · Estiaje crítico'
                    : filters.season === 'secas'
                      ? 'Nov–Ene · Secas'
                      : filters.season === 'lluvias'
                        ? 'Jun–Oct · Lluvias'
                        : 'Ene–Dic'}
                  )
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 mb-4">
                  Distribución acumulada de incendios por mes. Las barras en rojo marcan la ventana crítica de estiaje (febrero–mayo).
                </p>

                <div className="h-[260px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={monthlySeries} margin={{ top: 8, right: 10, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis
                        dataKey="mes"
                        tick={{ fontSize: 11, fill: '#475569' }}
                        axisLine={{ stroke: '#CBD5E1' }}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 11, fill: '#475569', fontFamily: 'IBM Plex Mono' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#FFFFFF',
                          borderColor: '#CBD5E1',
                          borderRadius: '8px',
                          fontSize: '12px',
                        }}
                        formatter={(value, name) => {
                          const num = Number(value ?? 0);
                          return String(name) === 'hectareas'
                            ? [`${num.toLocaleString('es-MX')} ha`, 'Superficie']
                            : [num, 'Incendios'];
                        }}
                      />
                      <Bar dataKey="incendios" name="Incendios" radius={[3, 3, 0, 0]} maxBarSize={28}>
                        {monthlySeries.map((entry) => (
                          <Cell
                            key={entry.mes}
                            fill={
                              entry.temporada === 'Estiaje crítico'
                                ? '#DC2626'
                                : entry.temporada === 'Secas'
                                  ? '#D97706'
                                  : '#64748B'
                            }
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>

              {/* Causes Breakdown */}
              <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
                <h2 className="text-base font-bold text-slate-950">
                  Causas Probables (Catálogo CONAFOR)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 mb-4">
                  Clasificación de origen de los siniestros con conteo de eventos y superficie acumulada afectada.
                </p>

                <div className="space-y-3 flex-1">
                  {causeBreakdown.map((row) => (
                    <div key={row.causa} className="space-y-1">
                      <div className="flex items-baseline justify-between gap-2 text-xs">
                        <span className="font-medium text-slate-800 truncate">{row.causa}</span>
                        <span className="font-mono text-slate-600 tabular-nums shrink-0">
                          {row.incendios} ({row.porcentaje}%) ·{' '}
                          <span className="text-slate-900 font-medium">
                            {row.hectareas.toLocaleString('es-MX')} ha
                          </span>
                        </span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-slate-800 rounded-full transition-all duration-300"
                          style={{ width: `${(row.incendios / maxCauseCount) * 100}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            {/* Third Row: Municipality Comparison + Vegetation Stratum Impact */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* By Municipality */}
              <section className="bg-white border border-slate-200 rounded-xl p-5">
                <h2 className="text-base font-bold text-slate-950">
                  Incidencia por Municipio y Zona de Estudio
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 mb-4">
                  Distribución municipal de incendios dentro del Parque Nacional versus la franja de amortiguamiento de 3 km.
                </p>

                <div className="h-[260px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={municipalityBreakdown}
                      layout="vertical"
                      margin={{ top: 4, right: 16, left: 10, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                      <XAxis
                        type="number"
                        tick={{ fontSize: 11, fill: '#475569', fontFamily: 'IBM Plex Mono' }}
                        axisLine={{ stroke: '#CBD5E1' }}
                        tickLine={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="municipio"
                        width={136}
                        tick={{ fontSize: 11, fill: '#1E293B' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#FFFFFF',
                          borderColor: '#CBD5E1',
                          borderRadius: '8px',
                          fontSize: '12px',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Bar
                        dataKey="parqueCount"
                        stackId="m"
                        name="Interior PNCP"
                        fill="#0F766E"
                        barSize={18}
                      />
                      <Bar
                        dataKey="bufferCount"
                        stackId="m"
                        name="Buffer 3 km"
                        fill="#D97706"
                        radius={[0, 3, 3, 0]}
                        barSize={18}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>

              {/* Vegetation Stratum Damage */}
              <section className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-950">
                    Superficie Afectada por Estrato de Vegetación
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5 mb-4">
                    Desglose ecológico CONAFOR entre estrato herbáceo/pastizal, arbustivo, renuevo y arbolado adulto.
                  </p>

                  {/* Stacked proportional bar */}
                  <div className="h-4 w-full rounded-md overflow-hidden flex bg-slate-100 mb-5">
                    {stratumBreakdown.map((item) => (
                      <div
                        key={item.estrato}
                        style={{
                          width: `${item.porcentaje}%`,
                          backgroundColor: item.color,
                        }}
                        title={`${item.estrato}: ${item.hectareas} ha (${item.porcentaje}%)`}
                      />
                    ))}
                  </div>

                  <div className="divide-y divide-slate-100">
                    {stratumBreakdown.map((item) => (
                      <div
                        key={item.estrato}
                        className="py-2.5 flex items-center justify-between text-xs"
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className="w-2.5 h-2.5 rounded-xs shrink-0"
                            style={{ backgroundColor: item.color }}
                          />
                          <span className="font-medium text-slate-800">{item.estrato}</span>
                        </div>
                        <div className="font-mono tabular-nums text-right">
                          <span className="font-semibold text-slate-950">
                            {item.hectareas.toLocaleString('es-MX')} ha
                          </span>
                          <span className="text-slate-500 ml-2 w-12 inline-block">
                            {item.porcentaje}%
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <p className="text-[11px] text-slate-500 pt-3 mt-3 border-t border-slate-100">
                  Total de combatientes movilizados en el periodo filtrado:{' '}
                  <span className="font-mono font-semibold text-slate-800 tabular-nums">
                    {kpis.totalBrigadistas.toLocaleString('es-MX')}
                  </span>{' '}
                  elementos (CONAFOR, CONANP, SEDEMA y brigadas comunitarias).
                </p>
              </section>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
