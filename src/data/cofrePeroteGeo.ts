import * as turf from '@turf/turf';
import type { Feature, LineString, Polygon, Position } from 'geojson';
import {
  PNCP_BUFFER_3KM_RING_LNG_LAT,
  PNCP_OFFICIAL_RING_LNG_LAT,
} from './pncpOfficialPolygon';
import type { FireZone, ParkLandmark, RiskHexCell, RiskLevel, WildfireRecord } from '../types/wildfire';

/**
 * Poligonal oficial del Parque Nacional Cofre de Perote o Nauhcampatépetl (CONANP / cota 3,000 msnm)
 * y su buffer geodésico exacto de 3.00 km (verificado a ±2 m con Turf.js).
 */
export const PARK_CENTER = { lat: 19.4973, lng: -97.1536 };

export const PARK_POLYGON_FEATURE: Feature<Polygon> = turf.polygon(
  [PNCP_OFFICIAL_RING_LNG_LAT],
  { name: 'Parque Nacional Cofre de Perote o Nauhcampatépetl' }
);

export const BUFFER_3KM_OUTER_FEATURE: Feature<Polygon> = turf.polygon(
  [PNCP_BUFFER_3KM_RING_LNG_LAT],
  { name: 'Buffer geodésico 3 km · PN Cofre de Perote' }
);

const parkBoundaryLine = turf.polygonToLine(PARK_POLYGON_FEATURE) as Feature<LineString>;

function ringToLatLng(ring: Position[]): Array<{ lat: number; lng: number }> {
  return ring.map(([lng, lat]) => ({ lat, lng }));
}

export const PARK_POLYGON_PATH: Array<{ lat: number; lng: number }> = ringToLatLng(
  PNCP_OFFICIAL_RING_LNG_LAT
);

export const BUFFER_3KM_OUTER_PATH: Array<{ lat: number; lng: number }> = ringToLatLng(
  PNCP_BUFFER_3KM_RING_LNG_LAT
);

/**
 * Dual-ring path [outerBufferCCW, innerParkCW] for Google Maps Polygon
 * so only the exact 3.00 km annular buffer ring is shaded without double-tinting the Park interior.
 */
export const BUFFER_3KM_RING_PATHS: Array<Array<{ lat: number; lng: number }>> = [
  BUFFER_3KM_OUTER_PATH,
  [...PARK_POLYGON_PATH].reverse(),
];

export const PARK_AREA_HA = Math.round(turf.area(PARK_POLYGON_FEATURE) / 10000);
export const PARK_PERIMETER_KM = Number(
  turf.length(parkBoundaryLine, { units: 'kilometers' }).toFixed(1)
);
export const TOTAL_STUDY_AREA_HA = Math.round(turf.area(BUFFER_3KM_OUTER_FEATURE) / 10000);
export const BUFFER_RING_AREA_HA = Math.max(0, TOTAL_STUDY_AREA_HA - PARK_AREA_HA);

export const BUFFER_BOUNDS = (() => {
  const [minLng, minLat, maxLng, maxLat] = turf.bbox(BUFFER_3KM_OUTER_FEATURE);
  return { south: minLat, west: minLng, north: maxLat, east: maxLng };
})();

/**
 * Localidades y parajes de referencia con coordenadas geográficas verificadas (INEGI / CONANP).
 */
export const COFRE_LANDMARKS: ParkLandmark[] = [
  {
    id: 'lm-cumbre',
    name: 'Cumbre Cofre de Perote (La Peña)',
    elevationMsnm: 4282,
    lat: 19.4942,
    lng: -97.1478,
    category: 'cumbre',
    municipality: 'Perote / Xico',
  },
  {
    id: 'lm-conejo',
    name: 'El Conejo',
    elevationMsnm: 3260,
    lat: 19.5322,
    lng: -97.1547,
    category: 'localidad',
    municipality: 'Perote',
  },
  {
    id: 'lm-pescados',
    name: 'Los Pescados',
    elevationMsnm: 2990,
    lat: 19.5614,
    lng: -97.1481,
    category: 'localidad',
    municipality: 'Perote',
  },
  {
    id: 'lm-escobillo',
    name: 'El Escobillo',
    elevationMsnm: 3036,
    lat: 19.5139,
    lng: -97.1975,
    category: 'localidad',
    municipality: 'Perote',
  },
  {
    id: 'lm-tembladeras',
    name: 'Tembladeras · Laguna Seca',
    elevationMsnm: 3120,
    lat: 19.5122,
    lng: -97.1181,
    category: 'paraje',
    municipality: 'Xico',
  },
  {
    id: 'lm-rosario',
    name: 'Ingenio El Rosario',
    elevationMsnm: 2810,
    lat: 19.5081,
    lng: -97.0875,
    category: 'localidad',
    municipality: 'Xico',
  },
  {
    id: 'lm-ayahualulco',
    name: 'Los Altos · Ejido Ayahualulco',
    elevationMsnm: 2960,
    lat: 19.4310,
    lng: -97.1680,
    category: 'paraje',
    municipality: 'Ayahualulco',
  },
  {
    id: 'lm-laslajas',
    name: 'Las Lajas · Las Vigas',
    elevationMsnm: 2540,
    lat: 19.5850,
    lng: -97.1360,
    category: 'localidad',
    municipality: 'Las Vigas de Ramírez',
  },
];

export interface PointClassification {
  zone: FireZone | 'fuera';
  /** Negative inside the Park (km inward from official perimeter), positive inside the 3 km buffer (km outward) */
  distanciaPoligonalKm: number;
}

export function classifyPointLocation(lat: number, lng: number): PointClassification {
  const pt = turf.point([lng, lat]);
  const insidePark = turf.booleanPointInPolygon(pt, PARK_POLYGON_FEATURE);
  const rawDistKm = turf.pointToLineDistance(pt, parkBoundaryLine, {
    units: 'kilometers',
  });

  if (insidePark) {
    return {
      zone: 'parque',
      distanciaPoligonalKm: -Number(rawDistKm.toFixed(2)),
    };
  }

  const insideBuffer = turf.booleanPointInPolygon(pt, BUFFER_3KM_OUTER_FEATURE);
  if (insideBuffer) {
    return {
      zone: 'buffer_3km',
      distanciaPoligonalKm: Number(Math.min(3.0, rawDistKm).toFixed(2)),
    };
  }

  return {
    zone: 'fuera',
    distanciaPoligonalKm: Number(rawDistKm.toFixed(2)),
  };
}

// Precompute hexagonal grid clipped to the exact 3 km geodesic buffer around the official CONANP polygon
interface BaseHexCell {
  id: string;
  center: { lat: number; lng: number };
  path: Array<{ lat: number; lng: number }>;
  zone: FireZone;
  nearestParaje: string;
}

function findNearestLandmarkName(lat: number, lng: number): string {
  let best = COFRE_LANDMARKS[0].name;
  let bestDist = Infinity;
  for (const lm of COFRE_LANDMARKS) {
    const dLat = lat - lm.lat;
    const dLng = lng - lm.lng;
    const d = dLat * dLat + dLng * dLng;
    if (d < bestDist) {
      bestDist = d;
      best = lm.name;
    }
  }
  return best;
}

const BASE_HEX_CELLS: BaseHexCell[] = (() => {
  const bbox = turf.bbox(BUFFER_3KM_OUTER_FEATURE);
  const grid = turf.hexGrid(bbox, 0.85, { units: 'kilometers' });
  const cells: BaseHexCell[] = [];

  grid.features.forEach((feature, idx) => {
    const centroid = turf.centroid(feature);
    const [cLng, cLat] = centroid.geometry.coordinates;
    const inBuffer = turf.booleanPointInPolygon(centroid, BUFFER_3KM_OUTER_FEATURE);
    if (!inBuffer) return;

    const inPark = turf.booleanPointInPolygon(centroid, PARK_POLYGON_FEATURE);
    const ring = feature.geometry.coordinates[0];
    cells.push({
      id: `hex-${idx}`,
      center: { lat: cLat, lng: cLng },
      path: ringToLatLng(ring),
      zone: inPark ? 'parque' : 'buffer_3km',
      nearestParaje: findNearestLandmarkName(cLat, cLng),
    });
  });

  return cells;
})();

export function getRiskLevelFromScore(score: number): RiskLevel {
  if (score >= 75) return 'Muy Alto';
  if (score >= 54) return 'Alto';
  if (score >= 34) return 'Medio';
  if (score >= 16) return 'Moderado';
  return 'Bajo';
}

export const RISK_COLORS: Record<
  RiskLevel,
  { fill: string; stroke: string; text: string; bgLight: string }
> = {
  'Muy Alto': {
    fill: '#991B1B',
    stroke: '#7F1D1D',
    text: '#991B1B',
    bgLight: '#FEF2F2',
  },
  Alto: {
    fill: '#DC2626',
    stroke: '#B91C1C',
    text: '#B91C1C',
    bgLight: '#FEF2F2',
  },
  Medio: {
    fill: '#EA580C',
    stroke: '#C2410C',
    text: '#C2410C',
    bgLight: '#FFF7ED',
  },
  Moderado: {
    fill: '#D97706',
    stroke: '#B45309',
    text: '#B45309',
    bgLight: '#FFFBEB',
  },
  Bajo: {
    fill: '#65A30D',
    stroke: '#4D7C0F',
    text: '#4D7C0F',
    bgLight: '#F7FEE7',
  },
};

/**
 * Evaluates a spatial Gaussian Kernel Density Estimation (KDE) over the pre-clipped hexagonal grid
 * weighted by wildfire incidence frequency and log-scaled affected area (ha).
 */
export function computeRiskHexGrid(
  incidents: WildfireRecord[],
  zoneFilter: FireZone | 'all' = 'all'
): RiskHexCell[] {
  if (incidents.length === 0) return [];

  const activeCells =
    zoneFilter === 'all'
      ? BASE_HEX_CELLS
      : BASE_HEX_CELLS.filter((cell) => cell.zone === zoneFilter);

  if (activeCells.length === 0) return [];

  const KM_PER_DEG_LAT = 110.7;
  const KM_PER_DEG_LNG = 111.3 * Math.cos((19.5 * Math.PI) / 180);
  const SIGMA_KM = 1.45;
  const TWO_SIGMA_SQ = 2 * SIGMA_KM * SIGMA_KM;
  const CUTOFF_SQ = (SIGMA_KM * 3.1) ** 2;
  const DIRECT_RADIUS_KM = 0.95;

  const rawScores = new Array<number>(activeCells.length).fill(0);
  const directCounts = new Array<number>(activeCells.length).fill(0);
  const directHectares = new Array<number>(activeCells.length).fill(0);
  const causeTallies: Array<Record<string, number>> = activeCells.map(() => ({}));

  for (let i = 0; i < activeCells.length; i++) {
    const cell = activeCells[i];
    let density = 0;

    for (let j = 0; j < incidents.length; j++) {
      const inc = incidents[j];
      const dy = (cell.center.lat - inc.lat) * KM_PER_DEG_LAT;
      const dx = (cell.center.lng - inc.lng) * KM_PER_DEG_LNG;
      const distSq = dx * dx + dy * dy;

      if (distSq > CUTOFF_SQ) continue;

      const areaWeight = 1 + Math.log1p(inc.hectareasTotal) * 0.48;
      const kernel = Math.exp(-distSq / TWO_SIGMA_SQ);
      density += kernel * areaWeight;

      if (distSq <= DIRECT_RADIUS_KM * DIRECT_RADIUS_KM) {
        directCounts[i] += 1;
        directHectares[i] += inc.hectareasTotal;
        causeTallies[i][inc.causa] = (causeTallies[i][inc.causa] || 0) + 1;
      }
    }

    rawScores[i] = density;
  }

  let maxDensity = 0;
  for (let i = 0; i < rawScores.length; i++) {
    if (rawScores[i] > maxDensity) maxDensity = rawScores[i];
  }
  if (maxDensity <= 0) return [];

  const result: RiskHexCell[] = [];
  for (let i = 0; i < activeCells.length; i++) {
    const normalized = Math.round((rawScores[i] / maxDensity) * 100);
    if (normalized < 10 && directCounts[i] === 0) continue;

    const tally = causeTallies[i];
    let dominantCause = 'Múltiples / Influencia adyacente';
    let bestCount = 0;
    for (const [cause, count] of Object.entries(tally)) {
      if (count > bestCount) {
        bestCount = count;
        dominantCause = cause;
      }
    }

    const base = activeCells[i];
    result.push({
      id: base.id,
      center: base.center,
      path: base.path,
      riskScore: normalized,
      riskLevel: getRiskLevelFromScore(normalized),
      fireCount: directCounts[i],
      totalHectares: Number(directHectares[i].toFixed(1)),
      dominantCause,
      zone: base.zone,
      nearestParaje: base.nearestParaje,
    });
  }

  return result;
}
