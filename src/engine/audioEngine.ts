import type { AudioState, Guion } from '../types/documentary';
import { createRng, elementos, inicioFotos, SR, tiemposEscena } from './math';

let _sharedCtx: AudioContext | null = null;

function getAudioCtx(): AudioContext {
  if (!_sharedCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    _sharedCtx = new Ctx({ sampleRate: SR });
  }
  return _sharedCtx;
}

// Detect silence midpoints matching ffmpeg `silencedetect=n=-35dB:d=0.22`
export function detectSilences(buffer: AudioBuffer, thresholdDb = -35, minDuration = 0.22): number[] {
  const sr = buffer.sampleRate;
  const n = buffer.length;
  const channels = buffer.numberOfChannels;
  const data: Float32Array[] = [];
  for (let c = 0; c < channels; c++) data.push(buffer.getChannelData(c));

  const thresholdAmp = Math.pow(10, thresholdDb / 20);
  const windowSize = Math.max(128, Math.floor(sr * 0.02)); // 20ms chunks
  const silences: number[] = [];

  let inSilence = false;
  let silenceStart = 0;

  for (let i = 0; i < n; i += windowSize) {
    const end = Math.min(n, i + windowSize);
    let sumSq = 0;
    let count = 0;
    for (let j = i; j < end; j += 2) {
      let peak = 0;
      for (let c = 0; c < channels; c++) {
        const v = Math.abs(data[c][j]);
        if (v > peak) peak = v;
      }
      sumSq += peak * peak;
      count++;
    }
    const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
    const t = i / sr;

    if (rms < thresholdAmp) {
      if (!inSilence) {
        inSilence = true;
        silenceStart = t;
      }
    } else if (inSilence) {
      if (t - silenceStart >= minDuration) {
        silences.push((silenceStart + t) / 2);
      }
      inSilence = false;
    }
  }
  if (inSilence) {
    const total = n / sr;
    if (total - silenceStart >= minDuration) {
      silences.push((silenceStart + total) / 2);
    }
  }
  return silences;
}

function buildWaveform(buffer: AudioBuffer, bins = 240): number[] {
  const ch = buffer.getChannelData(0);
  const step = Math.max(1, Math.floor(ch.length / bins));
  const peaks: number[] = [];
  let maxPeak = 0.001;
  for (let i = 0; i < bins; i++) {
    const start = i * step;
    const end = Math.min(ch.length, start + step);
    let p = 0;
    for (let j = start; j < end; j += 16) {
      const a = Math.abs(ch[j]);
      if (a > p) p = a;
    }
    peaks.push(p);
    if (p > maxPeak) maxPeak = p;
  }
  return peaks.map((p) => p / maxPeak);
}

export async function decodeVoiceFile(file: File): Promise<AudioState> {
  const ctx = getAudioCtx();
  const arrayBuffer = await file.arrayBuffer();
  const buffer = await ctx.decodeAudioData(arrayBuffer.slice(0));
  const silences = detectSilences(buffer, -35, 0.22);
  const waveform = buildWaveform(buffer, 240);
  return {
    fileName: file.name,
    duration: buffer.duration,
    buffer,
    silences,
    waveform,
  };
}

// Generate exact procedural SFX track matching motor.py `efectos`
export function synthesizeSfxChannel(
  totalSec: number,
  marcas: number[],
  guion: Guion,
  sampleRate = SR
): Float32Array {
  const totalSamples = Math.max(1, Math.ceil(totalSec * sampleRate));
  const fx = new Float32Array(totalSamples);
  const rng = createRng(9);

  const poner = (s: Float32Array, en: number, gan: number) => {
    const start = Math.floor(en * sampleRate);
    if (start < 0 || start >= totalSamples) return;
    const end = Math.min(totalSamples, start + s.length);
    for (let i = start; i < end; i++) {
      fx[i] += gan * s[i - start];
    }
  };

  // Soplo (soft smoothed noise sweep on scene transitions)
  const L = Math.floor(1.8 * sampleRate);
  const rawNoise = new Float32Array(L);
  for (let i = 0; i < L; i++) {
    // Gaussian-like approximation
    rawNoise[i] = (rng() + rng() + rng() - 1.5) * 1.4;
  }
  const soplo = new Float32Array(L);
  let maxSoplo = 0.001;
  const win = 24;
  let running = 0;
  for (let i = 0; i < L; i++) {
    running += rawNoise[i];
    if (i >= win) running -= rawNoise[i - win];
    const env = Math.pow(Math.sin((Math.PI * i) / (L - 1)), 2);
    soplo[i] = (running / win) * env;
    const a = Math.abs(soplo[i]);
    if (a > maxSoplo) maxSoplo = a;
  }
  for (let i = 0; i < L; i++) soplo[i] /= maxSoplo;

  // Golpe (deep rubber stamp / year card thud)
  const Lg = Math.floor(0.7 * sampleRate);
  const golpe = new Float32Array(Lg);
  for (let i = 0; i < Lg; i++) {
    const tt = i / sampleRate;
    const freq = 60 * Math.exp(-tt * 7) + 42;
    golpe[i] = Math.sin(2 * Math.PI * freq * tt) * Math.exp(-tt * 8);
  }

  // Clic (typewriter key / pushpin click)
  const Lc = Math.floor(0.05 * sampleRate);
  const clic = new Float32Array(Lc);
  let maxClic = 0.001;
  for (let i = 0; i < Lc; i++) {
    const tc = i / sampleRate;
    clic[i] = (rng() * 2 - 1) * Math.exp(-tc * 160);
    const a = Math.abs(clic[i]);
    if (a > maxClic) maxClic = a;
  }
  for (let i = 0; i < Lc; i++) clic[i] /= maxClic;

  // Schedule exact SFX cues mirroring motor.py
  for (let i = 0; i < guion.escenas.length; i++) {
    const e = guion.escenas[i];
    const ini = marcas[i];
    const dur = marcas[i + 1] - marcas[i];
    const cosas = elementos(e);
    const esMapa = Boolean(e.lugares && e.lugares.length > 0);
    const { entradas, tSello } = tiemposEscena(dur, cosas.length, inicioFotos(guion, i), esMapa);

    if (i > 0) poner(soplo, ini + 0.1, 0.09);
    if (i > 0 && e.lugar && e.fecha) poner(golpe, ini + 0.9, 0.08);

    cosas.forEach((c, idx) => {
      const te = entradas[idx];
      poner(clic, ini + te + 0.12, 0.07);
      if (c._tipo === 'nota') {
        const largo = (c.lineas || []).slice(0, 6).reduce((a, s) => a + String(s).length, 0);
        for (let k = 0; k < largo; k += 2) {
          poner(clic, ini + te + 0.35 + k / 30, 0.035);
        }
      }
    });

    if (e.sello) {
      poner(golpe, ini + tSello + 0.25, 0.18);
    }
  }

  return fx;
}

// Mix original voice buffer (untouched volume!) + subtle SFX into a single AudioBuffer
export async function buildMixedAudioBuffer(
  voiceBuffer: AudioBuffer | null,
  totalSec: number,
  marcas: number[],
  guion: Guion,
  includeSfx: boolean
): Promise<AudioBuffer> {
  const sr = voiceBuffer ? voiceBuffer.sampleRate : SR;
  const channels = voiceBuffer ? Math.max(1, voiceBuffer.numberOfChannels) : 2;
  const length = Math.max(1, Math.ceil(totalSec * sr));

  const ctx = getAudioCtx();
  const out = ctx.createBuffer(channels, length, sr);
  const fx = includeSfx ? synthesizeSfxChannel(totalSec, marcas, guion, sr) : null;

  for (let c = 0; c < channels; c++) {
    const dst = out.getChannelData(c);
    const src = voiceBuffer ? voiceBuffer.getChannelData(Math.min(c, voiceBuffer.numberOfChannels - 1)) : null;
    for (let i = 0; i < length; i++) {
      const v = src && i < src.length ? src[i] : 0;
      const f = fx && i < fx.length ? fx[i] : 0;
      dst[i] = Math.max(-1, Math.min(1, v + f));
    }
  }
  return out;
}

export class RealtimeAudioPlayer {
  private source: AudioBufferSourceNode | null = null;
  private isPlaying = false;
  private startCtxTime = 0;
  private startOffset = 0;

  async play(mixedBuffer: AudioBuffer, offsetSec: number) {
    this.stop();
    const ctx = getAudioCtx();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    const src = ctx.createBufferSource();
    src.buffer = mixedBuffer;
    src.connect(ctx.destination);
    const clamped = Math.max(0, Math.min(offsetSec, Math.max(0, mixedBuffer.duration - 0.05)));
    src.start(0, clamped);
    this.source = src;
    this.startCtxTime = ctx.currentTime;
    this.startOffset = clamped;
    this.isPlaying = true;
    src.onended = () => {
      if (this.source === src) {
        this.isPlaying = false;
        this.source = null;
      }
    };
  }

  getCurrentTime(): number | null {
    if (!this.isPlaying) return null;
    const ctx = getAudioCtx();
    return this.startOffset + (ctx.currentTime - this.startCtxTime);
  }

  stop() {
    if (this.source) {
      try {
        this.source.stop();
      } catch {
        // ignore if already stopped
      }
      this.source.disconnect();
      this.source = null;
    }
    this.isPlaying = false;
  }
}

// Play a quick stamp/click test sound so user can verify SFX level
export async function playSfxPreview() {
  const ctx = getAudioCtx();
  if (ctx.state === 'suspended') await ctx.resume();
  const Lg = Math.floor(0.45 * ctx.sampleRate);
  const buf = ctx.createBuffer(1, Lg, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < Lg; i++) {
    const tt = i / ctx.sampleRate;
    const freq = 60 * Math.exp(-tt * 7) + 42;
    d[i] = Math.sin(2 * Math.PI * freq * tt) * Math.exp(-tt * 8) * 0.25;
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.connect(ctx.destination);
  src.start();
}
