import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  BUFFER_RING_AREA_HA,
  PARK_AREA_HA,
  PARK_PERIMETER_KM,
  TOTAL_STUDY_AREA_HA,
} from '../data/cofrePeroteGeo';
import {
  buildFilterFilenameSlug,
  computeAnnualSeries,
  computeCauseBreakdown,
  computeCriticalSectors,
  computeDistanceGradient,
  computeKpis,
  computeMonthlySeries,
  computeMunicipalityBreakdown,
  computeStratumBreakdown,
  filterWildfires,
  type AnnualStatPoint,
} from './analytics';
import {
  describeActiveFilters,
  EXPORT_BASEMAP_METADATA,
  ExportAbortError,
  renderMapPreviewForPdf,
  type ExportExecutionOptions,
  type MapExportPayload,
} from './exportMapPng';

export interface GeneratedPdfReport {
  blob: Blob;
  blobUrl: string;
  fileName: string;
  pageCount: number;
  usedVectorFallback: boolean;
}

function assertNotAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new ExportAbortError();
  }
}

function yieldToMainThread(): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, 0);
  });
}

/**
 * Renders a crisp high-resolution annual evolution bar + line chart onto an offscreen canvas
 * so the PDF report includes a sharp visual chart alongside the exact tabular series.
 */
function renderAnnualChartDataUrl(series: AnnualStatPoint[]): string {
  const width = 1600;
  const height = 540;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  const padL = 96;
  const padR = 110;
  const padT = 56;
  const padB = 78;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxCount = Math.max(5, ...series.map((s) => s.totalCount));
  const maxHa = Math.max(20, ...series.map((s) => s.totalHa));

  // Horizontal gridlines & left Y axis (counts)
  const gridSteps = 5;
  ctx.font = '500 18px "IBM Plex Mono", monospace';
  for (let i = 0; i <= gridSteps; i++) {
    const ratio = i / gridSteps;
    const y = padT + plotH - ratio * plotH;
    ctx.strokeStyle = i === 0 ? '#94A3B8' : '#E2E8F0';
    ctx.lineWidth = i === 0 ? 2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(padL + plotW, y);
    ctx.stroke();

    ctx.fillStyle = '#475569';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(Math.round(ratio * maxCount)), padL - 14, y);

    ctx.fillStyle = '#B91C1C';
    ctx.textAlign = 'left';
    ctx.fillText(`${Math.round(ratio * maxHa)} ha`, padL + plotW + 14, y);
  }

  // Axis labels
  ctx.fillStyle = '#334155';
  ctx.font = '600 18px "DM Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Incendios (barras apiladas)', padL, 26);

  ctx.fillStyle = '#B91C1C';
  ctx.textAlign = 'right';
  ctx.fillText('Superficie afectada ha (línea)', padL + plotW, 26);

  if (series.length === 0) return canvas.toDataURL('image/png');

  const slotW = plotW / series.length;
  const barW = Math.min(48, slotW * 0.56);

  // Stacked bars (Interior PNCP + Buffer 3 km)
  series.forEach((pt, idx) => {
    const cx = padL + slotW * idx + slotW / 2;
    const bx = cx - barW / 2;
    const parkH = (pt.parqueCount / maxCount) * plotH;
    const bufH = (pt.bufferCount / maxCount) * plotH;

    // Interior PNCP (bottom)
    ctx.fillStyle = '#0F766E';
    ctx.fillRect(bx, padT + plotH - parkH, barW, parkH);

    // Buffer 3 km (top)
    ctx.fillStyle = '#D97706';
    ctx.fillRect(bx, padT + plotH - parkH - bufH, barW, bufH);

    // Year X label
    ctx.fillStyle = '#334155';
    ctx.font = '500 18px "IBM Plex Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(String(pt.anio), cx, padT + plotH + 14);
  });

  // Superficie affected line
  ctx.strokeStyle = '#B91C1C';
  ctx.lineWidth = 4;
  ctx.beginPath();
  series.forEach((pt, idx) => {
    const cx = padL + slotW * idx + slotW / 2;
    const y = padT + plotH - (pt.totalHa / maxHa) * plotH;
    if (idx === 0) ctx.moveTo(cx, y);
    else ctx.lineTo(cx, y);
  });
  ctx.stroke();

  // Line nodes
  series.forEach((pt, idx) => {
    const cx = padL + slotW * idx + slotW / 2;
    const y = padT + plotH - (pt.totalHa / maxHa) * plotH;
    ctx.beginPath();
    ctx.arc(cx, y, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = '#B91C1C';
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.stroke();
  });

  // Legend at bottom
  const legY = height - 22;
  ctx.font = '500 18px "DM Sans", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  ctx.fillStyle = '#0F766E';
  ctx.fillRect(padL, legY - 7, 20, 14);
  ctx.fillStyle = '#1E293B';
  ctx.fillText('Interior Parque Nacional', padL + 28, legY);

  ctx.fillStyle = '#D97706';
  ctx.fillRect(padL + 270, legY - 7, 20, 14);
  ctx.fillStyle = '#1E293B';
  ctx.fillText('Buffer 3 km', padL + 298, legY);

  ctx.strokeStyle = '#B91C1C';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(padL + 440, legY);
  ctx.lineTo(padL + 468, legY);
  ctx.stroke();
  ctx.fillStyle = '#1E293B';
  ctx.fillText('Superficie afectada (ha)', padL + 478, legY);

  try {
    return canvas.toDataURL('image/png');
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

/**
 * Generates a multi-page scientific PDF report containing the active filtered
 * CONAFOR statistics, embedded open-source cartographic map, annual series chart,
 * seasonality, causes, municipality breakdown, edge-effect gradient, critical sectors,
 * and top wildfire events. Returns a previewable Blob + URL without locking the UI.
 */
export async function generateFilteredStatsPdf(
  payload: MapExportPayload,
  options?: ExportExecutionOptions
): Promise<GeneratedPdfReport> {
  assertNotAborted(options?.signal);
  options?.onProgress?.({
    percent: 5,
    message: 'Calculando estadísticas filtradas y series anuales...',
  });
  await yieldToMainThread();

  const { filters, sourceInfo } = payload;
  const incidents = filterWildfires(payload.incidents, filters);
  if (incidents.length === 0) {
    throw new Error(
      'No hay registros de incendios para los filtros seleccionados. Ajusta los criterios e intenta nuevamente.'
    );
  }
  const kpis = computeKpis(incidents);
  const effectiveYearMin = filters.selectedYear ?? Math.min(filters.yearMin, filters.yearMax);
  const effectiveYearMax = filters.selectedYear ?? Math.max(filters.yearMin, filters.yearMax);

  const annualSeries = computeAnnualSeries(incidents, effectiveYearMin, effectiveYearMax);
  const monthlySeries = computeMonthlySeries(incidents, filters.season);
  const causeBreakdown = computeCauseBreakdown(incidents);
  const municipalityBreakdown = computeMunicipalityBreakdown(incidents);
  const stratumBreakdown = computeStratumBreakdown(incidents);
  const distanceGradient = computeDistanceGradient(incidents, filters.zone);
  const allSectors = computeCriticalSectors(incidents);
  const activeSectors = allSectors.filter((s) => s.fireCount > 0);
  const sectors = activeSectors.length > 0 ? activeSectors : allSectors;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentW = pageW - margin * 2;

  const issuedDate = new Date().toLocaleDateString('es-MX', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  // =========================================================================
  // PAGE 1: Executive Header, Active Filters, KPIs & Embedded Filtered Map
  // =========================================================================
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageW, 28, 'F');

  doc.setTextColor(45, 212, 191);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('ATLAS DE INCENDIOS FORESTALES · CONAFOR / CONANP', margin, 9.5);

  const zoneHeaderLabel =
    filters.zone === 'parque'
      ? 'Solo Interior PNCP'
      : filters.zone === 'buffer_3km'
        ? 'Solo Buffer 3 km'
        : 'Parque Nacional Cofre de Perote y Buffer 3 km';
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14.5);
  doc.text(`Reporte Estadístico Filtrado · ${zoneHeaderLabel}`, margin, 17);

  doc.setTextColor(203, 213, 225);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.3);
  doc.text(`Emitido: ${issuedDate} · Fuente: ${sourceInfo.name}`, margin, 23.5);

  // Active Filters Box
  let y = 34;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, contentW, 22, 2, 2, 'FD');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('FILTROS APLICADOS A ESTE REPORTE', margin + 4, y + 5.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(51, 65, 85);
  const filterLines = describeActiveFilters(filters);
  filterLines.forEach((line, idx) => {
    doc.text(line, margin + 4, y + 10.5 + idx * 4.4);
  });
  y += 27;

  // 4-Column KPI Strip
  const kpiW = (contentW - 9) / 4;
  const kpiCards = [
    {
      label: 'Total de incendios',
      value: kpis.totalIncidents.toLocaleString('es-MX'),
      sub: `${kpis.parkIncidents} PNCP · ${kpis.bufferIncidents} Buffer`,
      accent: [15, 23, 42] as [number, number, number],
    },
    {
      label: 'Superficie afectada',
      value: `${kpis.totalHectares.toLocaleString('es-MX')} ha`,
      sub: `Prom. ${kpis.avgHectaresPerFire} ha/evento`,
      accent: [185, 28, 28] as [number, number, number],
    },
    {
      label: 'Año de mayor incidencia',
      value: kpis.peakYear ? String(kpis.peakYear) : '—',
      sub: `${kpis.peakYearCount} eventos · ${kpis.peakYearHectares} ha`,
      accent: [15, 23, 42] as [number, number, number],
    },
    {
      label: 'Presión en Buffer 3 km',
      value: `${kpis.bufferSharePct}%`,
      sub: `vs ${kpis.parkSharePct}% en PNCP`,
      accent: [180, 83, 9] as [number, number, number],
    },
  ];

  kpiCards.forEach((card, idx) => {
    const x = margin + idx * (kpiW + 3);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(x, y, kpiW, 22, 2, 2, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(card.label, x + 3, y + 5.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12.5);
    doc.setTextColor(card.accent[0], card.accent[1], card.accent[2]);
    doc.text(card.value, x + 3, y + 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text(card.sub, x + 3, y + 18.8);
  });
  y += 28;

  // Embedded Filtered Cartographic Map
  const baseMapLabel = (EXPORT_BASEMAP_METADATA[payload.baseMapType] ?? EXPORT_BASEMAP_METADATA.terrain).label;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `Distribución Espacial y Zonas de Riesgo (KDE · Mapa base: ${baseMapLabel})`,
    margin,
    y
  );
  y += 3;

  const mapRender = await renderMapPreviewForPdf(payload, {
    signal: options?.signal,
    onProgress: (info) => {
      const scaledPct = Math.round(10 + (info.percent / 100) * 55);
      options?.onProgress?.({
        percent: scaledPct,
        message: info.message,
      });
    },
  });
  assertNotAborted(options?.signal);

  const mapH = (contentW * 1126) / 1754;
  doc.setDrawColor(203, 213, 225);
  doc.rect(margin, y, contentW, mapH, 'S');
  doc.addImage(mapRender.dataUrl, 'PNG', margin, y, contentW, mapH);
  y += mapH + 5;

  options?.onProgress?.({
    percent: 72,
    message: 'Generando gráfica de evolución anual y tablas estadísticas...',
  });
  await yieldToMainThread();
  assertNotAborted(options?.signal);

  // Geospatial Reference Strip
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, contentW, 18, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 118, 110);
  doc.text('PARÁMETROS GEOESPACIALES VERIFICADOS (WGS84 / EPSG:4326)', margin + 4, y + 5.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `Poligonal oficial PNCP (cota 3,000 msnm): ${PARK_AREA_HA.toLocaleString('es-MX')} ha · Perímetro: ${PARK_PERIMETER_KM} km`,
    margin + 4,
    y + 10.5
  );
  doc.text(
    `Buffer geodésico de 3.0 km: ${BUFFER_RING_AREA_HA.toLocaleString('es-MX')} ha · Superficie total de estudio: ${TOTAL_STUDY_AREA_HA.toLocaleString('es-MX')} ha · Combatientes movilizados: ${kpis.totalBrigadistas.toLocaleString('es-MX')}`,
    margin + 4,
    y + 15
  );

  // =========================================================================
  // PAGE 2: Annual Evolution Chart, Annual Statistics Table & Causes Table
  // =========================================================================
  doc.addPage();
  y = 16;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`1. Evolución Anual de Incendios y Superficie Afectada (${effectiveYearMin}–${effectiveYearMax})`, margin, y);
  y += 4;

  const chartImg = renderAnnualChartDataUrl(annualSeries);
  if (chartImg) {
    const chartH = (contentW * 540) / 1600;
    doc.setDrawColor(226, 232, 240);
    doc.rect(margin, y, contentW, chartH, 'S');
    doc.addImage(chartImg, 'PNG', margin, y, contentW, chartH);
    y += chartH + 6;
  }

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [[
      'Año',
      'PNCP (ev.)',
      'Buffer 3 km (ev.)',
      'Total (ev.)',
      'Sup. PNCP (ha)',
      'Sup. Buffer (ha)',
      'Sup. Total (ha)',
    ]],
    body: annualSeries.map((r) => [
      String(r.anio),
      String(r.parqueCount),
      String(r.bufferCount),
      String(r.totalCount),
      r.parqueHa.toLocaleString('es-MX', { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
      r.bufferHa.toLocaleString('es-MX', { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
      r.totalHa.toLocaleString('es-MX', { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
    ]),
    foot: [[
      'TOTAL',
      String(kpis.parkIncidents),
      String(kpis.bufferIncidents),
      String(kpis.totalIncidents),
      kpis.parkHectares.toLocaleString('es-MX', { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
      kpis.bufferHectares.toLocaleString('es-MX', { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
      kpis.totalHectares.toLocaleString('es-MX', { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
    ]],
    styles: { fontSize: 7.8, cellPadding: 2.1, textColor: [30, 41, 59] },
    headStyles: { fillColor: [15, 23, 42], textColor: 255, fontStyle: 'bold' },
    footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right', fontStyle: 'bold' },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right', fontStyle: 'bold' },
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  const afterAnnualY =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 60) + 8;

  // Probable Causes & Monthly Seasonality
  let nextY = afterAnnualY;
  if (nextY > pageH - 68) {
    doc.addPage();
    nextY = 16;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('2. Causas Probables (Catálogo CONAFOR) y Estacionalidad Mensual', margin, nextY);
  nextY += 4;

  autoTable(doc, {
    startY: nextY,
    margin: { left: margin, right: margin },
    head: [['Causa probable', 'Incendios', '% del total', 'Superficie afectada (ha)']],
    body: causeBreakdown.map((c) => [
      c.causa,
      String(c.incendios),
      `${c.porcentaje}%`,
      c.hectareas.toLocaleString('es-MX', { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
    ]),
    styles: { fontSize: 8, cellPadding: 2.2, textColor: [30, 41, 59] },
    headStyles: { fillColor: [15, 118, 110], textColor: 255, fontStyle: 'bold' },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right', fontStyle: 'bold' },
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  // =========================================================================
  // PAGE 3: Seasonality, Municipalities, Strata, Edge Gradient & Top Sectors
  // =========================================================================
  doc.addPage();
  y = 16;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('3. Distribución Municipal, Estratos de Vegetación y Estacionalidad', margin, y);
  y += 4;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Municipio (Veracruz)', 'Interior PNCP', 'Buffer 3 km', 'Total incendios', 'Superficie total (ha)']],
    body: municipalityBreakdown.map((m) => [
      m.municipio,
      String(m.parqueCount),
      String(m.bufferCount),
      String(m.totalCount),
      m.totalHa.toLocaleString('es-MX', { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
    ]),
    styles: { fontSize: 8, cellPadding: 2.1 },
    headStyles: { fillColor: [15, 23, 42], textColor: 255 },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right', fontStyle: 'bold' },
      4: { halign: 'right', fontStyle: 'bold' },
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 40) + 7;

  // Vegetation Strata + Monthly summary side-by-side width tables stacked cleanly
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Estrato de vegetación afectado', 'Superficie (ha)', '% del área afectada']],
    body: stratumBreakdown.map((st) => [
      st.estrato,
      st.hectareas.toLocaleString('es-MX', { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
      `${st.porcentaje}%`,
    ]),
    styles: { fontSize: 8, cellPadding: 2.1 },
    headStyles: { fillColor: [180, 83, 9], textColor: 255 },
    columnStyles: {
      1: { halign: 'right', fontStyle: 'bold' },
      2: { halign: 'right' },
    },
  });

  y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 36) + 7;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Mes', ...monthlySeries.map((m) => m.mes)]],
    body: [
      ['Incendios', ...monthlySeries.map((m) => String(m.incendios))],
      ['Hectáreas', ...monthlySeries.map((m) => String(Math.round(m.hectareas)))],
    ],
    styles: { fontSize: 7.4, cellPadding: 1.8, halign: 'right' },
    headStyles: { fillColor: [51, 65, 85], textColor: 255, halign: 'center' },
    columnStyles: { 0: { halign: 'left', fontStyle: 'bold' } },
  });

  y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 24) + 8;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('4. Efecto de Borde (Distancia a la Poligonal) y Sectores Críticos', margin, y);
  y += 4;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Franja de distancia respecto a la poligonal', 'Zona', 'Incendios', 'Superficie (ha)']],
    body: distanceGradient.map((b) => [
      b.band,
      b.zona,
      String(b.incendios),
      b.hectareas.toLocaleString('es-MX', { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
    ]),
    styles: { fontSize: 8, cellPadding: 2.1 },
    headStyles: { fillColor: [15, 118, 110], textColor: 255 },
    columnStyles: {
      2: { halign: 'right', fontStyle: 'bold' },
      3: { halign: 'right', fontStyle: 'bold' },
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 40) + 7;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Sector prioritario', 'Municipio', 'Nivel de riesgo', 'Índice', 'Ev.', 'Sup. (ha)', 'Causa dominante']],
    body: sectors.map((sec) => [
      sec.name,
      sec.municipality,
      sec.riskLevel,
      `${sec.riskScore}/100`,
      String(sec.fireCount),
      sec.totalHectares.toLocaleString('es-MX', { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
      sec.dominantCause,
    ]),
    styles: { fontSize: 7.4, cellPadding: 2 },
    headStyles: { fillColor: [153, 27, 27], textColor: 255 },
    columnStyles: {
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right', fontStyle: 'bold' },
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  // =========================================================================
  // PAGE 4: Top Filtered Wildfire Incidents Ledger (Top 20 by Hectares)
  // =========================================================================
  const topEvents = [...incidents]
    .sort((a, b) => b.hectareasTotal - a.hectareasTotal)
    .slice(0, 20);

  if (topEvents.length > 0) {
    doc.addPage();
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(
      `5. Principales Siniestros Filtrados por Superficie Afectada (Top ${topEvents.length} de ${incidents.length})`,
      margin,
      16
    );

    autoTable(doc, {
      startY: 21,
      margin: { left: margin, right: margin },
      head: [['Clave', 'Fecha', 'Paraje / Predio', 'Municipio', 'Zona', 'Causa', 'Sup. (ha)']],
      body: topEvents.map((inc) => [
        inc.clave,
        inc.fechaInicio,
        inc.paraje,
        inc.municipio,
        inc.zona === 'parque' ? 'PNCP' : `Buffer +${inc.distanciaPoligonalKm} km`,
        inc.causa,
        inc.hectareasTotal.toLocaleString('es-MX', { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
      ]),
      styles: { fontSize: 7.4, cellPadding: 2 },
      headStyles: { fillColor: [15, 23, 42], textColor: 255 },
      columnStyles: {
        6: { halign: 'right', fontStyle: 'bold', textColor: [185, 28, 28] },
      },
      alternateRowStyles: { fillColor: [248, 250, 252] },
    });
  }

  assertNotAborted(options?.signal);
  options?.onProgress?.({
    percent: 92,
    message: 'Compilando documento PDF multipágina...',
  });
  await yieldToMainThread();

  // Add consistent page numbers & footer on all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, pageH - 11, pageW - margin, pageH - 11);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'Atlas de Incendios · PNCP y Buffer 3 km · Datos CONAFOR · R Gamez-Pastrana · Universidad Veracruzana',
      margin,
      pageH - 6.5
    );
    doc.text(`Página ${p} de ${totalPages}`, pageW - margin, pageH - 6.5, { align: 'right' });
  }

  assertNotAborted(options?.signal);
  const filterSlug = buildFilterFilenameSlug(filters);
  const fileName = `reporte_estadisticas_cofre_perote_${filterSlug}.pdf`;
  const blob = doc.output('blob');
  const blobUrl = URL.createObjectURL(blob);

  options?.onProgress?.({
    percent: 100,
    message: 'Reporte PDF generado correctamente.',
  });

  return {
    blob,
    blobUrl,
    fileName,
    pageCount: totalPages,
    usedVectorFallback: mapRender.usedVectorFallback,
  };
}

/** Triggers a direct browser file download for a generated PDF report. */
export function triggerPdfReportDownload(report: GeneratedPdfReport): void {
  const link = document.createElement('a');
  link.href = report.blobUrl;
  link.download = report.fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/** Backwards-compatible helper that generates and immediately downloads the PDF. */
export async function downloadFilteredStatsPdf(
  payload: MapExportPayload,
  options?: ExportExecutionOptions
): Promise<GeneratedPdfReport> {
  const report = await generateFilteredStatsPdf(payload, options);
  triggerPdfReportDownload(report);
  return report;
}
