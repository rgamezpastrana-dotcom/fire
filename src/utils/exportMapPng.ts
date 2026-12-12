import {
  BUFFER_3KM_OUTER_PATH,
  BUFFER_BOUNDS,
  BUFFER_RING_AREA_HA,
  COFRE_LANDMARKS,
  PARK_AREA_HA,
  PARK_PERIMETER_KM,
  PARK_POLYGON_PATH,
  RISK_COLORS,
  TOTAL_STUDY_AREA_HA,
} from '../data/cofrePeroteGeo';
import type {
  DatasetSourceInfo,
  ExportBaseMapType,
  FilterState,
  LayerVisibility,
  RiskHexCell,
  WildfireRecord,
} from '../types/wildfire';
import {
  buildFilterFilenameSlug,
  computeKpis,
  filterWildfires,
  type KpiSummary,
} from './analytics';

export interface MapExportPayload {
  incidents: WildfireRecord[];
  riskCells: RiskHexCell[];
  layers: LayerVisibility;
  filters: FilterState;
  kpis: KpiSummary;
  sourceInfo: DatasetSourceInfo;
  baseMapType: ExportBaseMapType;
}

export const EXPORT_BASEMAP_METADATA: Record<
  ExportBaseMapType,
  {
    label: string;
    shortDesc: string;
    attribution: string;
    isDark: boolean;
    tileLayers: string[];
  }
> = {
  terrain: {
    label: 'Terreno',
    shortDesc: 'Relieve topográfico, curvas de nivel e hidrografía',
    attribution: 'Mapa base: Esri World Topo Map',
    isDark: false,
    tileLayers: [
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    ],
  },
  satellite: {
    label: 'Satélite',
    shortDesc: 'Imagen satelital de alta resolución de cobertura forestal',
    attribution: 'Mapa base: Esri World Imagery',
    isDark: true,
    tileLayers: [
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    ],
  },
  hybrid: {
    label: 'Híbrido',
    shortDesc: 'Imagen satelital con etiquetas de localidades y caminos',
    attribution: 'Mapa base: Esri World Imagery & Reference',
    isDark: true,
    tileLayers: [
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
      'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
    ],
  },
  roadmap: {
    label: 'Mapa',
    shortDesc: 'Cartografía vial, límites y localidades sobre fondo claro',
    attribution: 'Mapa base: Esri World Street Map',
    isDark: false,
    tileLayers: [
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    ],
  },
  cartographic: {
    label: 'Cartográfico limpio',
    shortDesc: 'Fondo vectorial minimalista optimizado para impresión académica',
    attribution: 'Mapa base: Relieve cartográfico vectorial (PNCP)',
    isDark: false,
    tileLayers: [],
  },
};

// 300 DPI in pixels per meter: 300 / 0.0254 = 11811.0236 -> 11811
const PIXELS_PER_METER_300_DPI = 11811;

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * Injects a valid PNG pHYs chunk encoding 300 × 300 DPI (11,811 px/m, unit=1)
 * immediately after the IHDR chunk so desktop GIS/DTP tools read native 300 DPI metadata.
 */
function injectPng300DpiMetadata(pngBytes: Uint8Array): Uint8Array {
  const insertOffset = 33;
  if (pngBytes.length < insertOffset) return pngBytes;

  const physChunk = new Uint8Array(21);
  const view = new DataView(physChunk.buffer);
  view.setUint32(0, 9, false);
  physChunk[4] = 0x70; // p
  physChunk[5] = 0x48; // H
  physChunk[6] = 0x59; // Y
  physChunk[7] = 0x73; // s
  view.setUint32(8, PIXELS_PER_METER_300_DPI, false);
  view.setUint32(12, PIXELS_PER_METER_300_DPI, false);
  physChunk[16] = 1; // meter

  const crcValue = crc32(physChunk.subarray(4, 17));
  view.setUint32(17, crcValue, false);

  const output = new Uint8Array(pngBytes.length + physChunk.length);
  output.set(pngBytes.subarray(0, insertOffset), 0);
  output.set(physChunk, insertOffset);
  output.set(pngBytes.subarray(insertOffset), insertOffset + physChunk.length);
  return output;
}

// Spherical Web Mercator (EPSG:3857) normalized [0..1] world coordinates
function lngToMercX(lng: number): number {
  return (lng + 180) / 360;
}

function latToMercY(lat: number): number {
  const rad = (lat * Math.PI) / 180;
  return (1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2;
}

function mercXToLng(mx: number): number {
  return mx * 360 - 180;
}

function mercYToLat(my: number): number {
  const n = Math.PI - 2 * Math.PI * my;
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
}

function loadCorsImage(url: string, timeoutMs = 6500): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    let settled = false;
    const finish = (result: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(result);
    };
    const timer = window.setTimeout(() => finish(null), timeoutMs);
    img.onload = () => finish(img);
    img.onerror = () => finish(null);
    img.src = url;
  });
}

function formatDms(deg: number, isLat: boolean): string {
  const hemi = isLat ? (deg >= 0 ? 'N' : 'S') : deg >= 0 ? 'E' : 'O';
  const abs = Math.abs(deg);
  const d = Math.floor(abs);
  const m = Math.round((abs - d) * 60);
  if (m === 60) return `${d + 1}°00' ${hemi}`;
  return `${d}°${String(m).padStart(2, '0')}' ${hemi}`;
}

export function describeActiveFilters(filters: FilterState): string[] {
  const period =
    filters.selectedYear !== null
      ? `Año ${filters.selectedYear}`
      : `${filters.yearMin}–${filters.yearMax}`;
  const zoneLabel =
    filters.zone === 'all'
      ? 'Parque Nacional + Buffer 3 km'
      : filters.zone === 'parque'
        ? 'Solo Interior Parque Nacional'
        : 'Solo Buffer 3 km';
  const seasonLabel =
    filters.season === 'all'
      ? 'Todo el año'
      : filters.season === 'estiaje'
        ? 'Estiaje crítico (Feb–May)'
        : filters.season === 'secas'
          ? 'Secas (Nov–Ene)'
          : 'Lluvias (Jun–Oct)';
  const munLabel = filters.municipality === 'all' ? 'Todos' : filters.municipality;
  const causeLabel = filters.cause === 'all' ? 'Todas' : filters.cause;
  const haLabel = filters.minHectares > 0 ? `≥ ${filters.minHectares} ha` : 'Sin mínimo';

  return [
    `Periodo: ${period} · Temporada: ${seasonLabel}`,
    `Zona: ${zoneLabel} · Municipio: ${munLabel}`,
    `Causa: ${causeLabel} · Superficie: ${haLabel}`,
  ];
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Renders the publication-grade cartographic map of Parque Nacional Cofre de Perote + 3 km buffer
 * using exact Web Mercator (EPSG:3857) alignment so chosen basemap tiles (Terreno, Satélite,
 * Híbrido, Mapa, o Cartográfico limpio) match every polygon, buffer, KDE hexagon, and marker
 * to sub-pixel precision.
 */
async function renderCartographicCanvas(
  payload: MapExportPayload,
  width: number,
  height: number,
  includeCartouche: boolean
): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo inicializar el contexto gráfico para exportar el mapa.');
  }

  const s = width / 3508; // 1.0 at A4 300 DPI
  const { incidents: rawIncidents, riskCells, layers, filters, sourceInfo, baseMapType } = payload;
  const incidents = filterWildfires(rawIncidents, filters);
  const kpis = computeKpis(incidents);
  const baseMeta = EXPORT_BASEMAP_METADATA[baseMapType] ?? EXPORT_BASEMAP_METADATA.terrain;

  // Sheet background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  const margin = Math.round(92 * s);
  const cartoucheW = includeCartouche ? Math.round(910 * s) : 0;
  const gap = includeCartouche ? Math.round(64 * s) : 0;
  const labelPad = Math.round(74 * s);
  const mapX = margin + labelPad;
  const mapY = margin + labelPad;
  const mapW = width - margin * 2 - labelPad * 2 - cartoucheW - gap;
  const mapH = height - margin * 2 - labelPad * 2;

  // Compute Web Mercator viewport bounds covering BUFFER_BOUNDS with comfortable cartographic padding
  const padLat = 0.014;
  const padLng = 0.015;
  let minMX = lngToMercX(BUFFER_BOUNDS.west - padLng);
  let maxMX = lngToMercX(BUFFER_BOUNDS.east + padLng);
  let minMY = latToMercY(BUFFER_BOUNDS.north + padLat); // north = smaller Mercator Y
  let maxMY = latToMercY(BUFFER_BOUNDS.south - padLat); // south = larger Mercator Y

  const mercW = maxMX - minMX;
  const mercH = maxMY - minMY;
  const mapAspect = mapW / mapH;
  const mercAspect = mercW / mercH;

  if (mercAspect > mapAspect) {
    const targetH = mercW / mapAspect;
    const extra = (targetH - mercH) / 2;
    minMY -= extra;
    maxMY += extra;
  } else {
    const targetW = mercH * mapAspect;
    const extra = (targetW - mercW) / 2;
    minMX -= extra;
    maxMX += extra;
  }

  const minLng = mercXToLng(minMX);
  const maxLng = mercXToLng(maxMX);
  const maxLat = mercYToLat(minMY);
  const minLat = mercYToLat(maxMY);

  const project = (lat: number, lng: number) => ({
    x: mapX + ((lngToMercX(lng) - minMX) / (maxMX - minMX)) * mapW,
    y: mapY + ((latToMercY(lat) - minMY) / (maxMY - minMY)) * mapH,
  });

  // Ground scale at central latitude (~19.5° N) for exact graphic scale bar
  const metersPerWorldUnit = 40075016.686 * Math.cos((19.5 * Math.PI) / 180);
  const mapWidthKm = ((maxMX - minMX) * metersPerWorldUnit) / 1000;
  const pxPerKm = mapW / mapWidthKm;

  // Clip inside map neatline
  ctx.save();
  ctx.beginPath();
  ctx.rect(mapX, mapY, mapW, mapH);
  ctx.clip();

  // Fallback topographic / dark base fill (also used directly for 'cartographic' mode)
  const summitPt = project(19.4942, -97.1478);
  const bgGrad = ctx.createRadialGradient(
    summitPt.x,
    summitPt.y,
    40 * s,
    summitPt.x,
    summitPt.y,
    mapW * 0.72
  );
  if (baseMeta.isDark) {
    bgGrad.addColorStop(0, '#1E293B');
    bgGrad.addColorStop(1, '#0F172A');
  } else {
    bgGrad.addColorStop(0, '#E8EFEA');
    bgGrad.addColorStop(0.35, '#EFF4F0');
    bgGrad.addColorStop(0.75, '#F5F7F4');
    bgGrad.addColorStop(1, '#F8FAFC');
  }
  ctx.fillStyle = bgGrad;
  ctx.fillRect(mapX, mapY, mapW, mapH);

  // Fetch and draw real Web Mercator basemap tiles matching the selected base map
  let drewTiles = false;
  if (baseMeta.tileLayers.length > 0) {
    // Choose optimal tile zoom: z=14 for 300 DPI print (~2300 px native), z=13 for compact PDF preview
    const zoom = width >= 2600 ? 14 : 13;
    const numTiles = Math.pow(2, zoom);
    const xMin = Math.max(0, Math.floor(minMX * numTiles));
    const xMax = Math.min(numTiles - 1, Math.floor(maxMX * numTiles));
    const yMin = Math.max(0, Math.floor(minMY * numTiles));
    const yMax = Math.min(numTiles - 1, Math.floor(maxMY * numTiles));

    const tileCoords: Array<{ x: number; y: number }> = [];
    for (let tx = xMin; tx <= xMax; tx++) {
      for (let ty = yMin; ty <= yMax; ty++) {
        tileCoords.push({ x: tx, y: ty });
      }
    }

    for (const template of baseMeta.tileLayers) {
      const images = await Promise.all(
        tileCoords.map(({ x, y }) => {
          const url = template
            .replace('{z}', String(zoom))
            .replace('{y}', String(y))
            .replace('{x}', String(x));
          return loadCorsImage(url);
        })
      );

      images.forEach((img, idx) => {
        if (!img) return;
        drewTiles = true;
        const { x, y } = tileCoords[idx];
        const tLeft = mapX + ((x / numTiles - minMX) / (maxMX - minMX)) * mapW;
        const tRight = mapX + (((x + 1) / numTiles - minMX) / (maxMX - minMX)) * mapW;
        const tTop = mapY + ((y / numTiles - minMY) / (maxMY - minMY)) * mapH;
        const tBottom = mapY + (((y + 1) / numTiles - minMY) / (maxMY - minMY)) * mapH;
        // Slight 0.6px overlap eliminates sub-pixel hairline seams between adjacent raster tiles
        ctx.drawImage(img, tLeft, tTop, tRight - tLeft + 0.6, tBottom - tTop + 0.6);
      });
    }
  }

  // Subtle contour guides if using clean 'cartographic' mode or if offline fallback occurred
  if (!drewTiles) {
    ctx.strokeStyle = baseMeta.isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(100, 116, 139, 0.16)';
    ctx.lineWidth = 1.5 * s;
    [1.2, 2.5, 4.1].forEach((rKm) => {
      ctx.beginPath();
      ctx.ellipse(
        summitPt.x,
        summitPt.y,
        rKm * pxPerKm * 0.85,
        rKm * pxPerKm * 1.12,
        -0.15,
        0,
        Math.PI * 2
      );
      ctx.stroke();
    });
  }

  // Graticule lines every 0.05° (3 arcminutes)
  const latStep = 0.05;
  const lngStep = 0.05;
  const latTicks: number[] = [];
  const lngTicks: number[] = [];

  ctx.strokeStyle = baseMeta.isDark
    ? 'rgba(255, 255, 255, 0.28)'
    : 'rgba(100, 116, 139, 0.34)';
  ctx.lineWidth = 1.2 * s;
  ctx.setLineDash([6 * s, 6 * s]);

  for (let lat = Math.ceil(minLat / latStep) * latStep; lat < maxLat; lat += latStep) {
    latTicks.push(lat);
    const p = project(lat, minLng);
    ctx.beginPath();
    ctx.moveTo(mapX, p.y);
    ctx.lineTo(mapX + mapW, p.y);
    ctx.stroke();
  }
  for (let lng = Math.ceil(minLng / lngStep) * lngStep; lng < maxLng; lng += lngStep) {
    lngTicks.push(lng);
    const p = project(minLat, lng);
    ctx.beginPath();
    ctx.moveTo(p.x, mapY);
    ctx.lineTo(p.x, mapY + mapH);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  const tracePath = (coords: Array<{ lat: number; lng: number }>) => {
    coords.forEach((pt, i) => {
      const p = project(pt.lat, pt.lng);
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
  };

  const isParkMuted = filters.zone === 'buffer_3km';
  const isBufferMuted = filters.zone === 'parque';

  // Layer 1: 3 km Geodesic Buffer Annular Ring
  if (layers.buffer3km) {
    if (!isBufferMuted) {
      ctx.beginPath();
      tracePath(BUFFER_3KM_OUTER_PATH);
      tracePath(PARK_POLYGON_PATH);
      ctx.fillStyle = baseMeta.isDark
        ? 'rgba(251, 191, 36, 0.16)'
        : 'rgba(217, 119, 6, 0.12)';
      ctx.fill('evenodd');
    }

    // Dashed outer 3 km perimeter (reference-only opacity if filtered strictly to Park)
    ctx.save();
    ctx.globalAlpha = isBufferMuted ? 0.35 : 0.95;
    ctx.beginPath();
    tracePath(BUFFER_3KM_OUTER_PATH);
    ctx.strokeStyle = baseMeta.isDark ? '#FBBF24' : '#B45309';
    ctx.lineWidth = (isBufferMuted ? 3.0 : 4.6) * s;
    ctx.setLineDash([18 * s, 11 * s]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // Layer 2: KDE Hexagonal Risk Surface (strictly scoped to active zone filter)
  const scopedRiskCells =
    filters.zone === 'all'
      ? riskCells
      : riskCells.filter((cell) => cell.zone === filters.zone);

  if (layers.riskHeatmap && scopedRiskCells.length > 0) {
    for (const cell of scopedRiskCells) {
      const palette = RISK_COLORS[cell.riskLevel];
      const alpha =
        cell.riskLevel === 'Muy Alto'
          ? 0.56
          : cell.riskLevel === 'Alto'
            ? 0.46
            : cell.riskLevel === 'Medio'
              ? 0.36
              : cell.riskLevel === 'Moderado'
                ? 0.25
                : 0.16;

      ctx.beginPath();
      tracePath(cell.path);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = palette.fill;
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = baseMeta.isDark ? 0.45 : 0.32;
      ctx.strokeStyle = baseMeta.isDark ? '#FFFFFF' : palette.stroke;
      ctx.lineWidth = 1.4 * s;
      ctx.stroke();
      ctx.restore();
    }
  }

  // Layer 3: Official CONANP Park Polygon
  if (layers.parkPolygon) {
    ctx.save();
    ctx.beginPath();
    tracePath(PARK_POLYGON_PATH);
    if (!isParkMuted) {
      ctx.fillStyle = baseMeta.isDark
        ? 'rgba(45, 212, 191, 0.13)'
        : 'rgba(15, 118, 110, 0.11)';
      ctx.fill();
    }
    ctx.globalAlpha = isParkMuted ? 0.5 : 0.96;
    ctx.strokeStyle = baseMeta.isDark ? '#2DD4BF' : '#0F766E';
    ctx.lineWidth = (isParkMuted ? 3.4 : 5.2) * s;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();
  }

  // Layer 4: Wildfire Incidence Points
  if (layers.firePoints) {
    const sortedInc = [...incidents].sort((a, b) => a.hectareasTotal - b.hectareasTotal);
    for (const inc of sortedInc) {
      const p = project(inc.lat, inc.lng);
      let color = '#D97706';
      let radius = 8.5 * s;
      if (inc.hectareasTotal >= 100) {
        color = '#991B1B';
        radius = 19 * s;
      } else if (inc.hectareasTotal >= 40) {
        color = '#DC2626';
        radius = 15 * s;
      } else if (inc.hectareasTotal >= 15) {
        color = '#EA580C';
        radius = 11.5 * s;
      }

      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.92;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = (inc.destacado ? 3.4 : 2.2) * s;
      ctx.stroke();
    }
  }

  // Layer 5: Reference Landmarks
  if (layers.landmarks) {
    ctx.font = `600 ${Math.round(23 * s)}px "DM Sans", sans-serif`;
    for (const lm of COFRE_LANDMARKS) {
      const p = project(lm.lat, lm.lng);
      const isSummit = lm.category === 'cumbre';

      ctx.beginPath();
      if (isSummit) {
        const tri = 13 * s;
        ctx.moveTo(p.x, p.y - tri);
        ctx.lineTo(p.x + tri, p.y + tri * 0.85);
        ctx.lineTo(p.x - tri, p.y + tri * 0.85);
        ctx.closePath();
        ctx.fillStyle = '#0F172A';
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2.6 * s;
        ctx.stroke();
      } else {
        ctx.arc(p.x, p.y, 6.5 * s, 0, Math.PI * 2);
        ctx.fillStyle = '#0F172A';
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2.4 * s;
        ctx.stroke();
      }

      const labelText = isSummit ? `${lm.name} (${lm.elevationMsnm} m)` : lm.name;
      const metrics = ctx.measureText(labelText);
      const padX = 11 * s;
      const boxW = metrics.width + padX * 2;
      const boxH = 34 * s;
      let lx = p.x + 14 * s;
      if (lx + boxW > mapX + mapW - 14 * s) {
        lx = p.x - boxW - 14 * s;
      }
      const ly = p.y - boxH / 2;

      drawRoundedRect(ctx, lx, ly, boxW, boxH, 6 * s);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
      ctx.fill();
      if (baseMeta.isDark) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = 1.2 * s;
        ctx.stroke();
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.textBaseline = 'middle';
      ctx.fillText(labelText, lx + padX, ly + boxH / 2 + 1 * s);
    }
  }

  // In-map Graphic Scale Bar (bottom-left inside neatline)
  const scaleKm = 6;
  const scalePx = scaleKm * pxPerKm;
  const sbX = mapX + 36 * s;
  const sbY = mapY + mapH - 66 * s;
  const sbBoxW = scalePx + 54 * s;
  const sbBoxH = 52 * s;

  drawRoundedRect(ctx, sbX - 18 * s, sbY - 14 * s, sbBoxW, sbBoxH, 8 * s);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.fill();
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1.5 * s;
  ctx.stroke();

  const segCount = 3;
  const segW = scalePx / segCount;
  for (let i = 0; i < segCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#0F172A' : '#FFFFFF';
    ctx.fillRect(sbX + i * segW, sbY + 14 * s, segW, 10 * s);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.5 * s;
    ctx.strokeRect(sbX + i * segW, sbY + 14 * s, segW, 10 * s);
  }
  ctx.fillStyle = '#0F172A';
  ctx.font = `500 ${Math.round(19 * s)}px "IBM Plex Mono", monospace`;
  ctx.textBaseline = 'bottom';
  ctx.textAlign = 'center';
  for (let i = 0; i <= segCount; i++) {
    const label = i === segCount ? `${i * 2} km` : `${i * 2}`;
    ctx.fillText(label, sbX + i * segW, sbY + 10 * s);
  }
  ctx.textAlign = 'left';

  // North Arrow (top-right inside neatline)
  const naX = mapX + mapW - 58 * s;
  const naY = mapY + 66 * s;
  ctx.beginPath();
  ctx.arc(naX, naY, 36 * s, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.fill();
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1.5 * s;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(naX, naY - 22 * s);
  ctx.lineTo(naX + 10 * s, naY + 12 * s);
  ctx.lineTo(naX, naY + 4 * s);
  ctx.closePath();
  ctx.fillStyle = '#0F172A';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(naX, naY - 22 * s);
  ctx.lineTo(naX - 10 * s, naY + 12 * s);
  ctx.lineTo(naX, naY + 4 * s);
  ctx.closePath();
  ctx.fillStyle = '#94A3B8';
  ctx.fill();

  ctx.fillStyle = '#0F172A';
  ctx.font = `700 ${Math.round(18 * s)}px "Plus Jakarta Sans", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('N', naX, naY + 12 * s);
  ctx.textAlign = 'left';

  // Discreet In-Map Author Credit (bottom-right inside neatline)
  const creditText = 'R Gamez-Pastrana · Universidad Veracruzana';
  ctx.font = `400 ${Math.round(15 * s)}px "DM Sans", sans-serif`;
  const creditPadX = 11 * s;
  const creditBoxH = 26 * s;
  const creditBoxW = ctx.measureText(creditText).width + creditPadX * 2;
  const creditX = mapX + mapW - creditBoxW - 16 * s;
  const creditY = mapY + mapH - creditBoxH - 16 * s;

  drawRoundedRect(ctx, creditX, creditY, creditBoxW, creditBoxH, 5 * s);
  ctx.fillStyle = baseMeta.isDark
    ? 'rgba(15, 23, 42, 0.56)'
    : 'rgba(255, 255, 255, 0.78)';
  ctx.fill();
  ctx.fillStyle = baseMeta.isDark
    ? 'rgba(226, 232, 240, 0.85)'
    : 'rgba(71, 85, 105, 0.85)';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(creditText, creditX + creditPadX, creditY + creditBoxH / 2 + 0.5 * s);
  ctx.textBaseline = 'top';

  ctx.restore(); // End map clip

  // Outer Neatline Frame
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 3 * s;
  ctx.strokeRect(mapX, mapY, mapW, mapH);

  // Graticule Coordinate Labels around neatline edges
  ctx.fillStyle = '#475569';
  ctx.font = `500 ${Math.round(21 * s)}px "IBM Plex Mono", monospace`;
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2 * s;

  for (const lat of latTicks) {
    const p = project(lat, minLng);
    const lbl = formatDms(lat, true);
    ctx.beginPath();
    ctx.moveTo(mapX - 10 * s, p.y);
    ctx.lineTo(mapX, p.y);
    ctx.stroke();
    ctx.save();
    ctx.translate(mapX - 24 * s, p.y);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(lbl, 0, 0);
    ctx.restore();

    ctx.beginPath();
    ctx.moveTo(mapX + mapW, p.y);
    ctx.lineTo(mapX + mapW + 10 * s, p.y);
    ctx.stroke();
  }

  for (const lng of lngTicks) {
    const p = project(minLat, lng);
    const lbl = formatDms(lng, false);
    ctx.beginPath();
    ctx.moveTo(p.x, mapY - 10 * s);
    ctx.lineTo(p.x, mapY);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(lbl, p.x, mapY - 18 * s);

    ctx.beginPath();
    ctx.moveTo(p.x, mapY + mapH);
    ctx.lineTo(p.x, mapY + mapH + 10 * s);
    ctx.stroke();
    ctx.textBaseline = 'top';
    ctx.fillText(lbl, p.x, mapY + mapH + 18 * s);
  }
  ctx.textAlign = 'left';

  // Side Cartouche Panel for 300 DPI Print Layout
  if (includeCartouche) {
    const cx = mapX + mapW + labelPad + gap * 0.5;
    const cy = mapY;
    const cw = cartoucheW;
    const ch = mapH;

    drawRoundedRect(ctx, cx, cy, cw, ch, 16 * s);
    ctx.fillStyle = '#F8FAFC';
    ctx.fill();
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 2.5 * s;
    ctx.stroke();

    const px = cx + 46 * s;
    const innerW = cw - 92 * s;
    let curY = cy + 52 * s;

    ctx.fillStyle = '#0F766E';
    ctx.font = `600 ${Math.round(22 * s)}px "DM Sans", sans-serif`;
    ctx.textBaseline = 'top';
    ctx.fillText('ATLAS DE INCENDIOS FORESTALES · CONAFOR', px, curY);
    curY += 36 * s;

    ctx.fillStyle = '#0F172A';
    ctx.font = `700 ${Math.round(44 * s)}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText('Parque Nacional', px, curY);
    curY += 54 * s;
    ctx.fillText('Cofre de Perote', px, curY);
    curY += 62 * s;

    const scopeLine1 =
      filters.zone === 'parque'
        ? 'Filtro espacial: Solo Interior PNCP (cota 3,000 m)'
        : filters.zone === 'buffer_3km'
          ? 'Filtro espacial: Solo Buffer geodésico de 3.0 km'
          : 'Poligonal oficial (cota 3,000 msnm) y buffer';
    const scopeLine2 =
      filters.zone === 'all'
        ? `geodésico de 3.0 km · Base: ${baseMeta.label}`
        : `Mapa base: ${baseMeta.label}`;
    ctx.fillStyle = '#475569';
    ctx.font = `400 ${Math.round(24 * s)}px "DM Sans", sans-serif`;
    ctx.fillText(scopeLine1, px, curY);
    curY += 32 * s;
    ctx.fillText(scopeLine2, px, curY);
    curY += 48 * s;

    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 2 * s;
    ctx.beginPath();
    ctx.moveTo(px, curY);
    ctx.lineTo(px + innerW, curY);
    ctx.stroke();
    curY += 34 * s;

    // KPI Grid
    ctx.fillStyle = '#0F172A';
    ctx.font = `700 ${Math.round(24 * s)}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText('Resumen de la Selección Activa', px, curY);
    curY += 42 * s;

    const kpiItems = [
      {
        label: 'Incendios registrados',
        value: kpis.totalIncidents.toLocaleString('es-MX'),
        sub: `${kpis.parkIncidents} PNCP · ${kpis.bufferIncidents} Buffer`,
        color: '#0F172A',
      },
      {
        label: 'Superficie afectada',
        value: `${kpis.totalHectares.toLocaleString('es-MX')} ha`,
        sub: `Prom. ${kpis.avgHectaresPerFire} ha/evento`,
        color: '#B91C1C',
      },
      {
        label: 'Año de mayor incidencia',
        value: kpis.peakYear ? String(kpis.peakYear) : '—',
        sub: `${kpis.peakYearCount} eventos · ${kpis.peakYearHectares} ha`,
        color: '#0F172A',
      },
      {
        label: 'Presión en Buffer 3 km',
        value: `${kpis.bufferSharePct}%`,
        sub: `vs ${kpis.parkSharePct}% en interior PNCP`,
        color: '#B45309',
      },
    ];

    const colW = (innerW - 24 * s) / 2;
    kpiItems.forEach((item, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const bx = px + col * (colW + 24 * s);
      const by = curY + row * 144 * s;

      drawRoundedRect(ctx, bx, by, colW, 126 * s, 10 * s);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1.8 * s;
      ctx.stroke();

      ctx.fillStyle = '#64748B';
      ctx.font = `500 ${Math.round(20 * s)}px "DM Sans", sans-serif`;
      ctx.fillText(item.label, bx + 18 * s, by + 16 * s);

      ctx.fillStyle = item.color;
      ctx.font = `600 ${Math.round(36 * s)}px "IBM Plex Mono", monospace`;
      ctx.fillText(item.value, bx + 18 * s, by + 46 * s);

      ctx.fillStyle = '#64748B';
      ctx.font = `400 ${Math.round(18 * s)}px "IBM Plex Mono", monospace`;
      ctx.fillText(item.sub, bx + 18 * s, by + 92 * s);
    });
    curY += 304 * s;

    // Active Filters
    ctx.fillStyle = '#0F172A';
    ctx.font = `700 ${Math.round(23 * s)}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText('Filtros Aplicados', px, curY);
    curY += 34 * s;

    ctx.fillStyle = '#475569';
    ctx.font = `400 ${Math.round(21 * s)}px "DM Sans", sans-serif`;
    for (const line of describeActiveFilters(filters)) {
      ctx.fillText(line, px, curY);
      curY += 30 * s;
    }
    curY += 24 * s;

    ctx.strokeStyle = '#CBD5E1';
    ctx.beginPath();
    ctx.moveTo(px, curY);
    ctx.lineTo(px + innerW, curY);
    ctx.stroke();
    curY += 34 * s;

    // Symbology Legend
    ctx.fillStyle = '#0F172A';
    ctx.font = `700 ${Math.round(24 * s)}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText('Simbología Cartográfica', px, curY);
    curY += 44 * s;

    ctx.fillStyle = 'rgba(15, 118, 110, 0.14)';
    ctx.fillRect(px, curY, 44 * s, 26 * s);
    ctx.strokeStyle = '#0F766E';
    ctx.lineWidth = 4 * s;
    ctx.strokeRect(px, curY, 44 * s, 26 * s);
    ctx.fillStyle = '#1E293B';
    ctx.font = `500 ${Math.round(22 * s)}px "DM Sans", sans-serif`;
    ctx.fillText(
      `Poligonal oficial PNCP (${PARK_AREA_HA.toLocaleString('es-MX')} ha)`,
      px + 60 * s,
      curY + 1 * s
    );
    curY += 44 * s;

    ctx.fillStyle = 'rgba(217, 119, 6, 0.14)';
    ctx.fillRect(px, curY, 44 * s, 26 * s);
    ctx.strokeStyle = '#B45309';
    ctx.lineWidth = 3.5 * s;
    ctx.setLineDash([8 * s, 5 * s]);
    ctx.strokeRect(px, curY, 44 * s, 26 * s);
    ctx.setLineDash([]);
    ctx.fillStyle = '#1E293B';
    ctx.fillText(
      `Buffer geodésico 3.0 km (${BUFFER_RING_AREA_HA.toLocaleString('es-MX')} ha)`,
      px + 60 * s,
      curY + 1 * s
    );
    curY += 54 * s;

    // KDE Risk Ramp
    ctx.fillStyle = '#334155';
    ctx.font = `600 ${Math.round(21 * s)}px "DM Sans", sans-serif`;
    ctx.fillText('Índice de Densidad de Riesgo (Malla KDE 0.85 km)', px, curY);
    curY += 34 * s;

    const tiers = ['Bajo', 'Moderado', 'Medio', 'Alto', 'Muy Alto'] as const;
    const rampW = (innerW - 24 * s) / 5;
    tiers.forEach((tier, i) => {
      const rx = px + i * (rampW + 6 * s);
      ctx.fillStyle = RISK_COLORS[tier].fill;
      ctx.globalAlpha = 0.72;
      ctx.fillRect(rx, curY, rampW, 24 * s);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#475569';
      ctx.font = `500 ${Math.round(18 * s)}px "DM Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(tier === 'Muy Alto' ? 'Crítico' : tier, rx + rampW / 2, curY + 32 * s);
    });
    ctx.textAlign = 'left';
    curY += 76 * s;

    // Fire Proportional Symbols
    ctx.fillStyle = '#334155';
    ctx.font = `600 ${Math.round(21 * s)}px "DM Sans", sans-serif`;
    ctx.fillText('Incidencia histórica CONAFOR (superficie afectada)', px, curY);
    curY += 42 * s;

    const sizeSamples = [
      { r: 8.5 * s, color: '#D97706', label: '< 15 ha' },
      { r: 11.5 * s, color: '#EA580C', label: '15–39 ha' },
      { r: 15 * s, color: '#DC2626', label: '40–99 ha' },
      { r: 19 * s, color: '#991B1B', label: '≥ 100 ha' },
    ];
    let sx = px + 18 * s;
    for (const sample of sizeSamples) {
      ctx.beginPath();
      ctx.arc(sx, curY + 4 * s, sample.r, 0, Math.PI * 2);
      ctx.fillStyle = sample.color;
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.2 * s;
      ctx.stroke();

      ctx.fillStyle = '#334155';
      ctx.font = `500 ${Math.round(19 * s)}px "IBM Plex Mono", monospace`;
      ctx.textBaseline = 'middle';
      ctx.fillText(sample.label, sx + sample.r + 10 * s, curY + 4 * s);
      sx += 196 * s;
    }
    ctx.textBaseline = 'top';

    // Technical Metadata Footer
    const footY = cy + ch - 246 * s;
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 2 * s;
    ctx.beginPath();
    ctx.moveTo(px, footY);
    ctx.lineTo(px + innerW, footY);
    ctx.stroke();

    ctx.fillStyle = '#475569';
    ctx.font = `500 ${Math.round(17.5 * s)}px "IBM Plex Mono", monospace`;
    const todayStr = new Date().toLocaleDateString('es-MX', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
    const metaLines = [
      `CRS: EPSG:3857 / Retícula WGS84 · 300 DPI (A4)`,
      `${baseMeta.attribution}`,
      `Perímetro PNCP: ${PARK_PERIMETER_KM} km · Total: ${TOTAL_STUDY_AREA_HA.toLocaleString('es-MX')} ha`,
      `Datos: ${sourceInfo.name}`,
      `Emisión: ${todayStr}`,
      `Créditos: R Gamez-Pastrana · Universidad Veracruzana`,
    ];
    metaLines.forEach((mLine, idx) => {
      ctx.fillStyle = idx === metaLines.length - 1 ? '#64748B' : '#475569';
      ctx.fillText(mLine, px, footY + 20 * s + idx * 33 * s);
    });
  }

  return canvas;
}

/**
 * Generates and downloads a publication-grade 300 DPI PNG map (A4 Landscape: 3508 × 2480 px)
 * with embedded PNG pHYs 300 DPI metadata and the user's selected basemap layer.
 */
export async function downloadMapPng300Dpi(payload: MapExportPayload): Promise<void> {
  const canvas = await renderCartographicCanvas(payload, 3508, 2480, true);

  const rawBlob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('No se pudo generar la imagen PNG.'))),
      'image/png'
    );
  });

  const arrayBuffer = await rawBlob.arrayBuffer();
  const dpiEncodedBytes = injectPng300DpiMetadata(new Uint8Array(arrayBuffer));
  const finalBlob = new Blob([dpiEncodedBytes.buffer as ArrayBuffer], { type: 'image/png' });

  const filterSlug = buildFilterFilenameSlug(payload.filters);
  const fileName = `mapa_cofre_perote_${payload.baseMapType}_${filterSlug}_300dpi.png`;

  const url = URL.createObjectURL(finalBlob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Renders a crisp high-resolution map-only image (with the user's chosen basemap)
 * as PNG Data URL for embedding inside the filtered PDF statistics report.
 */
export async function renderMapPreviewForPdf(payload: MapExportPayload): Promise<string> {
  const canvas = await renderCartographicCanvas(payload, 1900, 1220, false);
  return canvas.toDataURL('image/png');
}
