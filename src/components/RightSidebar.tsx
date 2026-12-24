import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  FileAudio,
  FileJson,
  Image as ImageIcon,
  Map as MapIcon,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import type {
  AudioState,
  EstiloMapa,
  Guion,
  PhotoAsset,
  PlannedScene,
  SampleCase,
  ValidationResult,
} from '../types/documentary';
import { joinNarration } from '../data/sampleCases';
import { formatClock, formatTime, normalizeStyle, rgbCss } from '../engine/math';
import { playSfxPreview } from '../engine/audioEngine';

export type SidebarTab = 'guion' | 'fotos' | 'audio' | 'narracion';

const MAP_STYLE_OPTIONS: Array<{
  id: EstiloMapa;
  label: string;
  swatch: string;
}> = [
  { id: 'antiguo', label: 'Antiguo', swatch: 'linear-gradient(135deg, #9c462a 0%, #562014 48%, #eccf98 100%)' },
  { id: 'natural', label: 'Natural', swatch: 'linear-gradient(135deg, #307caa 0%, #123a64 48%, #dec792 100%)' },
  { id: 'azul', label: 'Azul', swatch: 'linear-gradient(135deg, #184e88 0%, #040e22 50%, #86c8e4 100%)' },
  { id: 'verde', label: 'Verde', swatch: 'linear-gradient(135deg, #125e44 0%, #021610 50%, #90d8a6 100%)' },
  { id: 'violeta', label: 'Violeta', swatch: 'linear-gradient(135deg, #563086 0%, #140626 50%, #c8a8e8 100%)' },
  { id: 'naranja', label: 'Naranja', swatch: 'linear-gradient(135deg, #965622 0%, #281204 50%, #ecc484 100%)' },
  { id: 'terror', label: 'Terror', swatch: 'linear-gradient(135deg, #12090b 0%, #261015 36%, #5c524b 68%, #b3121b 100%)' },
];

interface RightSidebarProps {
  activeTab: SidebarTab;
  onTabChange: (tab: SidebarTab) => void;
  cases: SampleCase[];
  activeCaseId: string;
  onSelectCase: (id: string) => void;
  guion: Guion;
  jsonText: string;
  onJsonTextChange: (text: string) => void;
  onApplyJson: () => void;
  onUploadJsonFile: (file: File) => void;
  onDownloadJson: () => void;
  onChangeMapStyle: (style: EstiloMapa) => void;
  validation: ValidationResult;
  photos: Map<string, PhotoAsset>;
  onUploadPhotoForSlot: (archivo: string, file: File) => void;
  onUploadBatchPhotos: (files: FileList) => void;
  onRemovePhoto: (archivo: string) => void;
  customMapName: string | null;
  onUploadCustomMap: (file: File) => void;
  onClearCustomMap: () => void;
  audioState: AudioState | null;
  audioError: string | null;
  isDecodingAudio: boolean;
  onUploadVoiceFile: (file: File) => void;
  onRemoveVoice: () => void;
  sfxEnabled: boolean;
  onToggleSfx: () => void;
  tiktokSubsEnabled: boolean;
  onToggleTiktokSubs: (enabled: boolean) => void;
  subtitleOffsetSec: number;
  onSubtitleOffsetChange: (offsetSec: number) => void;
  scenes: PlannedScene[];
  onSeek: (t: number) => void;
  photoPrompts: Record<string, string>;
}

export function RightSidebar({
  activeTab,
  onTabChange,
  cases,
  activeCaseId,
  onSelectCase,
  guion,
  jsonText,
  onJsonTextChange,
  onApplyJson,
  onUploadJsonFile,
  onDownloadJson,
  onChangeMapStyle,
  validation,
  photos,
  onUploadPhotoForSlot,
  onUploadBatchPhotos,
  onRemovePhoto,
  customMapName,
  onUploadCustomMap,
  onClearCustomMap,
  audioState,
  audioError,
  isDecodingAudio,
  onUploadVoiceFile,
  onRemoveVoice,
  sfxEnabled,
  onToggleSfx,
  tiktokSubsEnabled,
  onToggleTiktokSubs,
  subtitleOffsetSec,
  onSubtitleOffsetChange,
  scenes,
  onSeek,
  photoPrompts,
}: RightSidebarProps) {
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const batchInputRef = useRef<HTMLInputElement>(null);
  const mapInputRef = useRef<HTMLInputElement>(null);
  const voiceInputRef = useRef<HTMLInputElement>(null);
  const waveCanvasRef = useRef<HTMLCanvasElement>(null);
  const [copiedNarration, setCopiedNarration] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState<string | null>(null);

  const currentStyle = normalizeStyle(guion.color);
  const fullNarration = joinNarration(guion);
  const wordCount = fullNarration ? fullNarration.split(/\s+/).filter(Boolean).length : 0;
  const estMinutes = wordCount / 140;

  // Draw waveform with overlaid scene cut lines
  useEffect(() => {
    if (activeTab !== 'audio' || !audioState || !waveCanvasRef.current) return;
    const canvas = waveCanvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#0e1014';
    ctx.fillRect(0, 0, w, h);

    const bars = audioState.waveform;
    const barW = w / bars.length;
    ctx.fillStyle = '#5c7596';
    for (let i = 0; i < bars.length; i++) {
      const amp = Math.max(0.06, bars[i]);
      const bh = amp * (h * 0.78);
      ctx.fillRect(i * barW + 0.5, (h - bh) / 2, Math.max(1, barW - 1), bh);
    }

    // Scene cut markers
    scenes.forEach((sc, idx) => {
      if (idx === 0) return;
      const x = (sc.T / audioState.duration) * w;
      ctx.strokeStyle = rgbCss(sc.color);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    });
  }, [activeTab, audioState, scenes]);

  const handleCopyNarration = async () => {
    try {
      await navigator.clipboard.writeText(fullNarration);
      setCopiedNarration(true);
      setTimeout(() => setCopiedNarration(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCopyPrompt = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedPrompt(key);
      setTimeout(() => setCopiedPrompt(null), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const lookupPhoto = (archivo: string) => {
    const lower = archivo.trim().toLowerCase();
    const stem = lower.replace(/\.[^.]+$/, '');
    return photos.get(lower) || photos.get(stem) || null;
  };

  return (
    <aside className="flex w-full shrink-0 flex-col border-t border-white/[0.08] bg-[#121418] lg:h-full lg:w-[390px] lg:border-t-0 lg:border-l">
      {/* Tabs */}
      <nav
        className="grid shrink-0 grid-cols-4 border-b border-white/[0.08] bg-[#15171c]"
        role="tablist"
        aria-label="Panel de edición"
      >
        {(
          [
            { id: 'guion', label: 'Guion' },
            { id: 'fotos', label: 'Fotos' },
            { id: 'audio', label: 'Audio' },
            { id: 'narracion', label: 'Narración' },
          ] as Array<{ id: SidebarTab; label: string }>
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onTabChange(tab.id)}
              className={`relative h-11 text-xs font-semibold transition whitespace-nowrap ${
                active ? 'text-white' : 'text-[#8e9096] hover:text-[#d5d6da]'
              }`}
            >
              {tab.label}
              {active && (
                <span className="absolute right-0 bottom-0 left-0 h-0.5 bg-[#d62826]" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Scrollable tab body */}
      <div className="studio-scroll min-h-0 flex-1 overflow-y-auto p-4">
        {/* ================= GUION TAB ================= */}
        {activeTab === 'guion' && (
          <div className="space-y-5">
            <div>
              <label
                htmlFor="case-select"
                className="mb-1.5 block text-xs font-medium text-[#a3a5aa]"
              >
                Caso cargado
              </label>
              <select
                id="case-select"
                value={activeCaseId}
                onChange={(e) => onSelectCase(e.target.value)}
                className="h-10 w-full rounded-md border border-white/[0.12] bg-[#0e1014] px-3 text-sm text-[#f0eee9] outline-none focus:border-[#d62826]"
              >
                {cases.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
                <option value="custom">Guion personalizado</option>
              </select>
            </div>

            {/* Map Style Picker */}
            <div>
              <p className="mb-2 text-xs font-medium text-[#a3a5aa]">Estilo del mapa</p>
              <div className="grid grid-cols-3 gap-2">
                {MAP_STYLE_OPTIONS.map((opt) => {
                  const selected = currentStyle === opt.id;
                  const isFeatured = opt.id === 'terror';
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onChangeMapStyle(opt.id)}
                      className={`flex items-center gap-2 rounded-md border px-2.5 py-2 text-xs font-medium transition ${
                        isFeatured ? 'col-span-3 justify-center' : ''
                      } ${
                        selected
                          ? isFeatured
                            ? 'border-[#b3121b]/80 bg-[#b3121b]/20 text-white'
                            : 'border-white/40 bg-white/[0.1] text-white'
                          : 'border-white/[0.08] bg-[#0e1014] text-[#a9abb0] hover:border-white/20 hover:text-white'
                      }`}
                    >
                      <span
                        className="h-4 w-4 shrink-0 rounded-sm ring-1 ring-white/20"
                        style={{ background: opt.swatch }}
                      />
                      <span className="truncate">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* guion.json Editor */}
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="guion-json-editor"
                  className="text-xs font-medium text-[#a3a5aa]"
                >
                  Archivo guion.json
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    ref={jsonInputRef}
                    type="file"
                    accept=".json,application/json"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) onUploadJsonFile(f);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => jsonInputRef.current?.click()}
                    className="flex items-center gap-1 rounded border border-white/[0.1] bg-white/[0.04] px-2 py-1 text-[11px] text-[#d6d7db] hover:bg-white/[0.09]"
                  >
                    <Upload className="h-3 w-3" />
                    Cargar
                  </button>
                  <button
                    type="button"
                    onClick={onDownloadJson}
                    className="flex items-center gap-1 rounded border border-white/[0.1] bg-white/[0.04] px-2 py-1 text-[11px] text-[#d6d7db] hover:bg-white/[0.09]"
                  >
                    <Download className="h-3 w-3" />
                    Bajar
                  </button>
                </div>
              </div>

              <textarea
                id="guion-json-editor"
                value={jsonText}
                onChange={(e) => onJsonTextChange(e.target.value)}
                spellCheck={false}
                className="studio-scroll h-[300px] w-full resize-y rounded-md border border-white/[0.12] bg-[#0b0c0f] p-3 font-mono-doc text-[11.5px] leading-relaxed text-[#dce0e6] outline-none focus:border-[#d62826]"
              />

              <button
                type="button"
                onClick={onApplyJson}
                className="mt-2.5 flex h-9 w-full items-center justify-center gap-2 rounded-md bg-white/[0.1] text-xs font-semibold text-white transition hover:bg-white/[0.18]"
              >
                <FileJson className="h-3.5 w-3.5" />
                Aplicar cambios del guion
              </button>
            </div>

            {/* Validation feedback (errors / warnings) */}
            {(validation.errors.length > 0 || validation.warnings.length > 0) && (
              <div className="space-y-2 rounded-md border border-white/[0.1] bg-[#18191e] p-3 text-xs">
                {validation.errors.map((err, i) => (
                  <p key={i} className="flex items-start gap-2 text-[#ff7b7b]">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{err}</span>
                  </p>
                ))}
                {validation.warnings.map((w, i) => (
                  <p key={i} className="flex items-start gap-2 text-[#f2c46d]">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>AVISO: {w}</span>
                  </p>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ================= FOTOS TAB ================= */}
        {activeTab === 'fotos' && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <input
                ref={batchInputRef}
                type="file"
                multiple
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    onUploadBatchPhotos(e.target.files);
                  }
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => batchInputRef.current?.click()}
                className="flex h-9 flex-1 items-center justify-center gap-2 rounded-md bg-white text-xs font-semibold text-[#111214] transition hover:bg-[#e5e2db] whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5" />
                Subir lote
              </button>

              <input
                ref={mapInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onUploadCustomMap(f);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => mapInputRef.current?.click()}
                className="flex h-9 items-center justify-center gap-1.5 rounded-md border border-white/[0.12] bg-white/[0.04] px-3 text-xs font-medium text-[#e7e5df] transition hover:bg-white/[0.1] whitespace-nowrap"
              >
                <MapIcon className="h-3.5 w-3.5" />
                Mapa propio
              </button>
            </div>

            {customMapName && (
              <div className="flex items-center justify-between rounded-md border border-white/[0.1] bg-white/[0.04] px-3 py-2 text-xs">
                <span className="truncate text-[#e6e4de]">Fondo: {customMapName}</span>
                <button
                  type="button"
                  onClick={onClearCustomMap}
                  className="ml-2 text-[#ff8383] hover:underline whitespace-nowrap"
                >
                  Usar mapa real
                </button>
              </div>
            )}

            <p className="text-xs leading-relaxed text-[#8f9197]">
              Las fotos subidas se muestran a todo color con borde crema, sombra, pin y cuerda roja. Si falta alguna, se usa una silueta de archivo limpia.
            </p>

            {/* Scene photo slots */}
            <div className="divide-y divide-white/[0.07]">
              {guion.escenas.map((esc, sIdx) => {
                const list = esc.fotos || [];
                if (list.length === 0) {
                  return (
                    <div key={sIdx} className="py-3">
                      <p className="text-xs font-semibold text-[#e6e4de]">
                        Escena {sIdx + 1} · {esc.etiqueta || 'Mapa'}
                      </p>
                      <p className="mt-1 text-xs text-[#888a90]">
                        {esc.lugares?.length
                          ? `Escena de mapa (${esc.lugares.map((l) => l.nombre).join(' → ')})`
                          : 'Sin fotos definidas en el guion.'}
                      </p>
                    </div>
                  );
                }

                return (
                  <div key={sIdx} className="space-y-2.5 py-3.5">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-[#f0eee9]">
                        Escena {sIdx + 1} · {esc.etiqueta || 'Fotos'}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          const ps = scenes[sIdx];
                          if (ps) onSeek(ps.T + Math.min(ps.d * 0.78, ps.d - 0.6));
                        }}
                        className="text-[11px] text-[#9b9da2] hover:text-white"
                      >
                        Ir a escena
                      </button>
                    </div>

                    {list.map((foto, fIdx) => {
                      const asset = lookupPhoto(foto.archivo);
                      const inputId = `photo-slot-${sIdx}-${fIdx}`;
                      return (
                        <div
                          key={`${sIdx}-${fIdx}-${foto.archivo}`}
                          className="flex items-center gap-3 rounded-md border border-white/[0.08] bg-[#0e1014] p-2"
                        >
                          <div className="h-12 w-16 shrink-0 overflow-hidden rounded bg-[#1a1c22] ring-1 ring-white/10">
                            {asset ? (
                              <img
                                src={asset.url}
                                alt={foto.pie || foto.archivo}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-[#5c5f68]">
                                <ImageIcon className="h-4 w-4" />
                              </div>
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <p className="truncate font-mono-doc text-[11px] text-[#eceae4]">
                              {foto.archivo}
                            </p>
                            <p className="truncate text-[11px] text-[#8d8f95]">
                              {foto.pie || 'Sin pie de foto'}
                              {foto.circulo ? ' · círculo' : ''}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            <input
                              id={inputId}
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) onUploadPhotoForSlot(foto.archivo, f);
                                e.target.value = '';
                              }}
                            />
                            <label
                              htmlFor={inputId}
                              className="cursor-pointer rounded border border-white/[0.12] bg-white/[0.05] px-2.5 py-1.5 text-[11px] font-medium text-[#f0eee9] transition hover:bg-white/[0.12]"
                            >
                              Elegir
                            </label>
                            {asset && (
                              <button
                                type="button"
                                aria-label={`Quitar ${foto.archivo}`}
                                onClick={() => onRemovePhoto(foto.archivo)}
                                className="rounded p-1.5 text-[#8f9197] transition hover:bg-white/[0.06] hover:text-[#ff7b7b]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ================= AUDIO TAB ================= */}
        {activeTab === 'audio' && (
          <div className="space-y-4">
            <input
              ref={voiceInputRef}
              type="file"
              accept="audio/*,.mp3,.wav,.m4a,.ogg"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onUploadVoiceFile(f);
                e.target.value = '';
              }}
            />

            <button
              type="button"
              onClick={() => voiceInputRef.current?.click()}
              disabled={isDecodingAudio}
              className="flex w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-white/20 bg-[#0e1014] px-4 py-6 text-center transition hover:border-white/40 hover:bg-white/[0.03] disabled:opacity-60"
            >
              <FileAudio className="h-6 w-6 text-[#d5d6da]" />
              <span className="text-sm font-medium text-[#f0eee9]">
                {isDecodingAudio
                  ? 'Analizando silencios de la voz…'
                  : audioState
                  ? 'Cambiar archivo voz.mp3'
                  : 'Subir voz.mp3 (o WAV / M4A)'}
              </span>
              <span className="text-xs text-[#8d8f95]">
                Detecta la duración real y ajusta los cortes a las pausas.
              </span>
            </button>

            {audioError && (
              <p className="rounded-md border border-[#d62826]/40 bg-[#d62826]/10 p-3 text-xs text-[#ff9393]">
                {audioError}
              </p>
            )}

            {audioState ? (
              <div className="space-y-3 rounded-lg border border-white/[0.08] bg-[#0e1014] p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[#f0eee9]">
                      {audioState.fileName}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#9b9da2] tabular-nums">
                      Duración {formatTime(audioState.duration)} · {audioState.silences.length} pausas detectadas
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onRemoveVoice}
                    aria-label="Quitar archivo de voz"
                    className="rounded p-1.5 text-[#8f9197] hover:bg-white/[0.06] hover:text-[#ff7b7b]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <canvas
                  ref={waveCanvasRef}
                  width={680}
                  height={92}
                  className="h-[68px] w-full rounded border border-white/[0.06]"
                />
              </div>
            ) : (
              <p className="text-xs text-[#8d8f95]">
                Sin voz cargada todavía: la vista previa usa una duración estimada ({formatClock(scenes.reduce((a, s) => a + s.d, 0))}) a 140 palabras por minuto.
              </p>
            )}

            {/* Viral TikTok Subtitles section */}
            <div className="space-y-3 border-t border-white/[0.08] pt-4">
              <label className="flex cursor-pointer items-start gap-2.5 select-none">
                <input
                  type="checkbox"
                  checked={tiktokSubsEnabled}
                  onChange={(e) => onToggleTiktokSubs(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-white/25 bg-[#0e1014] accent-[#ffd84a]"
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#f0eee9]">
                    Subtítulos TikTok (2-4 palabras)
                  </p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-[#8d8f95]">
                    {audioState
                      ? 'Sincronizados con la duración y pausas reales de voz.mp3. Oculta la caja de frase para evitar choques.'
                      : 'Sincronizados con la narración estimada. Sube voz.mp3 para alinearlos a las pausas reales.'}
                  </p>
                </div>
              </label>

              <div className={`space-y-1.5 ${tiktokSubsEnabled ? 'opacity-100' : 'opacity-50'}`}>
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <label htmlFor="subtitle-offset-slider" className="font-medium text-[#d5d6da]">
                    Ajuste subtítulos (-1.0s a +1.0s)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono-doc tabular-nums text-[#ffd84a]">
                      {subtitleOffsetSec > 0 ? `+${subtitleOffsetSec.toFixed(2)}s` : `${subtitleOffsetSec.toFixed(2)}s`}
                    </span>
                    {Math.abs(subtitleOffsetSec) > 0.001 && (
                      <button
                        type="button"
                        onClick={() => onSubtitleOffsetChange(0)}
                        className="text-[10px] text-[#9b9da2] underline hover:text-white"
                      >
                        0.0s
                      </button>
                    )}
                  </div>
                </div>
                <input
                  id="subtitle-offset-slider"
                  type="range"
                  min={-1}
                  max={1}
                  step={0.05}
                  value={subtitleOffsetSec}
                  onChange={(e) => onSubtitleOffsetChange(parseFloat(e.target.value))}
                  disabled={!tiktokSubsEnabled}
                  className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-white/15 accent-[#ffd84a] disabled:cursor-not-allowed"
                />
                <div className="flex justify-between text-[10px] text-[#7a7c82]">
                  <span>-1.0s (adelantar)</span>
                  <span>0.0s</span>
                  <span>+1.0s (atrasar)</span>
                </div>
              </div>
            </div>

            {/* SFX section */}
            <div className="space-y-2.5 border-t border-white/[0.08] pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-[#f0eee9]">Efectos de sonido</p>
                  <p className="text-[11px] text-[#8d8f95]">
                    Soplo de cámara, clics de máquina y golpe de sello.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onToggleSfx}
                  className={`rounded-md border px-3 py-1.5 text-xs font-medium transition ${
                    sfxEnabled
                      ? 'border-white/30 bg-white/[0.1] text-white'
                      : 'border-white/[0.08] bg-transparent text-[#8d8f95]'
                  }`}
                >
                  {sfxEnabled ? 'Activos' : 'Silenciados'}
                </button>
              </div>
              <button
                type="button"
                onClick={() => playSfxPreview()}
                className="flex h-8 items-center gap-1.5 rounded-md border border-white/[0.1] bg-white/[0.04] px-3 text-xs text-[#d6d7db] hover:bg-white/[0.09]"
              >
                <Volume2 className="h-3.5 w-3.5" />
                Probar golpe de sello
              </button>
            </div>

            {/* Scene cut table */}
            <div className="border-t border-white/[0.08] pt-4">
              <p className="mb-2 text-xs font-semibold text-[#f0eee9]">Cortes de escena</p>
              <div className="divide-y divide-white/[0.06] text-xs">
                {scenes.map((sc) => (
                  <button
                    key={sc.i}
                    type="button"
                    onClick={() => onSeek(sc.T + 0.4)}
                    className="flex w-full items-center justify-between py-2 text-left transition hover:bg-white/[0.03]"
                  >
                    <span className="flex items-center gap-2 truncate text-[#dcddd8]">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: rgbCss(sc.color) }}
                      />
                      {sc.i + 1}. {sc.escena.etiqueta || 'Escena'}
                    </span>
                    <span className="ml-2 shrink-0 font-mono-doc text-[11px] tabular-nums text-[#96989e]">
                      {formatTime(sc.T)} → {formatTime(sc.T + sc.d)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ================= NARRACIÓN TAB ================= */}
        {activeTab === 'narracion' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-[#9b9da2] tabular-nums">
                {wordCount} palabras · ~{Math.max(0.5, estMinutes).toFixed(1)} min
              </p>
              <button
                type="button"
                onClick={handleCopyNarration}
                className="flex h-8 items-center gap-1.5 rounded-md bg-white px-3 text-xs font-semibold text-[#111214] transition hover:bg-[#e5e2db] whitespace-nowrap"
              >
                {copiedNarration ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedNarration ? 'Copiado' : 'Copiar texto'}
              </button>
            </div>

            <div className="rounded-lg border border-white/[0.08] bg-[#0e1014] p-4 text-[13.5px] leading-relaxed text-[#e8e5de]">
              {fullNarration || 'Añade texto en el campo «narracion» de cada escena.'}
            </div>

            <p className="text-xs leading-relaxed text-[#8d8f95]">
              Usa este texto exacto para grabar o generar tu archivo <span className="font-mono-doc text-[#c7c9ce]">voz.mp3</span> y súbelo en la pestaña Audio.
            </p>

            {/* Suggested photo prompts for missing images */}
            {validation.missingPhotos.length > 0 && (
              <div className="border-t border-white/[0.08] pt-4">
                <p className="mb-2 text-xs font-semibold text-[#f0eee9]">
                  Fotos faltantes ({validation.missingPhotos.length})
                </p>
                <div className="space-y-2.5">
                  {guion.escenas.flatMap((esc, sIdx) =>
                    (esc.fotos || [])
                      .filter((f) => !lookupPhoto(f.archivo))
                      .map((f) => {
                        const prompt = photoPrompts[f.archivo];
                        return (
                          <div
                            key={`${sIdx}-${f.archivo}`}
                            className="rounded-md border border-white/[0.08] bg-[#0e1014] p-2.5 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate font-mono-doc text-[11px] text-[#f0eee9]">
                                {f.archivo}
                              </span>
                              {prompt && (
                                <button
                                  type="button"
                                  onClick={() => handleCopyPrompt(f.archivo, prompt)}
                                  className="text-[11px] text-[#a9abb0] hover:text-white whitespace-nowrap"
                                >
                                  {copiedPrompt === f.archivo ? 'Copiado' : 'Copiar prompt'}
                                </button>
                              )}
                            </div>
                            {prompt && (
                              <p className="mt-1 text-[11px] leading-relaxed text-[#8d8f95]">
                                {prompt}
                              </p>
                            )}
                          </div>
                        );
                      })
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
