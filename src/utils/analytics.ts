import { getRiskLevelFromScore } from '../data/cofrePeroteGeo';
import { MONTH_LABELS_SHORT } from '../data/conaforDataset';
import type {
  CriticalSectorSummary,
  FilterState,
  SeasonFilter,
  WildfireRecord,
} from '../types/wildfire';

export function buildFilterFilenameSlug(filters: FilterState): string {
  const parts: string[] = [];
  parts.push(
    filters.selectedYear !== null
      ? String(filters.selectedYear)
      : `${filters.yearMin}_${filters.yearMax}`
  );
  if (filters.zone === 'parque') parts.push('pncp');
  else if (filters.zone === 'buffer_3km') parts.push('buffer3km');
  if (filters.season !== 'all') parts.push(filters.season);
  if (filters.municipality !== 'all') {
    parts.push(
      filters.municipality
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '')
    );
  }
  if (filters.cause !== 'all') {
    parts.push(
      filters.cause
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .slice(0, 22)
        .replace(/^_|_$/g, '')
    );
  }
  if (filters.minHectares > 0) parts.push(`min${filters.minHectares}ha`);
  return parts.join('_');
}

export function filterWildfires(
  records: WildfireRecord[],
  filters: FilterState
): WildfireRecord[] {
  const safeMinYear = Math.min(filters.yearMin, filters.yearMax);
  const safeMaxYear = Math.max(filters.yearMin, filters.yearMax);
  return records.filter((r) => {
    if (filters.selectedYear !== null) {
      if (r.anio !== filters.selectedYear) return false;
    } else {
      if (r.anio < safeMinYear || r.anio > safeMaxYear) return false;
    }

    if (filters.zone !== 'all' && r.zona !== filters.zone) return false;
    if (filters.municipality !== 'all' && r.municipio !== filters.municipality) return false;
    if (filters.cause !== 'all' && r.causa !== filters.cause) return false;

    if (filters.season === 'estiaje' && (r.mes < 2 || r.mes > 5)) return false;
    if (filters.season === 'secas' && !(r.mes === 11 || r.mes === 12 || r.mes === 1)) {
      return false;
    }
    if (filters.season === 'lluvias' && (r.mes < 6 || r.mes > 10)) return false;

    if (r.hectareasTotal < filters.minHectares) return false;
    return true;
  });
}

export interface KpiSummary {
  totalIncidents: number;
  parkIncidents: number;
  bufferIncidents: number;
  parkSharePct: number;
  bufferSharePct: number;
  totalHectares: number;
  parkHectares: number;
  bufferHectares: number;
  avgHectaresPerFire: number;
  peakYear: number | null;
  peakYearCount: number;
  peakYearHectares: number;
  totalBrigadistas: number;
}

export function computeKpis(records: WildfireRecord[]): KpiSummary {
  let parkIncidents = 0;
  let bufferIncidents = 0;
  let parkHectares = 0;
  let bufferHectares = 0;
  let totalBrigadistas = 0;
  const yearCounts: Record<number, { count: number; ha: number }> = {};

  for (const r of records) {
    if (r.zona === 'parque') {
      parkIncidents++;
      parkHectares += r.hectareasTotal;
    } else {
      bufferIncidents++;
      bufferHectares += r.hectareasTotal;
    }
    totalBrigadistas += r.brigadistas;
    if (!yearCounts[r.anio]) {
      yearCounts[r.anio] = { count: 0, ha: 0 };
    }
    yearCounts[r.anio].count++;
    yearCounts[r.anio].ha += r.hectareasTotal;
  }

  const totalIncidents = records.length;
  const totalHectares = parkHectares + bufferHectares;

  let peakYear: number | null = null;
  let peakYearCount = 0;
  let peakYearHectares = 0;
  for (const [yrStr, val] of Object.entries(yearCounts)) {
    const yr = Number(yrStr);
    if (val.count > peakYearCount || (val.count === peakYearCount && val.ha > peakYearHectares)) {
      peakYear = yr;
      peakYearCount = val.count;
      peakYearHectares = val.ha;
    }
  }

  const bufferSharePct = totalIncidents
    ? Math.round((bufferIncidents / totalIncidents) * 100)
    : 0;
  const parkSharePct = totalIncidents ? 100 - bufferSharePct : 0;

  return {
    totalIncidents,
    parkIncidents,
    bufferIncidents,
    parkSharePct,
    bufferSharePct,
    totalHectares: Number(totalHectares.toFixed(1)),
    parkHectares: Number(parkHectares.toFixed(1)),
    bufferHectares: Number(bufferHectares.toFixed(1)),
    avgHectaresPerFire: totalIncidents ? Number((totalHectares / totalIncidents).toFixed(1)) : 0,
    peakYear,
    peakYearCount,
    peakYearHectares: Number(peakYearHectares.toFixed(1)),
    totalBrigadistas,
  };
}

export interface AnnualStatPoint {
  anio: number;
  parqueCount: number;
  bufferCount: number;
  totalCount: number;
  parqueHa: number;
  bufferHa: number;
  totalHa: number;
}

export function computeAnnualSeries(
  records: WildfireRecord[],
  yearMin: number,
  yearMax: number
): AnnualStatPoint[] {
  const buckets: Record<number, AnnualStatPoint> = {};
  for (let y = yearMin; y <= yearMax; y++) {
    buckets[y] = {
      anio: y,
      parqueCount: 0,
      bufferCount: 0,
      totalCount: 0,
      parqueHa: 0,
      bufferHa: 0,
      totalHa: 0,
    };
  }

  for (const r of records) {
    if (!buckets[r.anio]) {
      buckets[r.anio] = {
        anio: r.anio,
        parqueCount: 0,
        bufferCount: 0,
        totalCount: 0,
        parqueHa: 0,
        bufferHa: 0,
        totalHa: 0,
      };
    }
    const b = buckets[r.anio];
    b.totalCount++;
    b.totalHa += r.hectareasTotal;
    if (r.zona === 'parque') {
      b.parqueCount++;
      b.parqueHa += r.hectareasTotal;
    } else {
      b.bufferCount++;
      b.bufferHa += r.hectareasTotal;
    }
  }

  return Object.values(buckets)
    .sort((a, b) => a.anio - b.anio)
    .map((b) => ({
      ...b,
      parqueHa: Number(b.parqueHa.toFixed(1)),
      bufferHa: Number(b.bufferHa.toFixed(1)),
      totalHa: Number(b.totalHa.toFixed(1)),
    }));
}

export interface MonthlyStatPoint {
  mesIndex: number;
  mes: string;
  incendios: number;
  hectareas: number;
  temporada: 'Estiaje crítico' | 'Secas' | 'Lluvias';
}

export function computeMonthlySeries(
  records: WildfireRecord[],
  seasonFilter: SeasonFilter = 'all'
): MonthlyStatPoint[] {
  const months: MonthlyStatPoint[] = MONTH_LABELS_SHORT.map((label, idx) => {
    const m = idx + 1;
    const temporada =
      m >= 2 && m <= 5 ? 'Estiaje crítico' : m >= 6 && m <= 10 ? 'Lluvias' : 'Secas';
    return {
      mesIndex: m,
      mes: label,
      incendios: 0,
      hectareas: 0,
      temporada,
    };
  });

  for (const r of records) {
    const bucket = months[r.mes - 1];
    if (!bucket) continue;
    bucket.incendios++;
    bucket.hectareas += r.hectareasTotal;
  }

  const formatted = months.map((m) => ({
    ...m,
    hectareas: Number(m.hectareas.toFixed(1)),
  }));

  if (seasonFilter === 'estiaje') {
    return formatted.filter((m) => m.mesIndex >= 2 && m.mesIndex <= 5);
  }
  if (seasonFilter === 'secas') {
    return [formatted[10], formatted[11], formatted[0]];
  }
  if (seasonFilter === 'lluvias') {
    return formatted.filter((m) => m.mesIndex >= 6 && m.mesIndex <= 10);
  }
  return formatted;
}

export interface CauseStatPoint {
  causa: string;
  incendios: number;
  hectareas: number;
  porcentaje: number;
}

export function computeCauseBreakdown(records: WildfireRecord[]): CauseStatPoint[] {
  const tally: Record<string, { count: number; ha: number }> = {};
  for (const r of records) {
    if (!tally[r.causa]) tally[r.causa] = { count: 0, ha: 0 };
    tally[r.causa].count++;
    tally[r.causa].ha += r.hectareasTotal;
  }
  const total = records.length || 1;
  return Object.entries(tally)
    .map(([causa, val]) => ({
      causa,
      incendios: val.count,
      hectareas: Number(val.ha.toFixed(1)),
      porcentaje: Number(((val.count / total) * 100).toFixed(1)),
    }))
    .sort((a, b) => b.incendios - a.incendios);
}

export interface MunicipalityStatPoint {
  municipio: string;
  parqueCount: number;
  bufferCount: number;
  totalCount: number;
  totalHa: number;
}

export function computeMunicipalityBreakdown(records: WildfireRecord[]): MunicipalityStatPoint[] {
  const tally: Record<string, MunicipalityStatPoint> = {};
  for (const r of records) {
    if (!tally[r.municipio]) {
      tally[r.municipio] = {
        municipio: r.municipio,
        parqueCount: 0,
        bufferCount: 0,
        totalCount: 0,
        totalHa: 0,
      };
    }
    const row = tally[r.municipio];
    row.totalCount++;
    row.totalHa += r.hectareasTotal;
    if (r.zona === 'parque') row.parqueCount++;
    else row.bufferCount++;
  }
  return Object.values(tally)
    .map((m) => ({ ...m, totalHa: Number(m.totalHa.toFixed(1)) }))
    .sort((a, b) => b.totalCount - a.totalCount);
}

export interface StratumBreakdownPoint {
  estrato: string;
  hectareas: number;
  porcentaje: number;
  color: string;
}

export function computeStratumBreakdown(records: WildfireRecord[]): StratumBreakdownPoint[] {
  let adulto = 0;
  let renuevo = 0;
  let arbustivo = 0;
  let herbaceo = 0;

  for (const r of records) {
    adulto += r.hectareasArboladoAdulto;
    renuevo += r.hectareasRenuevo;
    arbustivo += r.hectareasArbustivo;
    herbaceo += r.hectareasHerbaceo;
  }

  const total = adulto + renuevo + arbustivo + herbaceo || 1;
  return [
    {
      estrato: 'Herbáceo / Pastizal',
      hectareas: Number(herbaceo.toFixed(1)),
      porcentaje: Number(((herbaceo / total) * 100).toFixed(1)),
      color: '#D97706',
    },
    {
      estrato: 'Arbustivo / Matorral',
      hectareas: Number(arbustivo.toFixed(1)),
      porcentaje: Number(((arbustivo / total) * 100).toFixed(1)),
      color: '#EA580C',
    },
    {
      estrato: 'Renuevo forestal',
      hectareas: Number(renuevo.toFixed(1)),
      porcentaje: Number(((renuevo / total) * 100).toFixed(1)),
      color: '#DC2626',
    },
    {
      estrato: 'Arbolado adulto',
      hectareas: Number(adulto.toFixed(1)),
      porcentaje: Number(((adulto / total) * 100).toFixed(1)),
      color: '#991B1B',
    },
  ];
}

export interface DistanceBandStat {
  band: string;
  zona: 'Parque Nacional' | 'Buffer 3 km';
  incendios: number;
  hectareas: number;
}

export function computeDistanceGradient(
  records: WildfireRecord[],
  zoneFilter: FilterState['zone'] = 'all'
): DistanceBandStat[] {
  const bands: DistanceBandStat[] = [
    { band: 'Interior (> 1.5 km)', zona: 'Parque Nacional', incendios: 0, hectareas: 0 },
    { band: 'Borde interior (0–1.5 km)', zona: 'Parque Nacional', incendios: 0, hectareas: 0 },
    { band: 'Buffer cercano (0–1 km)', zona: 'Buffer 3 km', incendios: 0, hectareas: 0 },
    { band: 'Buffer medio (1–2 km)', zona: 'Buffer 3 km', incendios: 0, hectareas: 0 },
    { band: 'Buffer externo (2–3 km)', zona: 'Buffer 3 km', incendios: 0, hectareas: 0 },
  ];

  for (const r of records) {
    const d = r.distanciaPoligonalKm;
    let idx = 2;
    if (r.zona === 'parque') {
      idx = Math.abs(d) > 1.5 ? 0 : 1;
    } else if (d <= 1.0) {
      idx = 2;
    } else if (d <= 2.0) {
      idx = 3;
    } else {
      idx = 4;
    }
    bands[idx].incendios++;
    bands[idx].hectareas += r.hectareasTotal;
  }

  const formatted = bands.map((b) => ({ ...b, hectareas: Number(b.hectareas.toFixed(1)) }));
  if (zoneFilter === 'parque') {
    return formatted.filter((b) => b.zona === 'Parque Nacional');
  }
  if (zoneFilter === 'buffer_3km') {
    return formatted.filter((b) => b.zona === 'Buffer 3 km');
  }
  return formatted;
}

interface SectorDefinition {
  id: string;
  name: string;
  municipality: string;
  zoneLabel: string;
  center: { lat: number; lng: number };
  radiusKm: number;
  elevationRange: string;
  ecosystem: string;
}

const SECTOR_DEFINITIONS: SectorDefinition[] = [
  {
    id: 'sec-escobillo-conejo',
    name: 'Ladera Noroeste · El Escobillo – El Conejo',
    municipality: 'Perote',
    zoneLabel: 'Interior PNCP y frontera oeste',
    center: { lat: 19.524, lng: -97.186 },
    radiusKm: 3.4,
    elevationRange: '3,030 – 3,680 msnm',
    ecosystem: 'Bosque de Pinus hartwegii y pastizal alpino',
  },
  {
    id: 'sec-tembladeras',
    name: 'Corredor Oriental · Tembladeras – Ingenio El Rosario',
    municipality: 'Xico',
    zoneLabel: 'Frontera poligonal este y buffer 0–2.5 km',
    center: { lat: 19.506, lng: -97.108 },
    radiusKm: 3.2,
    elevationRange: '2,810 – 3,450 msnm',
    ecosystem: 'Bosque de oyamel (Abies religiosa) y pino',
  },
  {
    id: 'sec-ayahualulco',
    name: 'Sector Suroeste · Los Altos – Ejido Ayahualulco',
    municipality: 'Ayahualulco',
    zoneLabel: 'Buffer 3 km agrícola-pecuario y límite sur',
    center: { lat: 19.442, lng: -97.176 },
    radiusKm: 3.3,
    elevationRange: '2,780 – 3,310 msnm',
    ecosystem: 'Bosque de pino-encino e interfaz agrícola',
  },
  {
    id: 'sec-pescados-vigas',
    name: 'Franja Norte · Los Pescados – Las Lajas',
    municipality: 'Perote / Las Vigas de Ramírez',
    zoneLabel: 'Borde norte (cota 3,000 m) y buffer 3 km',
    center: { lat: 19.568, lng: -97.145 },
    radiusKm: 3.3,
    elevationRange: '2,540 – 3,150 msnm',
    ecosystem: 'Bosque de pino-encino perturbado',
  },
  {
    id: 'sec-ixhuacan',
    name: 'Vertiente Sureste · Ixhuacán – Monte Grande',
    municipality: 'Ixhuacán de los Reyes',
    zoneLabel: 'Límite sureste PNCP y buffer 3 km',
    center: { lat: 19.448, lng: -97.122 },
    radiusKm: 3.1,
    elevationRange: '2,650 – 3,240 msnm',
    ecosystem: 'Bosque de pino y matorral montano',
  },
  {
    id: 'sec-acajete',
    name: 'Ladera Noreste · Acajete – La Joya Alta',
    municipality: 'Acajete',
    zoneLabel: 'Buffer 3 km noreste',
    center: { lat: 19.544, lng: -97.106 },
    radiusKm: 3.1,
    elevationRange: '2,580 – 3,080 msnm',
    ecosystem: 'Bosque mesófilo y transición a pino',
  },
];

export function computeCriticalSectors(records: WildfireRecord[]): CriticalSectorSummary[] {
  const KM_PER_DEG_LAT = 110.7;
  const KM_PER_DEG_LNG = 111.3 * Math.cos((19.49 * Math.PI) / 180);

  const raw = SECTOR_DEFINITIONS.map((sec) => {
    const matched = records.filter((r) => {
      const dy = (r.lat - sec.center.lat) * KM_PER_DEG_LAT;
      const dx = (r.lng - sec.center.lng) * KM_PER_DEG_LNG;
      return Math.sqrt(dx * dx + dy * dy) <= sec.radiusKm;
    });

    const totalHectares = matched.reduce((s, r) => s + r.hectareasTotal, 0);
    const causeCounts: Record<string, number> = {};
    const monthCounts: Record<number, number> = {};

    for (const m of matched) {
      causeCounts[m.causa] = (causeCounts[m.causa] || 0) + 1;
      monthCounts[m.mes] = (monthCounts[m.mes] || 0) + 1;
    }

    const dominantCause =
      Object.entries(causeCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Sin registros';
    const peakMonthIdx = Number(
      Object.entries(monthCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || 4
    );

    // Composite index combining fire frequency and log-scaled area burned
    const composite = matched.length * 1.6 + Math.log1p(totalHectares) * 3.8;

    return {
      ...sec,
      fireCount: matched.length,
      totalHectares: Number(totalHectares.toFixed(1)),
      composite,
      dominantCause,
      peakMonth: matched.length ? MONTH_LABELS_SHORT[peakMonthIdx - 1] : '—',
    };
  });

  const maxComposite = Math.max(1, ...raw.map((s) => s.composite));

  return raw
    .map((s) => {
      const score = s.fireCount === 0 ? 0 : Math.min(100, Math.round((s.composite / maxComposite) * 96));
      return {
        id: s.id,
        name: s.name,
        municipality: s.municipality,
        zoneLabel: s.zoneLabel,
        center: s.center,
        elevationRange: s.elevationRange,
        fireCount: s.fireCount,
        totalHectares: s.totalHectares,
        riskScore: score,
        riskLevel: getRiskLevelFromScore(score),
        dominantCause: s.dominantCause,
        peakMonth: s.peakMonth,
        ecosystem: s.ecosystem,
      };
    })
    .sort((a, b) => b.riskScore - a.riskScore);
}
