export type FireZone = 'parque' | 'buffer_3km';

export type FireCause =
  | 'Actividades agrícolas'
  | 'Actividades pecuarias'
  | 'Fogatas'
  | 'Fumadores'
  | 'Intencional'
  | 'Quema de basureros'
  | 'Naturales'
  | 'Desconocida';

export type FireType = 'Superficial' | 'Mixto' | 'Copa';

export type Municipality =
  | 'Perote'
  | 'Xico'
  | 'Ayahualulco'
  | 'Ixhuacán de los Reyes'
  | 'Las Vigas de Ramírez'
  | 'Acajete';

export type RiskLevel = 'Muy Alto' | 'Alto' | 'Medio' | 'Moderado' | 'Bajo';

export type MapBaseType = 'terrain' | 'topo' | 'satellite' | 'hybrid' | 'roadmap' | 'none';

export type ExportBaseMapType = MapBaseType;

export type ActiveTab = 'mapa' | 'estadisticas' | 'zonas' | 'registro';

export type SeasonFilter = 'all' | 'estiaje' | 'secas' | 'lluvias';

export interface WildfireRecord {
  id: string;
  clave: string;
  anio: number;
  mes: number; // 1-12
  fechaInicio: string; // YYYY-MM-DD
  fechaTermino: string; // YYYY-MM-DD
  duracionHoras: number;
  lat: number;
  lng: number;
  elevacionMsnm: number;
  municipio: Municipality | string;
  paraje: string;
  zona: FireZone;
  /** Signed distance: negative = inside park, positive = inside 3 km buffer */
  distanciaPoligonalKm: number;
  causa: FireCause | string;
  tipoIncendio: FireType;
  ecosistema: string;
  hectareasTotal: number;
  hectareasArboladoAdulto: number;
  hectareasRenuevo: number;
  hectareasArbustivo: number;
  hectareasHerbaceo: number;
  brigadistas: number;
  destacado?: boolean;
  notas?: string;
}

export interface RiskHexCell {
  id: string;
  center: { lat: number; lng: number };
  path: Array<{ lat: number; lng: number }>;
  riskScore: number; // 0-100
  riskLevel: RiskLevel;
  fireCount: number;
  totalHectares: number;
  dominantCause: string;
  zone: FireZone;
  nearestParaje: string;
}

export interface FilterState {
  yearMin: number;
  yearMax: number;
  selectedYear: number | null;
  zone: 'all' | FireZone;
  municipality: string;
  cause: string;
  season: SeasonFilter;
  minHectares: number;
}

export interface LayerVisibility {
  parkPolygon: boolean;
  buffer3km: boolean;
  riskHeatmap: boolean;
  firePoints: boolean;
  landmarks: boolean;
}

export interface ParkLandmark {
  id: string;
  name: string;
  elevationMsnm: number;
  lat: number;
  lng: number;
  category: 'cumbre' | 'paraje' | 'localidad';
  municipality: string;
}

export interface CriticalSectorSummary {
  id: string;
  name: string;
  municipality: string;
  zoneLabel: string;
  center: { lat: number; lng: number };
  elevationRange: string;
  fireCount: number;
  totalHectares: number;
  riskScore: number;
  riskLevel: RiskLevel;
  dominantCause: string;
  peakMonth: string;
  ecosystem: string;
}

export interface DatasetSourceInfo {
  name: string;
  isCustom: boolean;
  totalLoaded: number;
  outsideBufferExcluded: number;
  yearSpan: [number, number];
}
