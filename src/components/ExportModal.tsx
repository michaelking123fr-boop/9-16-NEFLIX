import React from 'react';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';
import type { ExportProgress } from '../types/documentary';

interface ExportModalProps {
  progress: ExportProgress | null;
  resolutionLabel: string;
  onCancel: () => void;
  onClose: () => void;
}

export function ExportModal({ progress, resolutionLabel, onCancel, onClose }: ExportModalProps) {
  if (!progress) return null;

  const isDone = progress.phase === 'listo';
  const isError = progress.phase === 'error';

  const phaseText =
    progress.phase === 'preparando'
      ? 'Preparando codificador…'
      : progress.phase === 'renderizando'
      ? `Renderizando cuadros ${resolutionLabel}…`
      : progress.phase === 'codificando'
      ? 'Mezclando voz y efectos de sonido…'
      : progress.phase === 'listo'
      ? 'Video listo y descargado.'
      : 'No se pudo completar la exportación.';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Exportando video MP4"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-md rounded-xl border border-white/[0.12] bg-[#14161a] p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-white">
              Exportar {progress.formatLabel || 'MP4 1080p'}
            </h2>
            <p className="mt-0.5 text-xs text-[#9b9da2]">{phaseText}</p>
          </div>
          {(isDone || isError) && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar"
              className="rounded p-1 text-[#9b9da2] hover:bg-white/[0.08] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="mt-4">
          <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.08]">
            <div
              className={`h-full transition-all duration-150 ${
                isError ? 'bg-[#d62826]' : isDone ? 'bg-[#2cbe78]' : 'bg-[#d62826]'
              }`}
              style={{ width: `${progress.percent}%` }}
            />
          </div>

          <div className="mt-2 flex items-center justify-between font-mono-doc text-[11px] tabular-nums text-[#a6a8ad]">
            <span>
              {progress.currentFrame} / {progress.totalFrames} cuadros ({progress.percent}%)
            </span>
            <span>{progress.elapsedSec.toFixed(1)} s</span>
          </div>
        </div>

        {isError && progress.error && (
          <div className="mt-3 flex items-start gap-2 rounded-md border border-[#d62826]/40 bg-[#d62826]/10 p-3 text-xs text-[#ff9393]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{progress.error}</span>
          </div>
        )}

        {isDone && (
          <div className="mt-3 flex items-center gap-2 rounded-md border border-[#2cbe78]/35 bg-[#2cbe78]/10 p-3 text-xs text-[#8ef0bc]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>Archivo descargado a {resolutionLabel} px, 30 fps.</span>
          </div>
        )}

        <div className="mt-5 flex justify-end gap-2">
          {isDone || isError ? (
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-md bg-white px-4 text-xs font-semibold text-[#111214] hover:bg-[#e5e2db]"
            >
              Cerrar
            </button>
          ) : (
            <button
              type="button"
              onClick={onCancel}
              className="h-9 rounded-md border border-white/[0.15] px-4 text-xs font-medium text-[#e6e4de] hover:bg-white/[0.08]"
            >
              Cancelar exportación
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
