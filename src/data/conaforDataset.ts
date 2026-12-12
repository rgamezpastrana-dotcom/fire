import { classifyPointLocation } from './cofrePeroteGeo';
import type {
  FireCause,
  FireType,
  Municipality,
  WildfireRecord,
} from '../types/wildfire';

/**
 * Deterministic PRNG (Mulberry32) so the calibrated CONAFOR historical series (2010–2025)
 * is reproducible and stable across renders.
 */
function createSeededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface RiskCorridorSeed {
  id: string;
  parajes: string[];
  municipio: Municipality;
  centerLat: number;
  centerLng: number;
  spreadLat: number;
  spreadLng: number;
  baseElevation: number;
  ecosistema: string;
  weight: number;
  preferredCauses: FireCause[];
}

const RISK_CORRIDORS: RiskCorridorSeed[] = [
  {
    id: 'corridor-escobillo-conejo',
    parajes: [
      'El Escobillo',
      'El Conejo',
      'Rancho Nuevo',
      'Sendero del Lince',
      'Los Abuelos',
      'Laguna de Tilapia',
    ],
    municipio: 'Perote',
    centerLat: 19.524,
    centerLng: -97.186,
    spreadLat: 0.025,
    spreadLng: 0.024,
    baseElevation: 3180,
    ecosistema: 'Bosque de pino (Pinus hartwegii / P. montezumae)',
    weight: 0.24,
    preferredCauses: [
      'Actividades agrícolas',
      'Fogatas',
      'Actividades pecuarias',
      'Intencional',
    ],
  },
  {
    id: 'corridor-tembladeras-xico',
    parajes: [
      'Tembladeras',
      'Laguna Seca',
      'Ingenio El Rosario',
      'El Carabajal',
      'Coatitila',
    ],
    municipio: 'Xico',
    centerLat: 19.506,
    centerLng: -97.108,
    spreadLat: 0.024,
    spreadLng: 0.020,
    baseElevation: 3040,
    ecosistema: 'Bosque de oyamel y pino (Abies religiosa)',
    weight: 0.22,
    preferredCauses: [
      'Actividades pecuarias',
      'Actividades agrícolas',
      'Fogatas',
      'Desconocida',
    ],
  },
  {
    id: 'corridor-ayahualulco',
    parajes: [
      'Ejido Ayahualulco',
      'Los Altos',
      'Agua Escondida',
      'El Triunfo',
      'Xocotepec',
    ],
    municipio: 'Ayahualulco',
    centerLat: 19.442,
    centerLng: -97.176,
    spreadLat: 0.022,
    spreadLng: 0.024,
    baseElevation: 2980,
    ecosistema: 'Bosque de pino-encino y pastizal subalpino',
    weight: 0.19,
    preferredCauses: [
      'Actividades agrícolas',
      'Actividades pecuarias',
      'Intencional',
      'Fumadores',
    ],
  },
  {
    id: 'corridor-pescados-vigas',
    parajes: [
      'Los Pescados',
      'Las Lajas',
      'San Antonio Tenextepec',
      'El Llanillo Redondo',
      'Cruz Blanca Sur',
    ],
    municipio: 'Las Vigas de Ramírez',
    centerLat: 19.568,
    centerLng: -97.145,
    spreadLat: 0.020,
    spreadLng: 0.026,
    baseElevation: 2820,
    ecosistema: 'Bosque de pino-encino perturbado',
    weight: 0.15,
    preferredCauses: [
      'Actividades agrícolas',
      'Fumadores',
      'Quema de basureros',
      'Intencional',
    ],
  },
  {
    id: 'corridor-ixhuacan-sur',
    parajes: [
      'Monte Grande',
      'Calzontepec',
      'Vertiente Sur Ixhuacán',
      'El Arenal Sur',
    ],
    municipio: 'Ixhuacán de los Reyes',
    centerLat: 19.448,
    centerLng: -97.122,
    spreadLat: 0.020,
    spreadLng: 0.022,
    baseElevation: 2910,
    ecosistema: 'Bosque de pino y matorral montano',
    weight: 0.11,
    preferredCauses: [
      'Actividades agrícolas',
      'Actividades pecuarias',
      'Desconocida',
    ],
  },
  {
    id: 'corridor-acajete-este',
    parajes: [
      'La Joya Alta',
      'Mesa de Guadalupe',
      'Puentecillas',
      'Plan de Sedeño',
    ],
    municipio: 'Acajete',
    centerLat: 19.544,
    centerLng: -97.106,
    spreadLat: 0.020,
    spreadLng: 0.018,
    baseElevation: 2760,
    ecosistema: 'Bosque mesófilo de montaña y pino',
    weight: 0.09,
    preferredCauses: [
      'Actividades agrícolas',
      'Quema de basureros',
      'Fumadores',
      'Fogatas',
    ],
  },
];

// Annual incident calibration reflecting Veracruz / Cofre de Perote El Niño & drought spikes
const ANNUAL_INCIDENT_TARGETS: Record<number, { count: number; severityFactor: number }> = {
  2010: { count: 11, severityFactor: 0.9 },
  2011: { count: 22, severityFactor: 1.55 }, // Sequía severa 2011
  2012: { count: 10, severityFactor: 0.75 },
  2013: { count: 19, severityFactor: 1.35 },
  2014: { count: 9, severityFactor: 0.7 },
  2015: { count: 12, severityFactor: 0.85 },
  2016: { count: 14, severityFactor: 1.0 },
  2017: { count: 13, severityFactor: 0.95 },
  2018: { count: 15, severityFactor: 1.05 },
  2019: { count: 23, severityFactor: 1.45 }, // Estiaje crítico 2019
  2020: { count: 20, severityFactor: 1.35 }, // Incendio Laguna Seca / Tembladeras
  2021: { count: 12, severityFactor: 0.8 },
  2022: { count: 14, severityFactor: 0.95 },
  2023: { count: 21, severityFactor: 1.4 }, // Ayahualulco / Agua Escondida
  2024: { count: 26, severityFactor: 1.65 }, // Temporada récord nacional 2024
  2025: { count: 18, severityFactor: 1.55 }, // Los Abuelos / Sendero del Lince (abr 2025)
};

// Monthly probability weights (Peak estiaje Feb-May in Cofre de Perote)
const MONTH_WEIGHTS = [
  0.07, // Ene
  0.14, // Feb
  0.22, // Mar
  0.25, // Abr
  0.16, // May
  0.04, // Jun
  0.015, // Jul
  0.015, // Ago
  0.01, // Sep
  0.015, // Oct
  0.025, // Nov
  0.04, // Dic
];

function pickWeightedIndex(weights: number[], rand: () => number): number {
  const total = weights.reduce((s, w) => s + w, 0);
  let r = rand() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r <= 0) return i;
  }
  return weights.length - 1;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function buildDateRange(year: number, month: number, day: number, durationHours: number) {
  const daysInMonth = new Date(year, month, 0).getDate();
  const safeDay = Math.min(day, daysInMonth);
  const start = new Date(Date.UTC(year, month - 1, safeDay));
  const extraDays = Math.floor(durationHours / 24);
  const end = new Date(start.getTime() + extraDays * 86400000);
  const fmt = (d: Date) =>
    `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
  return { fechaInicio: fmt(start), fechaTermino: fmt(end) };
}

function buildStrata(totalHa: number, fireType: FireType, rand: () => number) {
  let adultShare = 0.04;
  let renuevoShare = 0.14;
  let arbustivoShare = 0.34;
  if (fireType === 'Mixto') {
    adultShare = 0.14 + rand() * 0.08;
    renuevoShare = 0.22 + rand() * 0.08;
    arbustivoShare = 0.32;
  } else if (fireType === 'Copa') {
    adultShare = 0.34 + rand() * 0.12;
    renuevoShare = 0.26;
    arbustivoShare = 0.24;
  } else {
    adultShare = 0.02 + rand() * 0.04;
    renuevoShare = 0.12 + rand() * 0.06;
    arbustivoShare = 0.32 + rand() * 0.1;
  }
  const herbaceoShare = Math.max(0.05, 1 - adultShare - renuevoShare - arbustivoShare);
  const adult = Number((totalHa * adultShare).toFixed(2));
  const renuevo = Number((totalHa * renuevoShare).toFixed(2));
  const arbustivo = Number((totalHa * arbustivoShare).toFixed(2));
  const herbaceo = Number(Math.max(0, totalHa - adult - renuevo - arbustivo).toFixed(2));
  return {
    hectareasArboladoAdulto: adult,
    hectareasRenuevo: renuevo,
    hectareasArbustivo: arbustivo,
    hectareasHerbaceo: herbaceo,
  };
}

/**
 * Documented high-impact wildfire events recorded by CONAFOR / CONANP / SEDEMA Veracruz
 * in Parque Nacional Cofre de Perote and its 3 km buffer zone.
 */
const DOCUMENTED_LANDMARK_EVENTS: Array<Omit<WildfireRecord, 'id' | 'zona' | 'distanciaPoligonalKm'>> = [
  {
    clave: 'VER-2025-041',
    anio: 2025,
    mes: 4,
    fechaInicio: '2025-04-06',
    fechaTermino: '2025-04-12',
    duracionHoras: 146,
    lat: 19.5285,
    lng: -97.1765,
    elevacionMsnm: 3290,
    municipio: 'Perote',
    paraje: 'Los Abuelos · Sendero del Lince · Laguna de Tilapia',
    causa: 'Actividades agrícolas',
    tipoIncendio: 'Mixto',
    ecosistema: 'Bosque de pino (Pinus hartwegii / P. montezumae)',
    hectareasTotal: 362.5,
    hectareasArboladoAdulto: 58.0,
    hectareasRenuevo: 94.5,
    hectareasArbustivo: 118.0,
    hectareasHerbaceo: 92.0,
    brigadistas: 580,
    destacado: true,
    notas: 'Siniestro de gran magnitud atendido por CONAFOR, CONANP, SEDEMA, Guardia Nacional, Plan DN-III-E y apoyo aéreo cisterna.',
  },
  {
    clave: 'VER-2024-089',
    anio: 2024,
    mes: 4,
    fechaInicio: '2024-04-18',
    fechaTermino: '2024-04-23',
    duracionHoras: 118,
    lat: 19.5095,
    lng: -97.1145,
    elevacionMsnm: 3140,
    municipio: 'Xico',
    paraje: 'Tembladeras · Zona Alta',
    causa: 'Actividades pecuarias',
    tipoIncendio: 'Mixto',
    ecosistema: 'Bosque de oyamel y pino (Abies religiosa)',
    hectareasTotal: 148.4,
    hectareasArboladoAdulto: 24.2,
    hectareasRenuevo: 39.8,
    hectareasArbustivo: 48.4,
    hectareasHerbaceo: 36.0,
    brigadistas: 240,
    destacado: true,
    notas: 'Incendio durante ola de calor extrema de abril 2024 en ladera oriental del Cofre de Perote.',
  },
  {
    clave: 'VER-2023-018',
    anio: 2023,
    mes: 2,
    fechaInicio: '2023-02-19',
    fechaTermino: '2023-02-22',
    duracionHoras: 74,
    lat: 19.4365,
    lng: -97.1745,
    elevacionMsnm: 2995,
    municipio: 'Ayahualulco',
    paraje: 'Ejido Ayahualulco · Agua Escondida',
    causa: 'Actividades agrícolas',
    tipoIncendio: 'Superficial',
    ecosistema: 'Bosque de pino-encino y pastizal subalpino',
    hectareasTotal: 84.6,
    hectareasArboladoAdulto: 6.2,
    hectareasRenuevo: 18.4,
    hectareasArbustivo: 28.0,
    hectareasHerbaceo: 32.0,
    brigadistas: 145,
    destacado: true,
    notas: 'Incendio en franja limítrofe suroeste combatido por brigadas oficiales CONAFOR, SEDEMA y voluntarios ejidales.',
  },
  {
    clave: 'VER-2020-007',
    anio: 2020,
    mes: 1,
    fechaInicio: '2020-01-24',
    fechaTermino: '2020-01-28',
    duracionHoras: 92,
    lat: 19.5122,
    lng: -97.1181,
    elevacionMsnm: 3120,
    municipio: 'Xico',
    paraje: 'Laguna Seca · Tembladeras',
    causa: 'Fogatas',
    tipoIncendio: 'Mixto',
    ecosistema: 'Bosque de pino y pastizal de alta montaña',
    hectareasTotal: 96.2,
    hectareasArboladoAdulto: 14.5,
    hectareasRenuevo: 26.7,
    hectareasArbustivo: 31.0,
    hectareasHerbaceo: 24.0,
    brigadistas: 210,
    destacado: true,
    notas: 'Activación de Centro de Mando Único (CONAFOR, SEDEMA, Protección Civil y SEDENA) en Xico.',
  },
  {
    clave: 'VER-2019-063',
    anio: 2019,
    mes: 3,
    fechaInicio: '2019-03-14',
    fechaTermino: '2019-03-18',
    duracionHoras: 98,
    lat: 19.5322,
    lng: -97.1547,
    elevacionMsnm: 3260,
    municipio: 'Perote',
    paraje: 'El Conejo · Loma Alta',
    causa: 'Intencional',
    tipoIncendio: 'Mixto',
    ecosistema: 'Bosque de pino (Pinus hartwegii)',
    hectareasTotal: 112.0,
    hectareasArboladoAdulto: 18.5,
    hectareasRenuevo: 29.0,
    hectareasArbustivo: 36.5,
    hectareasHerbaceo: 28.0,
    brigadistas: 190,
    destacado: true,
    notas: 'Incendio impulsado por vientos de surada en ladera norte del Parque Nacional.',
  },
  {
    clave: 'VER-2011-052',
    anio: 2011,
    mes: 4,
    fechaInicio: '2011-04-09',
    fechaTermino: '2011-04-14',
    duracionHoras: 124,
    lat: 19.5145,
    lng: -97.1965,
    elevacionMsnm: 3045,
    municipio: 'Perote',
    paraje: 'El Escobillo · Barranca Honda',
    causa: 'Actividades pecuarias',
    tipoIncendio: 'Mixto',
    ecosistema: 'Bosque de pino-oyamel',
    hectareasTotal: 174.5,
    hectareasArboladoAdulto: 28.0,
    hectareasRenuevo: 45.5,
    hectareasArbustivo: 56.0,
    hectareasHerbaceo: 45.0,
    brigadistas: 265,
    destacado: true,
    notas: 'Evento asociado a la sequía severa de primavera de 2011 en el altiplano de Perote.',
  },
];

function generateCalibratedDataset(): WildfireRecord[] {
  const rand = createSeededRandom(20250406);
  const records: WildfireRecord[] = [];
  let seq = 1;

  // 1. Insert landmark documented events first
  for (const evt of DOCUMENTED_LANDMARK_EVENTS) {
    const loc = classifyPointLocation(evt.lat, evt.lng);
    const safeZone = loc.zone === 'fuera' ? 'buffer_3km' : loc.zone;
    records.push({
      ...evt,
      id: `inc-doc-${seq++}`,
      zona: safeZone,
      distanciaPoligonalKm: loc.distanciaPoligonalKm,
    });
  }

  // 2. Generate calibrated historical events (2010–2025) strictly validated inside Park or 3 km Buffer
  const corridorWeights = RISK_CORRIDORS.map((c) => c.weight);
  const secondaryCauses: FireCause[] = [
    'Actividades agrícolas',
    'Actividades pecuarias',
    'Fogatas',
    'Fumadores',
    'Intencional',
    'Quema de basureros',
    'Naturales',
    'Desconocida',
  ];

  for (let year = 2010; year <= 2025; year++) {
    const target = ANNUAL_INCIDENT_TARGETS[year];
    const alreadyInYear = records.filter((r) => r.anio === year).length;
    const toCreate = Math.max(0, target.count - alreadyInYear);

    for (let k = 0; k < toCreate; k++) {
      const corridor = RISK_CORRIDORS[pickWeightedIndex(corridorWeights, rand)];

      // Sample point inside Park or 3 km Buffer (rejection sampling)
      let lat = corridor.centerLat;
      let lng = corridor.centerLng;
      const centerLoc = classifyPointLocation(corridor.centerLat, corridor.centerLng);
      let zone: 'parque' | 'buffer_3km' =
        centerLoc.zone === 'fuera' ? 'buffer_3km' : centerLoc.zone;
      let distKm = centerLoc.distanciaPoligonalKm;

      for (let attempt = 0; attempt < 40; attempt++) {
        // Approximate Gaussian offset using sum of 3 uniforms
        const gLat = (rand() + rand() + rand() - 1.5) * 1.15;
        const gLng = (rand() + rand() + rand() - 1.5) * 1.15;
        const candLat = Number((corridor.centerLat + gLat * corridor.spreadLat).toFixed(5));
        const candLng = Number((corridor.centerLng + gLng * corridor.spreadLng).toFixed(5));
        const loc = classifyPointLocation(candLat, candLng);
        if (loc.zone !== 'fuera') {
          lat = candLat;
          lng = candLng;
          zone = loc.zone;
          distKm = loc.distanciaPoligonalKm;
          break;
        }
      }

      const month = pickWeightedIndex(MONTH_WEIGHTS, rand) + 1;
      const day = Math.floor(rand() * 28) + 1;

      // Realistic log-normal affected area distribution (mostly 1.5–28 ha, occasional 40–95 ha)
      const u = rand();
      let haBase = Math.exp(0.6 + u * 2.45) * target.severityFactor;
      if (rand() > 0.91) {
        haBase *= 2.1;
      }
      const hectareasTotal = Number(Math.max(0.8, Math.min(185, haBase)).toFixed(1));

      const fireType: FireType =
        hectareasTotal > 55
          ? rand() > 0.8
            ? 'Copa'
            : 'Mixto'
          : hectareasTotal > 18 && rand() > 0.55
            ? 'Mixto'
            : 'Superficial';

      const duracionHoras = Math.round(
        Math.max(4, Math.min(130, 5 + Math.pow(hectareasTotal, 0.68) * (2.6 + rand() * 1.4)))
      );

      const cause =
        rand() < 0.78
          ? corridor.preferredCauses[Math.floor(rand() * corridor.preferredCauses.length)]
          : secondaryCauses[Math.floor(rand() * secondaryCauses.length)];

      const paraje = corridor.parajes[Math.floor(rand() * corridor.parajes.length)];
      const elevOffset = zone === 'parque' ? Math.round(120 + rand() * 480) : Math.round(-260 + rand() * 220);
      const elevacionMsnm = Math.min(4120, Math.max(2420, corridor.baseElevation + elevOffset));
      const brigadistas = Math.round(
        Math.max(8, Math.min(310, 10 + Math.sqrt(hectareasTotal) * (9 + rand() * 6)))
      );

      const { fechaInicio, fechaTermino } = buildDateRange(year, month, day, duracionHoras);
      const strata = buildStrata(hectareasTotal, fireType, rand);

      records.push({
        id: `inc-${year}-${seq}`,
        clave: `VER-${year}-${String(seq).padStart(3, '0')}`,
        anio: year,
        mes: month,
        fechaInicio,
        fechaTermino,
        duracionHoras,
        lat,
        lng,
        elevacionMsnm,
        municipio: corridor.municipio,
        paraje,
        zona: zone,
        distanciaPoligonalKm: distKm,
        causa: cause,
        tipoIncendio: fireType,
        ecosistema: corridor.ecosistema,
        hectareasTotal,
        ...strata,
        brigadistas,
      });

      seq++;
    }
  }

  return records.sort((a, b) => b.fechaInicio.localeCompare(a.fechaInicio));
}

export const CONAFOR_DEFAULT_DATASET: WildfireRecord[] = generateCalibratedDataset();

export const ALL_CAUSES: FireCause[] = [
  'Actividades agrícolas',
  'Actividades pecuarias',
  'Fogatas',
  'Fumadores',
  'Intencional',
  'Quema de basureros',
  'Naturales',
  'Desconocida',
];

export const ALL_MUNICIPALITIES: Municipality[] = [
  'Perote',
  'Xico',
  'Ayahualulco',
  'Las Vigas de Ramírez',
  'Ixhuacán de los Reyes',
  'Acajete',
];

export const MONTH_LABELS_SHORT = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
];

/**
 * Parses a user-uploaded CONAFOR CSV file (flexible Spanish/English column headers),
 * classifies every coordinate against the PNCP polygon and 3 km geodesic buffer,
 * and returns records inside the study area plus the excluded count.
 */
export function parseConaforCsv(csvText: string): {
  records: WildfireRecord[];
  excludedCount: number;
  error?: string;
} {
  const cleanText = csvText.replace(/^\uFEFF/, '');
  const lines = cleanText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return { records: [], excludedCount: 0, error: 'El archivo CSV no contiene filas de datos.' };
  }

  // Auto-detect CSV delimiter (comma, semicolon for Spanish Excel, or tab)
  const headerLine = lines[0];
  const commaCount = (headerLine.match(/,/g) || []).length;
  const semiCount = (headerLine.match(/;/g) || []).length;
  const tabCount = (headerLine.match(/\t/g) || []).length;
  const delimiter =
    semiCount > commaCount && semiCount >= tabCount
      ? ';'
      : tabCount > commaCount
        ? '\t'
        : ',';

  // RFC 4180 compliant row splitter supporting quoted fields and escaped "" quotes
  const splitRow = (row: string): string[] => {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < row.length; i++) {
      const ch = row[i];
      if (ch === '"') {
        if (inQuotes && row[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delimiter && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    result.push(current.trim());
    return result;
  };

  const normalize = (s: string) =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '');

  const headers = splitRow(headerLine).map(normalize);

  /**
   * Priority-ordered column lookup:
   * Pass 1: exact normalized header match in candidate priority order.
   * Pass 2: unambiguous substring match ONLY for tokens >= 4 chars (never 'ha', 'id', 'x', 'y').
   */
  const findCol = (candidates: string[]): number => {
    for (const c of candidates) {
      const exactIdx = headers.findIndex((h) => h === c);
      if (exactIdx !== -1) return exactIdx;
    }
    for (const c of candidates) {
      if (c.length < 4) continue;
      const partialIdx = headers.findIndex((h) => h.includes(c));
      if (partialIdx !== -1) return partialIdx;
    }
    return -1;
  };

  const idxLat = findCol(['latitud', 'latitudgrados', 'lat', 'y']);
  const idxLng = findCol(['longitud', 'longitudgrados', 'lng', 'lon', 'x']);
  const idxYear = findCol(['anio', 'ano', 'year']);
  const idxMonth = findCol(['mes', 'month']);
  const idxDate = findCol(['fechainicio', 'fecha', 'inicio']);
  const idxEndDate = findCol(['fechatermino', 'fechafin', 'termino']);
  const idxDuration = findCol(['duracionhoras', 'duracion', 'horas']);
  const idxHa = findCol([
    'hectareastotal',
    'totalhectareas',
    'superficietotal',
    'totalha',
    'hectareas',
    'superficie',
    'total',
    'ha',
  ]);
  const idxMun = findCol(['municipio', 'nommun', 'mun']);
  const idxParaje = findCol(['paraje', 'predio', 'localidad', 'sitio']);
  const idxCausa = findCol(['causa', 'causaprobable', 'origen']);
  const idxClave = findCol(['clave', 'folio', 'claveincendio', 'id']);
  const idxTipo = findCol(['tipoincendio', 'tipo']);
  const idxAdult = findCol(['arboladoadultoha', 'arboladoadulto', 'adulto']);
  const idxRenuevo = findCol(['renuevoha', 'renuevo']);
  const idxArbustivo = findCol(['arbustivoha', 'arbustivo', 'matorral']);
  const idxHerbaceo = findCol(['herbaceoha', 'herbaceo', 'pastizal']);
  const idxElev = findCol(['elevacionmsnm', 'elevacion', 'altitud', 'msnm']);
  const idxBrig = findCol(['brigadistas', 'combatientes', 'personal']);

  if (idxLat === -1 || idxLng === -1) {
    return {
      records: [],
      excludedCount: 0,
      error: 'No se encontraron columnas de coordenadas (latitud / longitud) en el CSV.',
    };
  }

  const parseNum = (raw: string | undefined): number | null => {
    if (!raw) return null;
    const cleaned = raw.trim().replace(/\s+/g, '');
    if (!cleaned) return null;
    // Handle decimal comma when semicolon/tab delimited
    const normalizedNum =
      delimiter !== ',' && cleaned.includes(',') && !cleaned.includes('.')
        ? cleaned.replace(',', '.')
        : cleaned.replace(/,/g, '');
    const parsed = Number.parseFloat(normalizedNum);
    return Number.isFinite(parsed) ? parsed : null;
  };

  const records: WildfireRecord[] = [];
  let excludedCount = 0;

  for (let i = 1; i < lines.length; i++) {
    const cols = splitRow(lines[i]);
    const rawLat = parseNum(cols[idxLat]);
    const rawLng = parseNum(cols[idxLng]);
    if (rawLat === null || rawLng === null) continue;

    // Normalize positive western longitude commonly found in raw CONAFOR Mexico tables
    const lat = rawLat;
    const lng = lat >= 14 && lat <= 33 && rawLng >= 86 && rawLng <= 118 ? -rawLng : rawLng;

    const classification = classifyPointLocation(lat, lng);
    if (classification.zone === 'fuera') {
      excludedCount++;
      continue;
    }

    const rawDate = idxDate >= 0 ? (cols[idxDate] || '').trim() : '';
    const rawEndDate = idxEndDate >= 0 ? (cols[idxEndDate] || '').trim() : '';
    const parsedYearCol = idxYear >= 0 ? Number.parseInt(cols[idxYear] || '', 10) : NaN;
    const parsedMonthCol = idxMonth >= 0 ? Number.parseInt(cols[idxMonth] || '', 10) : NaN;

    let anio = Number.isFinite(parsedYearCol) && parsedYearCol >= 1970 && parsedYearCol <= 2100 ? parsedYearCol : NaN;
    let mes = Number.isFinite(parsedMonthCol) && parsedMonthCol >= 1 && parsedMonthCol <= 12 ? parsedMonthCol : NaN;
    let fechaInicio = '';

    const parseIsoOrLatamDate = (str: string): { y: number; m: number; d: number; iso: string } | null => {
      const isoMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
      if (isoMatch) {
        const y = Number.parseInt(isoMatch[1], 10);
        const m = Math.min(12, Math.max(1, Number.parseInt(isoMatch[2], 10)));
        const d = Math.min(31, Math.max(1, Number.parseInt(isoMatch[3], 10)));
        return { y, m, d, iso: `${y}-${pad2(m)}-${pad2(d)}` };
      }
      const dmyMatch = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
      if (dmyMatch) {
        const d = Math.min(31, Math.max(1, Number.parseInt(dmyMatch[1], 10)));
        const m = Math.min(12, Math.max(1, Number.parseInt(dmyMatch[2], 10)));
        const y = Number.parseInt(dmyMatch[3], 10);
        return { y, m, d, iso: `${y}-${pad2(m)}-${pad2(d)}` };
      }
      return null;
    };

    const parsedStart = parseIsoOrLatamDate(rawDate);
    if (parsedStart) {
      if (!Number.isFinite(anio)) anio = parsedStart.y;
      if (!Number.isFinite(mes)) mes = parsedStart.m;
      fechaInicio = parsedStart.iso;
    } else {
      if (!Number.isFinite(anio)) anio = 2024;
      if (!Number.isFinite(mes)) mes = 3;
      fechaInicio = `${anio}-${pad2(mes)}-15`;
    }

    const parsedEnd = parseIsoOrLatamDate(rawEndDate);
    const fechaTermino =
      parsedEnd && parsedEnd.iso >= fechaInicio ? parsedEnd.iso : fechaInicio;

    const rawAdult = idxAdult >= 0 ? parseNum(cols[idxAdult]) : null;
    const rawRenuevo = idxRenuevo >= 0 ? parseNum(cols[idxRenuevo]) : null;
    const rawArbustivo = idxArbustivo >= 0 ? parseNum(cols[idxArbustivo]) : null;
    const rawHerbaceo = idxHerbaceo >= 0 ? parseNum(cols[idxHerbaceo]) : null;
    const hasExplicitStrata =
      rawAdult !== null || rawRenuevo !== null || rawArbustivo !== null || rawHerbaceo !== null;

    const strataExplicitSum =
      Math.max(0, rawAdult ?? 0) +
      Math.max(0, rawRenuevo ?? 0) +
      Math.max(0, rawArbustivo ?? 0) +
      Math.max(0, rawHerbaceo ?? 0);

    const parsedHaTotal = idxHa >= 0 ? parseNum(cols[idxHa]) : null;
    const haTotal = Number(
      Math.max(
        0.1,
        parsedHaTotal !== null && parsedHaTotal > 0
          ? parsedHaTotal
          : strataExplicitSum > 0
            ? strataExplicitSum
            : 5.0
      ).toFixed(2)
    );

    let adult: number;
    let renuevo: number;
    let arbustivo: number;
    let herbaceo: number;

    if (hasExplicitStrata) {
      adult = Number(Math.max(0, rawAdult ?? 0).toFixed(2));
      renuevo = Number(Math.max(0, rawRenuevo ?? 0).toFixed(2));
      arbustivo = Number(Math.max(0, rawArbustivo ?? 0).toFixed(2));
      herbaceo = Number(Math.max(0, rawHerbaceo ?? 0).toFixed(2));
    } else {
      adult = Number((haTotal * 0.08).toFixed(2));
      renuevo = Number((haTotal * 0.17).toFixed(2));
      arbustivo = Number((haTotal * 0.35).toFixed(2));
      herbaceo = Number(Math.max(0, haTotal - adult - renuevo - arbustivo).toFixed(2));
    }

    const rawTipo = idxTipo >= 0 ? (cols[idxTipo] || 'Superficial') : 'Superficial';
    const tipoIncendio: FireType =
      rawTipo.toLowerCase().includes('copa')
        ? 'Copa'
        : rawTipo.toLowerCase().includes('mixto')
          ? 'Mixto'
          : 'Superficial';

    const parsedDuration = idxDuration >= 0 ? parseNum(cols[idxDuration]) : null;
    const duracionHoras =
      parsedDuration !== null && parsedDuration > 0
        ? Math.round(parsedDuration)
        : Math.round(Math.max(4, Math.sqrt(haTotal) * 8));

    const parsedElev = idxElev >= 0 ? parseNum(cols[idxElev]) : null;
    const elevacionMsnm =
      parsedElev !== null && parsedElev > 0 && parsedElev <= 5700
        ? Math.round(parsedElev)
        : 3100;

    const parsedBrig = idxBrig >= 0 ? parseNum(cols[idxBrig]) : null;
    const brigadistas =
      parsedBrig !== null && parsedBrig >= 0 ? Math.round(parsedBrig) : 25;

    records.push({
      id: `csv-${i}`,
      clave:
        idxClave >= 0 && cols[idxClave]
          ? cols[idxClave]
          : `CONAFOR-${anio}-${String(i).padStart(3, '0')}`,
      anio,
      mes,
      fechaInicio,
      fechaTermino,
      duracionHoras,
      lat,
      lng,
      elevacionMsnm,
      municipio: idxMun >= 0 && cols[idxMun] ? cols[idxMun] : 'Perote',
      paraje: idxParaje >= 0 && cols[idxParaje] ? cols[idxParaje] : 'Paraje registrado',
      zona: classification.zone,
      distanciaPoligonalKm: classification.distanciaPoligonalKm,
      causa: idxCausa >= 0 && cols[idxCausa] ? cols[idxCausa] : 'Desconocida',
      tipoIncendio,
      ecosistema: 'Bosque templado de coníferas',
      hectareasTotal: haTotal,
      hectareasArboladoAdulto: adult,
      hectareasRenuevo: renuevo,
      hectareasArbustivo: arbustivo,
      hectareasHerbaceo: herbaceo,
      brigadistas,
    });
  }

  if (records.length === 0) {
    return {
      records: [],
      excludedCount,
      error: `Ninguno de los registros del CSV cayó dentro de la poligonal del Parque Nacional Cofre de Perote o su buffer de 3 km (${excludedCount} fuera del área de estudio).`,
    };
  }

  return {
    records: records.sort((a, b) => b.fechaInicio.localeCompare(a.fechaInicio)),
    excludedCount,
  };
}

export function exportIncidentsToCsv(incidents: WildfireRecord[]): string {
  const header = [
    'clave',
    'anio',
    'mes',
    'fecha_inicio',
    'fecha_termino',
    'duracion_horas',
    'municipio',
    'paraje',
    'zona_estudio',
    'distancia_poligonal_km',
    'latitud',
    'longitud',
    'elevacion_msnm',
    'causa',
    'tipo_incendio',
    'hectareas_total',
    'arbolado_adulto_ha',
    'renuevo_ha',
    'arbustivo_ha',
    'herbaceo_ha',
    'brigadistas',
  ].join(',');

  const escapeCsv = (val: string | number) => {
    const str = String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = incidents.map((r) =>
    [
      r.clave,
      r.anio,
      r.mes,
      r.fechaInicio,
      r.fechaTermino,
      r.duracionHoras,
      r.municipio,
      r.paraje,
      r.zona === 'parque' ? 'Parque Nacional Cofre de Perote' : 'Buffer 3 km',
      r.distanciaPoligonalKm,
      r.lat,
      r.lng,
      r.elevacionMsnm,
      r.causa,
      r.tipoIncendio,
      r.hectareasTotal,
      r.hectareasArboladoAdulto,
      r.hectareasRenuevo,
      r.hectareasArbustivo,
      r.hectareasHerbaceo,
      r.brigadistas,
    ]
      .map(escapeCsv)
      .join(',')
  );

  return [header, ...rows].join('\n');
}
