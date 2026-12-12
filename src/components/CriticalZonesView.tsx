import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { FileDown, ImageDown, Loader2, MapPin } from 'lucide-react';
import { RISK_COLORS } from '../data/cofrePeroteGeo';
import {
  computeCriticalSectors,
  computeDistanceGradient,
  type KpiSummary,
} from '../utils/analytics';
import type { FilterState, RiskHexCell, WildfireRecord } from '../types/wildfire';
import { CompactFilterBar } from './CompactFilterBar';

interface CriticalZonesViewProps {
  incidents: WildfireRecord[];
  riskCells: RiskHexCell[];
  kpis: KpiSummary;
  filters: FilterState;
  yearBounds: [number, number];
  availableMunicipalities: string[];
  availableCauses: string[];
  onChangeFilters: (next: FilterState) => void;
  onResetFilters: () => void;
  onFocusLocation: (lat: number, lng: number, zoom?: number) => void;
  onExportStatsPdf: () => void;
  onExportMapPng: () => void;
  isExportingPdf: boolean;
  isExportingPng: boolean;
}

export const CriticalZonesView: React.FC<CriticalZonesViewProps> = ({
  incidents,
  riskCells,
  kpis,
  filters,
  yearBounds,
  availableMunicipalities,
  availableCauses,
  onChangeFilters,
  onResetFilters,
  onFocusLocation,
  onExportStatsPdf,
  onExportMapPng,
  isExportingPdf,
  isExportingPng,
}) => {
  const sectors = useMemo(() => {
    const all = computeCriticalSectors(incidents);
    const active = all.filter((s) => s.fireCount > 0);
    return active.length > 0 ? active : all;
  }, [incidents]);
  const distanceGradient = useMemo(
    () => computeDistanceGradient(incidents, filters.zone),
    [incidents, filters.zone]
  );

  const topHexCells = useMemo(
    () =>
      [...riskCells]
        .sort((a, b) => b.riskScore - a.riskScore || b.totalHectares - a.totalHectares)
        .slice(0, 8),
    [riskCells]
  );

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50">
      <div className="max-w-[1360px] mx-auto px-6 py-6 space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <p className="text-xs text-slate-500">
              Análisis de densidad espacial (KDE) y efecto de borde respecto a la poligonal oficial
            </p>
            <h1 className="text-2xl font-bold text-slate-950 tracking-tight mt-0.5">
              Zonas Críticas y Corredores de Mayor Riesgo
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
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

        {incidents.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
            <h2 className="text-base font-semibold text-slate-900">
              No hay zonas críticas para la combinación de filtros actual
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Ajusta la delimitación espacial, el rango de años, municipio, causa o superficie mínima para visualizar el análisis de riesgo.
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
        {/* Distance-from-Boundary Gradient (Edge Effect Analysis) */}
        <section className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="mb-4">
            <h2 className="text-base font-bold text-slate-950">
              Gradiente de Incidencia respecto a la Poligonal (Efecto de Borde 0–3 km)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Distribución de incendios según la distancia geodésica al límite del Parque Nacional Cofre de Perote. Permite identificar dónde se concentra la ignición en la interfaz agroforestal.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-center">
            <div className="lg:col-span-2 h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={distanceGradient} margin={{ top: 8, right: 16, left: -12, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="band"
                    tick={{ fontSize: 11, fill: '#334155' }}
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
                    formatter={(val, name) => {
                      const num = Number(val ?? 0);
                      return String(name) === 'hectareas'
                        ? [`${num.toLocaleString('es-MX')} ha`, 'Superficie']
                        : [num, 'Incendios'];
                    }}
                  />
                  <Bar dataKey="incendios" name="Incendios" radius={[3, 3, 0, 0]} maxBarSize={48}>
                    {distanceGradient.map((entry) => (
                      <Cell
                        key={entry.band}
                        fill={entry.zona === 'Parque Nacional' ? '#0F766E' : '#D97706'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="divide-y divide-slate-100 text-xs">
              {distanceGradient.map((band) => (
                <div key={band.band} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <p className="font-medium text-slate-800">{band.band}</p>
                    <p className="text-[11px] text-slate-500">{band.zona}</p>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <p className="font-semibold text-slate-950">{band.incendios} eventos</p>
                    <p className="text-[11px] text-slate-500">
                      {band.hectareas.toLocaleString('es-MX')} ha
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Ranked Priority Corridors */}
        <section className="space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 className="text-base font-bold text-slate-950">
              Sectores Prioritarios de Manejo del Fuego
            </h2>
            <span className="text-xs text-slate-500">
              Ordenados por índice compuesto de frecuencia y hectáreas afectadas
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {sectors.map((sec, idx) => {
              const riskPalette = RISK_COLORS[sec.riskLevel];
              return (
                <article
                  key={sec.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs text-slate-500">
                          0{idx + 1}. {sec.municipality} · {sec.elevationRange}
                        </p>
                        <h3 className="text-base font-bold text-slate-950 mt-0.5 leading-snug">
                          {sec.name}
                        </h3>
                      </div>
                      <div className="text-right shrink-0">
                        <span
                          className="font-mono text-sm font-semibold tabular-nums block"
                          style={{ color: riskPalette.text }}
                        >
                          Riesgo {sec.riskLevel}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                          Índice {sec.riskScore}/100
                        </span>
                      </div>
                    </div>

                    <p className="text-xs text-slate-600 mt-2">
                      {sec.zoneLabel} · {sec.ecosystem}
                    </p>

                    <div className="grid grid-cols-3 gap-3 mt-4 pt-3.5 border-t border-slate-100 text-xs">
                      <div>
                        <span className="text-[11px] text-slate-500 block">Incendios</span>
                        <span className="font-mono text-base font-semibold text-slate-950 tabular-nums">
                          {sec.fireCount}
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] text-slate-500 block">Afectación</span>
                        <span className="font-mono text-base font-semibold text-red-700 tabular-nums">
                          {sec.totalHectares.toLocaleString('es-MX')} ha
                        </span>
                      </div>
                      <div>
                        <span className="text-[11px] text-slate-500 block">Mes pico</span>
                        <span className="font-mono text-base font-semibold text-slate-950">
                          {sec.peakMonth}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
                    <span className="text-xs text-slate-600 truncate">
                      Causa principal:{' '}
                      <strong className="font-medium text-slate-900">{sec.dominantCause}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => onFocusLocation(sec.center.lat, sec.center.lng, 13.4)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <MapPin className="w-3.5 h-3.5 text-teal-700" />
                      <span>Ver en mapa</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Top KDE Hexagonal Cells Table */}
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-base font-bold text-slate-950">
              Celdas Hexagonales con Mayor Densidad de Riesgo (Malla KDE 0.85 km)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Focos espaciales de máxima concentración histórica para planeación de brechas cortafuego y vigilancia preventiva.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-medium">
                  <th className="py-2.5 px-4">Referencia / Paraje cercano</th>
                  <th className="py-2.5 px-4">Zona</th>
                  <th className="py-2.5 px-4">Nivel de riesgo</th>
                  <th className="py-2.5 px-4 text-right">Índice KDE</th>
                  <th className="py-2.5 px-4 text-right">Incendios</th>
                  <th className="py-2.5 px-4 text-right">Hectáreas</th>
                  <th className="py-2.5 px-4">Causa predominante</th>
                  <th className="py-2.5 px-4 text-right">Coordenadas</th>
                  <th className="py-2.5 px-4 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {topHexCells.map((cell) => (
                  <tr key={cell.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-2.5 px-4 font-medium text-slate-900">
                      {cell.nearestParaje}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">
                      {cell.zone === 'parque' ? 'Parque Nacional' : 'Buffer 3 km'}
                    </td>
                    <td
                      className="py-2.5 px-4 font-semibold"
                      style={{ color: RISK_COLORS[cell.riskLevel].text }}
                    >
                      {cell.riskLevel}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                      {cell.riskScore}/100
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-800">
                      {cell.fireCount}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-red-700 font-medium">
                      {cell.totalHectares.toLocaleString('es-MX')} ha
                    </td>
                    <td className="py-2.5 px-4 text-slate-700">{cell.dominantCause}</td>
                    <td className="py-2.5 px-4 text-right font-mono text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                      {cell.center.lat.toFixed(4)}, {cell.center.lng.toFixed(4)}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => onFocusLocation(cell.center.lat, cell.center.lng, 14)}
                        className="text-teal-800 hover:text-teal-950 font-medium cursor-pointer whitespace-nowrap"
                      >
                        Ubicar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
          </>
        )}
      </div>
    </div>
  );
};
