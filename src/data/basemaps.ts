import type { MapBaseType } from '../types/wildfire';

export interface OpenBasemapLayerSpec {
  url: string;
  subdomains?: string[];
  maxZoom: number;
  maxNativeZoom: number;
  opacity?: number;
}

export interface OpenBasemapDefinition {
  id: MapBaseType;
  label: string;
  shortLabel: string;
  providerName: string;
  shortDesc: string;
  attributionHtml: string;
  attributionPlain: string;
  exportAttributionPlain: string;
  isDark: boolean;
  isBlankWhite?: boolean;
  /** Live Leaflet tile layers (open-access, no API key, no billing) */
  layers: OpenBasemapLayerSpec[];
  /**
   * Authorized CORS tile layers used for PNG/PDF canvas export.
   * For providers whose live tile server discourages batch export (e.g. tile.openstreetmap.org),
   * an authorized open mirror (EOX OSM) is used automatically.
   */
  exportLayers: OpenBasemapLayerSpec[];
  /** Automatic fallback basemap ID if the primary tile provider fails */
  fallbackId: MapBaseType | null;
}

/**
 * Verified open-access tile basemaps requiring NO API key and NO billing account,
 * legally compatible with public academic deployments (GitHub Pages) with proper attribution.
 *
 * CARTO (basemaps.cartocdn.com) was removed because it now returns "API KEY REQUIRED".
 * Legacy unauthenticated Esri (server.arcgisonline.com) endpoints were replaced by
 * open-license EOX Maps (ESA Copernicus Sentinel-2 / SRTM / OSM), OpenTopoMap, and OpenStreetMap.
 */
export const OPEN_BASEMAPS: Record<MapBaseType, OpenBasemapDefinition> = {
  terrain: {
    id: 'terrain',
    label: 'Relieve',
    shortLabel: 'Relieve',
    providerName: 'EOX Maps · Terrain Light (SRTM / Natural Earth)',
    shortDesc: 'Relieve físico sombreado e hidrografía sin clave API (EOX Terrain Light, CC BY 4.0)',
    attributionHtml:
      'Relieve &copy; <a href="https://maps.eox.at/" target="_blank" rel="noopener noreferrer">EOX IT Services GmbH</a> (SRTM, Natural Earth, <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OSM</a> · CC BY 4.0)',
    attributionPlain: 'Mapa base: EOX Terrain Light (SRTM / OSM · CC BY 4.0)',
    exportAttributionPlain: 'Mapa base: EOX Terrain Light (SRTM / OSM · CC BY 4.0)',
    isDark: false,
    layers: [
      {
        url: 'https://tiles.maps.eox.at/wmts/1.0.0/terrain-light_3857/default/GoogleMapsCompatible/{z}/{y}/{x}.jpg',
        maxZoom: 18,
        maxNativeZoom: 15,
      },
    ],
    exportLayers: [
      {
        url: 'https://tiles.maps.eox.at/wmts/1.0.0/terrain-light_3857/default/GoogleMapsCompatible/{z}/{y}/{x}.jpg',
        maxZoom: 18,
        maxNativeZoom: 14,
      },
    ],
    fallbackId: 'topo',
  },
  topo: {
    id: 'topo',
    label: 'Topográfico',
    shortLabel: 'Topo',
    providerName: 'OpenTopoMap (OpenStreetMap / SRTM)',
    shortDesc: 'Curvas de nivel, altimetría SRTM y sombreado de montaña (OpenTopoMap, CC-BY-SA)',
    attributionHtml:
      'Datos &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>, SRTM | Estilo: &copy; <a href="https://opentopomap.org" target="_blank" rel="noopener noreferrer">OpenTopoMap</a> (<a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noopener noreferrer">CC-BY-SA</a>)',
    attributionPlain: 'Mapa base: © OpenStreetMap contributors, SRTM | © OpenTopoMap (CC-BY-SA)',
    exportAttributionPlain: 'Mapa base: © OpenStreetMap contributors, SRTM | © OpenTopoMap (CC-BY-SA)',
    isDark: false,
    layers: [
      {
        url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
        subdomains: ['a', 'b', 'c'],
        maxZoom: 18,
        maxNativeZoom: 17,
      },
    ],
    exportLayers: [
      {
        url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
        subdomains: ['a', 'b', 'c'],
        maxZoom: 18,
        maxNativeZoom: 14,
      },
    ],
    fallbackId: 'terrain',
  },
  satellite: {
    id: 'satellite',
    label: 'Satélite',
    shortLabel: 'Satélite',
    providerName: 'EOX Sentinel-2 Cloudless 2024 (Copernicus / ESA)',
    shortDesc: 'Mosaico satelital libre de nubes Sentinel-2 (Copernicus ESA / EOX, CC BY 4.0)',
    attributionHtml:
      '<a href="https://s2maps.eu" target="_blank" rel="noopener noreferrer">Sentinel-2 cloudless 2024</a> by <a href="https://eox.at" target="_blank" rel="noopener noreferrer">EOX IT Services GmbH</a> (Copernicus Sentinel data · CC BY 4.0)',
    attributionPlain: 'Mapa base: Sentinel-2 cloudless 2024 by EOX (Copernicus ESA · CC BY 4.0)',
    exportAttributionPlain: 'Mapa base: Sentinel-2 cloudless 2024 by EOX (Copernicus ESA · CC BY 4.0)',
    isDark: true,
    layers: [
      {
        url: 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/GoogleMapsCompatible/{z}/{y}/{x}.jpg',
        maxZoom: 18,
        maxNativeZoom: 14,
      },
    ],
    exportLayers: [
      {
        url: 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/GoogleMapsCompatible/{z}/{y}/{x}.jpg',
        maxZoom: 18,
        maxNativeZoom: 14,
      },
    ],
    fallbackId: 'terrain',
  },
  hybrid: {
    id: 'hybrid',
    label: 'Híbrido',
    shortLabel: 'Híbrido',
    providerName: 'EOX Sentinel-2 Cloudless 2024 + EOX Overlay Bright',
    shortDesc: 'Imagen satelital Sentinel-2 con red vial y etiquetas abiertas (EOX / OSM)',
    attributionHtml:
      '<a href="https://s2maps.eu" target="_blank" rel="noopener noreferrer">Sentinel-2 cloudless 2024</a> &amp; Overlay by <a href="https://eox.at" target="_blank" rel="noopener noreferrer">EOX</a> (Copernicus / <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OSM</a> · CC BY 4.0)',
    attributionPlain: 'Mapa base: Sentinel-2 cloudless 2024 + EOX Overlay (Copernicus / OSM)',
    exportAttributionPlain: 'Mapa base: Sentinel-2 cloudless 2024 + EOX Overlay (Copernicus / OSM)',
    isDark: true,
    layers: [
      {
        url: 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/GoogleMapsCompatible/{z}/{y}/{x}.jpg',
        maxZoom: 18,
        maxNativeZoom: 14,
      },
      {
        url: 'https://tiles.maps.eox.at/wmts/1.0.0/overlay_bright_3857/default/GoogleMapsCompatible/{z}/{y}/{x}.png',
        maxZoom: 18,
        maxNativeZoom: 14,
        opacity: 0.92,
      },
    ],
    exportLayers: [
      {
        url: 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/GoogleMapsCompatible/{z}/{y}/{x}.jpg',
        maxZoom: 18,
        maxNativeZoom: 14,
      },
      {
        url: 'https://tiles.maps.eox.at/wmts/1.0.0/overlay_bright_3857/default/GoogleMapsCompatible/{z}/{y}/{x}.png',
        maxZoom: 18,
        maxNativeZoom: 14,
        opacity: 0.92,
      },
    ],
    fallbackId: 'satellite',
  },
  roadmap: {
    id: 'roadmap',
    label: 'Mapa OSM',
    shortLabel: 'Mapa',
    providerName: 'OpenStreetMap Standard (Exportación vía EOX OSM)',
    shortDesc: 'Cartografía vial y localidades de OpenStreetMap (ODbL, sin clave API)',
    attributionHtml:
      '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors (ODbL)',
    attributionPlain: 'Mapa base: © OpenStreetMap contributors (ODbL)',
    exportAttributionPlain: 'Mapa base: © OpenStreetMap contributors vía EOX Maps (ODbL / CC BY 4.0)',
    isDark: false,
    layers: [
      {
        url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
        maxZoom: 18,
        maxNativeZoom: 18,
      },
    ],
    // Respects OSMF Tile Usage Policy (avoids batch canvas scraping against tile.openstreetmap.org)
    exportLayers: [
      {
        url: 'https://tiles.maps.eox.at/wmts/1.0.0/osm_3857/default/GoogleMapsCompatible/{z}/{y}/{x}.jpg',
        maxZoom: 18,
        maxNativeZoom: 14,
      },
    ],
    fallbackId: 'terrain',
  },
  none: {
    id: 'none',
    label: 'Sin mapa base',
    shortLabel: 'Sin mapa',
    providerName: 'Fondo blanco temático (local)',
    shortDesc: 'Fondo blanco puro para visualizar y exportar exclusivamente las capas temáticas',
    attributionHtml: 'Solo capas temáticas (CONANP / CONAFOR)',
    attributionPlain: 'Mapa base: Sin mapa base (fondo blanco temático)',
    exportAttributionPlain: 'Mapa base: Sin mapa base (fondo blanco temático)',
    isDark: false,
    isBlankWhite: true,
    layers: [],
    exportLayers: [],
    fallbackId: null,
  },
};

/**
 * Secondary open-access mirror specifically for OSM Standard failover inside the live viewer
 * before falling back to EOX Terrain Light or Sin mapa base.
 */
export const OSM_LIVE_MIRROR_LAYER: OpenBasemapLayerSpec = {
  url: 'https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png',
  subdomains: ['a', 'b', 'c'],
  maxZoom: 18,
  maxNativeZoom: 18,
};

export const INTERACTIVE_BASEMAP_ORDER: MapBaseType[] = [
  'terrain',
  'topo',
  'satellite',
  'hybrid',
  'roadmap',
  'none',
];
