import React, { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';
import type { PlannedScene } from '../types/documentary';
import { formatTime } from '../engine/math';

interface ContactSheetModalProps {
  open: boolean;
  sheetCanvas: HTMLCanvasElement | null;
  timestamps: number[];
  scenes: PlannedScene[];
  onClose: () => void;
  onJumpToTime: (t: number) => void;
}

export function ContactSheetModal({
  open,
  sheetCanvas,
  timestamps,
  scenes,
  onClose,
  onJumpToTime,
}: ContactSheetModalProps) {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    if (!open || !sheetCanvas) return;
    setDataUrl(sheetCanvas.toDataURL('image/jpeg', 0.92));
  }, [open, sheetCanvas]);

  if (!open) return null;

  const cols = scenes.length < 5 ? 2 : 3;

  const handleDownload = () => {
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = 'vistas.jpg';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Hoja de vistas del documental"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-white/[0.12] bg-[#14161a] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-white">Hoja de vistas</h2>
            <p className="text-xs text-[#96989e]">
              Haz clic en cualquier escena para saltar directamente a ese momento.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownload}
              className="flex h-8 items-center gap-1.5 rounded-md bg-white px-3 text-xs font-semibold text-[#111214] hover:bg-[#e5e2db]"
            >
              <Download className="h-3.5 w-3.5" />
              Descargar vistas.jpg
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar hoja de vistas"
              className="flex h-8 w-8 items-center justify-center rounded-md border border-white/[0.1] text-[#b4b6bc] hover:bg-white/[0.08] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="studio-scroll overflow-y-auto p-5">
          {dataUrl ? (
            <div className="relative overflow-hidden rounded-lg ring-1 ring-white/10">
              <img src={dataUrl} alt="Hoja de vistas de todas las escenas" className="block w-full" />
              <div
                className={`absolute inset-0 grid ${
                  cols === 2 ? 'grid-cols-2' : 'grid-cols-3'
                }`}
              >
                {scenes.map((sc, idx) => (
                  <button
                    key={sc.i}
                    type="button"
                    aria-label={`Ir a escena ${sc.i + 1}: ${sc.escena.etiqueta || ''}`}
                    onClick={() => {
                      onJumpToTime(timestamps[idx] ?? sc.T + 0.5);
                      onClose();
                    }}
                    className="group relative border border-transparent transition hover:border-white/70 hover:bg-white/[0.06]"
                  >
                    <span className="absolute right-2 bottom-2 rounded bg-black/75 px-2 py-0.5 font-mono-doc text-[11px] tabular-nums text-white opacity-0 transition group-hover:opacity-100">
                      {sc.i + 1}. {sc.escena.etiqueta || 'Escena'} · {formatTime(timestamps[idx] ?? sc.T)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex h-64 items-center justify-center text-sm text-[#96989e]">
              Generando vista rápida de escenas…
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
