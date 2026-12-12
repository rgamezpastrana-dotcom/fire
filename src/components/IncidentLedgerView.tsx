import React, { useMemo, useState } from 'react';
import { ArrowUpDown, Download, MapPin, Search } from 'lucide-react';
import { exportIncidentsToCsv } from '../data/conaforDataset';
import type { FilterState, WildfireRecord } from '../types/wildfire';
import { buildFilterFilenameSlug, type KpiSummary } from '../utils/analytics';
import { CompactFilterBar } from './CompactFilterBar';

interface IncidentLedgerViewProps {
  incidents: WildfireRecord[];
  kpis: KpiSummary;
  filters: FilterState;
  yearBounds: [number, number];
  availableMunicipalities: string[];
  availableCauses: string[];
  onChangeFilters: (next: FilterState) => void;
  onResetFilters: () => void;
  onLocateIncident: (incident: WildfireRecord) => void;
}

type SortField = 'fechaInicio' | 'hectareasTotal' | 'distanciaPoligonalKm' | 'duracionHoras' | 'municipio';

export const IncidentLedgerView: React.FC<IncidentLedgerViewProps> = ({
  incidents,
  kpis,
  filters,
  yearBounds,
  availableMunicipalities,
  availableCauses,
  onChangeFilters,
  onResetFilters,
  onLocateIncident,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<SortField>('fechaInicio');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('desc');
    }
  };

  const displayed = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? incidents.filter(
          (r) =>
            r.paraje.toLowerCase().includes(q) ||
            r.municipio.toLowerCase().includes(q) ||
            r.causa.toLowerCase().includes(q) ||
            r.clave.toLowerCase().includes(q) ||
            String(r.anio).includes(q)
        )
      : incidents;

    return [...filtered].sort((a, b) => {
      const mul = sortDir === 'asc' ? 1 : -1;
      if (sortField === 'fechaInicio') return a.fechaInicio.localeCompare(b.fechaInicio) * mul;
      if (sortField === 'municipio') return a.municipio.localeCompare(b.municipio) * mul;
      return (a[sortField] - b[sortField]) * mul;
    });
  }, [incidents, searchQuery, sortField, sortDir]);

  const handleDownloadCsv = () => {
    const csv = exportIncidentsToCsv(displayed);
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const filterSlug = buildFilterFilenameSlug(filters);
    link.href = url;
    link.download = `conafor_cofre_perote_${filterSlug}_${displayed.length}_eventos.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50">
      <div className="max-w-[1360px] mx-auto px-6 py-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <p className="text-xs text-slate-500">
              Catálogo georreferenciado de incidentes · Clasificación automática poligonal PNCP / Buffer 3 km
            </p>
            <h1 className="text-2xl font-bold text-slate-950 tracking-tight mt-0.5">
              Registro Histórico CONAFOR
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar paraje, folio, municipio o causa..."
                className="w-64 sm:w-72 pl-9 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-700"
              />
            </div>

            <button
              type="button"
              onClick={handleDownloadCsv}
              disabled={displayed.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar CSV ({displayed.length})</span>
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

        {/* High-Density Data Ledger */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-medium">
                  <th className="py-2.5 px-4 whitespace-nowrap">Clave</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('fechaInicio')}
                      className="inline-flex items-center gap-1 hover:text-slate-950 cursor-pointer"
                    >
                      <span>Fecha inicio</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-4">Paraje / Predio</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('municipio')}
                      className="inline-flex items-center gap-1 hover:text-slate-950 cursor-pointer"
                    >
                      <span>Municipio</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Zona</th>
                  <th className="py-2.5 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('distanciaPoligonalKm')}
                      className="inline-flex items-center gap-1 hover:text-slate-950 cursor-pointer"
                    >
                      <span>Dist. límite</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-4">Causa probable</th>
                  <th className="py-2.5 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('hectareasTotal')}
                      className="inline-flex items-center gap-1 hover:text-slate-950 cursor-pointer"
                    >
                      <span>Superficie</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('duracionHoras')}
                      className="inline-flex items-center gap-1 hover:text-slate-950 cursor-pointer"
                    >
                      <span>Duración</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 px-4 text-right whitespace-nowrap">Mapa</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {displayed.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-10 text-center text-slate-500">
                      No se encontraron incendios que coincidan con la búsqueda actual.
                    </td>
                  </tr>
                ) : (
                  displayed.map((inc) => (
                    <tr
                      key={inc.id}
                      className="hover:bg-slate-50 transition-colors"
                    >
                      <td className="py-2.5 px-4 font-mono text-[11px] text-slate-600 tabular-nums whitespace-nowrap">
                        {inc.clave}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-slate-800 tabular-nums whitespace-nowrap">
                        {inc.fechaInicio}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-slate-950 max-w-[230px] truncate" title={inc.paraje}>
                        {inc.paraje}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700 whitespace-nowrap">
                        {inc.municipio}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <span
                          className={
                            inc.zona === 'parque'
                              ? 'font-medium text-teal-800'
                              : 'font-medium text-amber-800'
                          }
                        >
                          {inc.zona === 'parque' ? 'Parque Nacional' : 'Buffer 3 km'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">
                        {inc.distanciaPoligonalKm <= 0
                          ? `${Math.abs(inc.distanciaPoligonalKm).toFixed(2)} km int.`
                          : `+${inc.distanciaPoligonalKm.toFixed(2)} km`}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700 whitespace-nowrap">
                        {inc.causa}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap text-red-700">
                        {inc.hectareasTotal.toLocaleString('es-MX')} ha
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-slate-600 tabular-nums whitespace-nowrap">
                        {inc.duracionHoras} h
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onLocateIncident(inc)}
                          className="inline-flex items-center gap-1 text-teal-800 hover:text-teal-950 font-medium cursor-pointer"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          <span>Ubicar</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
