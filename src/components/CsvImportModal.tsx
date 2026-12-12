import React, { useEffect, useRef, useState } from 'react';
import { Download, FileSpreadsheet, RotateCcw, Upload, X } from 'lucide-react';
import {
  CONAFOR_DEFAULT_DATASET,
  exportIncidentsToCsv,
  parseConaforCsv,
} from '../data/conaforDataset';
import type { DatasetSourceInfo, WildfireRecord } from '../types/wildfire';

interface CsvImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  sourceInfo: DatasetSourceInfo;
  onLoadDataset: (records: WildfireRecord[], info: DatasetSourceInfo) => void;
  onRestoreDefault: () => void;
}

export const CsvImportModal: React.FC<CsvImportModalProps> = ({
  isOpen,
  onClose,
  sourceInfo,
  onLoadDataset,
  onRestoreDefault,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successNote, setSuccessNote] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (evt: KeyboardEvent) => {
      if (evt.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMessage(null);
    setSuccessNote(null);

    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      const parsed = parseConaforCsv(content);
      if (parsed.error) {
        setErrorMessage(parsed.error);
        return;
      }

      let minY = parsed.records[0].anio;
      let maxY = parsed.records[0].anio;
      for (const rec of parsed.records) {
        if (rec.anio < minY) minY = rec.anio;
        if (rec.anio > maxY) maxY = rec.anio;
      }

      onLoadDataset(parsed.records, {
        name: file.name,
        isCustom: true,
        totalLoaded: parsed.records.length,
        outsideBufferExcluded: parsed.excludedCount,
        yearSpan: [minY, maxY],
      });

      setSuccessNote(
        `Se importaron ${parsed.records.length} incendios dentro de la poligonal PNCP y buffer 3 km (${parsed.excludedCount} registros externos descartados).`
      );
    };
    reader.onerror = () => {
      setErrorMessage('No se pudo leer el archivo seleccionado.');
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const handleDownloadTemplate = () => {
    const sample = exportIncidentsToCsv(CONAFOR_DEFAULT_DATASET.slice(0, 15));
    const blob = new Blob(['\uFEFF' + sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'plantilla_conafor_cofre_perote.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-[2000] bg-slate-950/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="csv-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-lg w-full overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-teal-700" />
            <h2 id="csv-modal-title" className="text-base font-bold text-slate-950">
              Cargar Base Histórica CONAFOR (CSV)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
            aria-label="Cerrar ventana"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs text-slate-600">
          <p className="leading-relaxed">
            Importa un archivo CSV de incendios forestales de la CONAFOR (datos abiertos de Veracruz o nacionales). La aplicación recortará y clasificará automáticamente cada coordenada respecto a la{' '}
            <strong className="text-slate-900">poligonal del Parque Nacional Cofre de Perote</strong> y su{' '}
            <strong className="text-slate-900">buffer geodésico de 3 km</strong>.
          </p>

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1">
            <p className="font-semibold text-slate-800">Columnas reconocidas automáticamente:</p>
            <p className="font-mono text-[11px] text-slate-600">
              latitud, longitud, anio, fecha_inicio, municipio, paraje / predio, causa, hectareas_total / total, tipo_incendio, arbolado_adulto, renuevo, arbustivo, herbaceo
            </p>
          </div>

          <div className="border-2 border-dashed border-slate-300 rounded-lg p-6 text-center hover:border-teal-600 transition-colors">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileChange}
              className="hidden"
            />
            <Upload className="w-6 h-6 text-slate-400 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-800">
              Selecciona tu archivo CSV de CONAFOR
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Procesamiento 100% local en tu navegador · Recorte geodésico automático a 3 km
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="mt-3 px-4 py-2 text-xs font-medium text-white bg-teal-800 hover:bg-teal-900 rounded-lg transition-colors cursor-pointer"
            >
              Seleccionar archivo CSV
            </button>
          </div>

          {errorMessage && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-800">
              {errorMessage}
            </div>
          )}

          {successNote && (
            <div className="p-3 bg-teal-50 border border-teal-200 rounded-lg text-teal-900">
              {successNote}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-slate-950 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Descargar plantilla CSV</span>
            </button>

            <div className="flex items-center gap-2">
              {sourceInfo.isCustom && (
                <button
                  type="button"
                  onClick={() => {
                    onRestoreDefault();
                    setErrorMessage(null);
                    setSuccessNote('Serie histórica calibrada CONAFOR (2010–2025) restaurada.');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restaurar 2010–2025</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-1.5 text-xs font-medium text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
