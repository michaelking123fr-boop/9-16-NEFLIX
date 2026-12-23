import React, { useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Grid2x2,
  Maximize2,
  Pause,
  Play,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AspectMode, PlannedScene } from '../types/documentary';
import { formatClock, formatTime, getLayoutConfig, rgbCss } from '../engine/math';

interface PlayerStageProps {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  aspectMode: AspectMode;
  isPlaying: boolean;
  isRenderingMap: boolean;
  currentTime: number;
  totalDuration: number;
  scenes: PlannedScene[];
  silences: number[];
  sfxEnabled: boolean;
  onTogglePlay: () => void;
  onSeek: (t: number) => void;
  onToggleSfx: () => void;
  onOpenContactSheet: () => void;
}

export function PlayerStage({
  canvasRef,
  aspectMode,
  isPlaying,
  isRenderingMap,
  currentTime,
  totalDuration,
  scenes,
  silences,
  sfxEnabled,
  onTogglePlay,
  onSeek,
  onToggleSfx,
  onOpenContactSheet,
}: PlayerStageProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [hoverX, setHoverX] = useState<number>(0);
  const layout = getLayoutConfig(aspectMode);
  const isVert = aspectMode === '9:16';

  const activeScene =
    scenes.find((s) => currentTime >= s.T && currentTime < s.T + s.d) ||
    scenes[scenes.length - 1];

  const handleTrackPointer = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || totalDuration <= 0) return;
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    onSeek(ratio * totalDuration);
  };

  const handleTrackMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || totalDuration <= 0) return;
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    setHoverTime(ratio * totalDuration);
    setHoverX(e.clientX - rect.left);
    if (e.buttons === 1) {
      onSeek(ratio * totalDuration);
    }
  };

  const jumpScene = (delta: number) => {
    if (!scenes.length) return;
    const curIdx = activeScene ? activeScene.i : 0;
    const nextIdx = Math.min(scenes.length - 1, Math.max(0, curIdx + delta));
    const target = scenes[nextIdx];
    // Jump slightly into scene so content is clearly framed
    onSeek(target.T + Math.min(target.d * 0.45, 2.8));
  };

  const handleFullscreen = () => {
    if (!stageRef.current) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      stageRef.current.requestFullscreen().catch(() => {});
    }
  };

  const progressPct = totalDuration > 0 ? Math.min(100, (currentTime / totalDuration) * 100) : 0;

  return (
    <section
      ref={stageRef}
      className="flex min-w-0 flex-1 flex-col bg-[#0b0c0e]"
      aria-label="Vista previa del documental"
    >
      {/* Main Canvas Stage (native 9:16 portrait or 16:9 landscape, zero cropping) */}
      <div className="relative flex min-h-0 flex-1 items-center justify-center p-4 lg:p-6">
        <div
          className={`relative overflow-hidden rounded-lg bg-[#050506] shadow-[0_24px_80px_rgba(0,0,0,0.65)] ring-1 ring-white/[0.08] ${
            isVert
              ? 'aspect-[9/16] h-full max-h-full w-auto max-w-full'
              : 'aspect-video w-full max-h-full max-w-[1280px]'
          }`}
        >
          <canvas
            ref={canvasRef}
            width={layout.W}
            height={layout.H}
            data-testid="documentary-canvas"
            data-aspect={aspectMode}
            onClick={onTogglePlay}
            className="block h-full w-full cursor-pointer"
          />

          {isRenderingMap && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-[#0b0c0e]/75 backdrop-blur-sm">
              <div className="h-7 w-7 animate-spin rounded-full border-2 border-white/20 border-t-[#e03434]" />
              <p className="mt-3 text-sm font-medium text-[#f0eee9]">
                Trazando relieve Natural Earth…
              </p>
            </div>
          )}

          {!isPlaying && !isRenderingMap && (
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label="Reproducir vista previa"
              className="group absolute bottom-4 left-4 flex h-10 w-10 items-center justify-center rounded-full bg-black/65 text-white ring-1 ring-white/20 backdrop-blur-md transition hover:scale-105 hover:bg-[#d62826]"
            >
              <Play className="ml-0.5 h-4 w-4 fill-current" />
            </button>
          )}
        </div>
      </div>

      {/* Transport & Timeline Strip */}
      <div className="border-t border-white/[0.08] bg-[#121418] px-4 py-3 lg:px-6">
        {/* Interactive Timeline Scrubber */}
        <div
          ref={trackRef}
          role="slider"
          aria-label="Línea de tiempo del documental"
          aria-valuemin={0}
          aria-valuemax={Math.round(totalDuration)}
          aria-valuenow={Math.round(currentTime)}
          tabIndex={0}
          onMouseDown={(e) => handleTrackPointer(e.clientX)}
          onMouseMove={handleTrackMouseMove}
          onMouseLeave={() => setHoverTime(null)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') onSeek(Math.min(totalDuration, currentTime + 1));
            if (e.key === 'ArrowLeft') onSeek(Math.max(0, currentTime - 1));
          }}
          className="relative mb-3 flex h-7 cursor-pointer items-center select-none"
        >
          {/* Scene segments track */}
          <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
            {scenes.map((sc) => {
              const left = (sc.T / totalDuration) * 100;
              const width = (sc.d / totalDuration) * 100;
              const isAct = activeScene?.i === sc.i;
              return (
                <div
                  key={sc.i}
                  style={{
                    left: `${left}%`,
                    width: `calc(${width}% - 2px)`,
                    backgroundColor: rgbCss(sc.color, isAct ? 0.95 : 0.42),
                  }}
                  className="absolute top-0 bottom-0 rounded-[2px] transition-opacity"
                />
              );
            })}
            {/* Subtle silence markers from uploaded voice MP3 */}
            {silences.map((st, idx) => (
              <div
                key={idx}
                style={{ left: `${(st / totalDuration) * 100}%` }}
                className="pointer-events-none absolute top-0 bottom-0 w-px bg-white/35"
              />
            ))}
          </div>

          {/* Playhead */}
          <div
            style={{ left: `${progressPct}%` }}
            className="pointer-events-none absolute top-0.5 bottom-0.5 w-0.5 -translate-x-1/2 bg-white shadow-[0_0_8px_rgba(255,255,255,0.6)]"
          >
            <div className="absolute -top-0.5 left-1/2 h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-white ring-2 ring-[#0b0c0e]" />
          </div>

          {/* Hover time tooltip */}
          {hoverTime !== null && (
            <div
              style={{ left: `${hoverX}px` }}
              className="pointer-events-none absolute -top-7 -translate-x-1/2 rounded bg-[#1d2026] px-1.5 py-0.5 font-mono-doc text-[11px] tabular-nums text-[#f0eee9] ring-1 ring-white/15"
            >
              {formatTime(hoverTime)}
            </div>
          )}
        </div>

        {/* Transport Controls Row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => jumpScene(-1)}
              aria-label="Escena anterior"
              className="flex h-9 w-9 items-center justify-center rounded-md border border-white/[0.08] bg-white/[0.03] text-[#d5d4cf] transition hover:bg-white/[0.08] hover:text-white"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              className="flex h-9 items-center gap-2 rounded-md bg-white px-4 text-sm font-semibold text-[#111214] transition hover:bg-[#e5e2db] whitespace-nowrap shrink-0"
            >
              {isPlaying ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current" />}
              {isPlaying ? 'Pausar' : 'Reproducir'}
            </button>

            <button
              type="button"
              onClick={() => jumpScene(1)}
              aria-label="Siguiente escena"
              className="flex h-9 w-9 items-center justify-center rounded-md border border-white/[0.08] bg-white/[0.03] text-[#d5d4cf] transition hover:bg-white/[0.08] hover:text-white"
            >
              <ChevronRight className="h-4 w-4" />
            </button>

            <span className="ml-2 font-mono-doc text-xs tabular-nums text-[#c4c5c8]">
              {formatTime(currentTime)}
              <span className="mx-1.5 text-white/30">/</span>
              {formatClock(totalDuration)}
            </span>

            {activeScene && (
              <span className="hidden items-center gap-2 text-xs text-[#9b9da2] sm:flex">
                <span aria-hidden="true">·</span>
                <span className="max-w-[180px] truncate text-[#e6e4de]">
                  {activeScene.i + 1}. {activeScene.escena.etiqueta || `Escena ${activeScene.i + 1}`}
                </span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleSfx}
              aria-label={sfxEnabled ? 'Silenciar efectos de sonido' : 'Activar efectos de sonido'}
              className={`flex h-9 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition whitespace-nowrap shrink-0 ${
                sfxEnabled
                  ? 'border-white/[0.12] bg-white/[0.06] text-[#f0eee9]'
                  : 'border-white/[0.08] bg-transparent text-[#8c8e94] hover:text-white'
              }`}
            >
              {sfxEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              SFX
            </button>

            <button
              type="button"
              onClick={onOpenContactSheet}
              className="flex h-9 items-center gap-1.5 rounded-md border border-white/[0.12] bg-white/[0.04] px-3 text-xs font-medium text-[#f0eee9] transition hover:bg-white/[0.1] whitespace-nowrap shrink-0"
            >
              <Grid2x2 className="h-3.5 w-3.5" />
              Hoja de vistas
            </button>

            <button
              type="button"
              onClick={handleFullscreen}
              aria-label="Pantalla completa"
              className="flex h-9 w-9 items-center justify-center rounded-md border border-white/[0.08] bg-white/[0.03] text-[#d5d4cf] transition hover:bg-white/[0.08] hover:text-white"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scene quick-jump strip */}
        <div className="studio-scroll mt-3 flex gap-1.5 overflow-x-auto pb-0.5">
          {scenes.map((sc) => {
            const active = activeScene?.i === sc.i;
            const targetTime = sc.T + (sc.mapa ? sc.d * 0.52 : Math.min(sc.d * 0.78, sc.d - 0.8));
            return (
              <button
                key={sc.i}
                type="button"
                onClick={() => onSeek(targetTime)}
                className={`flex shrink-0 items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs transition whitespace-nowrap ${
                  active
                    ? 'border-white/25 bg-white/[0.1] text-white'
                    : 'border-white/[0.06] bg-white/[0.02] text-[#a3a5aa] hover:bg-white/[0.06] hover:text-[#e9e7e2]'
                }`}
              >
                <span
                  className="inline-block h-2 w-2 rounded-full"
                  style={{ backgroundColor: rgbCss(sc.color) }}
                />
                <span>
                  {sc.i + 1}. {sc.escena.etiqueta || (sc.mapa ? 'Mapa' : 'Escena')}
                </span>
                <span className="font-mono-doc text-[11px] tabular-nums text-white/40">
                  {formatClock(sc.T)}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
