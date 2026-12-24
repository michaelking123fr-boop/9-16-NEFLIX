import type { Escena, SubtitleCue, SubtitleToken } from '../types/documentary';

export interface SpeechInterval {
  start: number;
  end: number;
}

export interface AudioBufferLike {
  sampleRate: number;
  length: number;
  numberOfChannels: number;
  getChannelData(channel: number): Float32Array;
}

// Short Spanish connectors/articles that should stay paired with the following word (e.g. "en 1519")
const GLUE_WORDS = new Set([
  'a', 'al', 'de', 'del', 'el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas',
  'en', 'con', 'sin', 'por', 'para', 'entre', 'sobre', 'bajo', 'hacia', 'hasta',
  'desde', 'ante', 'tras', 'según', 'contra', 'durante', 'mediante',
  'y', 'e', 'o', 'u', 'ni', 'pero', 'sino', 'que', 'si', 'no', 'se', 'lo', 'le',
  'les', 'me', 'te', 'nos', 'os', 'su', 'sus', 'mi', 'mis', 'tu', 'tus', 'ese',
  'esa', 'este', 'esta', 'esos', 'esas', 'estos', 'estas', 'aquel', 'más', 'muy',
  'tan', 'ya', 'es', 'son', 'era', 'fue', 'ha', 'han', 'había', 'como', 'cuando',
]);

const STOPWORDS = new Set([
  ...GLUE_WORDS,
  'todo', 'toda', 'todos', 'todas', 'otro', 'otra', 'otros', 'otras', 'mismo',
  'misma', 'donde', 'quien', 'cual', 'cuales', 'porque', 'aunque', 'mientras',
  'luego', 'después', 'antes', 'entonces', 'aquí', 'allí', 'ahora', 'hoy',
  'solo', 'sólo', 'también', 'tampoco', 'habían', 'fueron', 'estaba', 'estaban',
  'estar', 'ser', 'tener', 'tenía', 'hacer', 'hizo', 'puede', 'pueden', 'podía',
  'sido', 'siendo', 'cada', 'casi', 'algo', 'nada', 'parte', 'vez', 'veces',
  'dos', 'tres', 'había', 'ellos', 'ellas', 'nosotros', 'usted', 'ustedes',
]);

// High-impact documentary / history / mystery keywords worth highlighting in yellow
const IMPACT_KEYWORDS = new Set([
  'misterio', 'misterioso', 'misteriosa', 'secreto', 'secretos', 'secreta',
  'verdad', 'mentira', 'oculto', 'oculta', 'ocultos', 'muerte', 'muerto',
  'muertos', 'sangre', 'oro', 'plata', 'imperio', 'guerra', 'batalla',
  'traición', 'traicion', 'maldición', 'maldicion', 'leyenda', 'leyendas',
  'crimen', 'asesinato', 'asesino', 'prueba', 'pruebas', 'evidencia', 'pista',
  'pistas', 'mapa', 'tesoro', 'desapareció', 'desaparecio', 'desaparecieron',
  'descubrió', 'descubrio', 'descubrieron', 'prohibido', 'prohibida',
  'nunca', 'nadie', 'jamás', 'jamas', 'imposible', 'falso', 'falsa', 'clave',
  'milagro', 'sombra', 'sombras', 'oscuro', 'oscura', 'terror', 'fantasma',
  'fantasmas', 'cadáver', 'cadaver', 'cuerpo', 'fuego', 'isla', 'mar', 'océano',
  'oceano', 'nuevo', 'mundo', 'siglo', 'siglos', 'millón', 'millon', 'millones',
  'archivo', 'archivos', 'carta', 'cartas', 'ruta', 'rutas', 'barco', 'barcos',
  'flota', 'corona', 'reina', 'rey', 'ejército', 'ejercito', 'ciudad', 'ruinas',
  'templo', 'tierra', 'noche', 'silencio', 'verdadero', 'verdadera', 'real',
  'peligro', 'trampa', 'enigma', 'historia', 'expedición', 'expedicion',
  'navegante', 'pirata', 'piratas', 'maldito', 'maldita', 'maldecido',
]);

const ROMAN_RE = /^(?:I|II|III|IV|V|VI|VII|VIII|IX|X|XI|XII|XIII|XIV|XV|XVI|XVII|XVIII|XIX|XX|XXI|XXII)$/;

function stripPunct(word: string): string {
  return word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
}

function normalizeWord(word: string): string {
  return stripPunct(word)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function hasStrongBreak(word: string): boolean {
  return /[.!?;:…]$/.test(word);
}

function hasCommaBreak(word: string): boolean {
  return /[,—–]$/.test(word);
}

function isGlueWord(word: string): boolean {
  const clean = stripPunct(word).toLowerCase();
  return GLUE_WORDS.has(clean);
}

function isNumericToken(word: string): boolean {
  return /\d/.test(word);
}

/**
 * Splits narration text into crisp TikTok-style blocks of 2 to 4 words,
 * keeping short prepositions/articles attached to the following word
 * (e.g. "en 1519", "de la").
 */
export function splitIntoSubtitleChunks(text: string): string[][] {
  const rawWords = String(text || '')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);

  if (rawWords.length === 0) return [];
  if (rawWords.length <= 4) return [rawWords];

  const chunks: string[][] = [];
  let cur: string[] = [];

  for (let i = 0; i < rawWords.length; i++) {
    const word = rawWords[i];
    const next = rawWords[i + 1];
    cur.push(word);

    const endsStrong = hasStrongBreak(word);
    const endsComma = hasCommaBreak(word);
    const len = cur.length;

    // Never flush right after a glue word if a next word exists and we have room
    const shouldGlueNext = Boolean(next) && isGlueWord(word) && !endsStrong && !endsComma;
    const nextIsNumber = Boolean(next) && isNumericToken(next);

    if (endsStrong && len >= 2) {
      chunks.push(cur);
      cur = [];
      continue;
    }

    if (endsComma && len >= 2) {
      chunks.push(cur);
      cur = [];
      continue;
    }

    if (len >= 4) {
      chunks.push(cur);
      cur = [];
      continue;
    }

    // Break at 3 words unless current word glues onto the next (especially a number/year like "en 1519")
    if (len === 3) {
      if (shouldGlueNext || (nextIsNumber && isGlueWord(word))) {
        // Let the 4th word join this chunk (e.g. "partió en 1519" or "llegó a 1492")
        continue;
      }
      // If the word right before a short glue word makes a balanced 2+2, let it break cleanly
      if (next && isGlueWord(next) && rawWords.length - (i + 1) >= 2) {
        chunks.push(cur);
        cur = [];
        continue;
      }
      // If next word is the very last word AND it's short, prefer 4 over 3+1
      if (i === rawWords.length - 2) {
        continue;
      }
      chunks.push(cur);
      cur = [];
      continue;
    }

    // At 2 words: if the very next word is a glue word starting a prepositional phrase like "en 1519"
    // and we still have plenty of words left, flush early so "en 1519" stays together cleanly
    if (len === 2 && next && isGlueWord(next) && rawWords[i + 2] && isNumericToken(rawWords[i + 2])) {
      chunks.push(cur);
      cur = [];
      continue;
    }

    // Keep chunks of 2 when followed by strong break on next is risky; wait until len 3 or punctuation
  }

  if (cur.length > 0) {
    chunks.push(cur);
  }

  // Rebalance any lonely 1-word chunk with its neighbor so blocks stay strictly 2-4 words whenever possible
  for (let i = 0; i < chunks.length; i++) {
    if (chunks[i].length !== 1) continue;
    if (i > 0) {
      const prev = chunks[i - 1];
      if (prev.length >= 3) {
        // Move last word of previous chunk to current: 4+1 -> 3+2, 3+1 -> 2+2
        const moved = prev.pop()!;
        chunks[i].unshift(moved);
      } else if (prev.length + 1 <= 4) {
        prev.push(chunks[i][0]);
        chunks.splice(i, 1);
        i--;
      }
    } else if (i + 1 < chunks.length) {
      const nextChunk = chunks[i + 1];
      if (nextChunk.length >= 3) {
        const moved = nextChunk.shift()!;
        chunks[i].push(moved);
      } else if (nextChunk.length + 1 <= 4) {
        nextChunk.unshift(chunks[i][0]);
        chunks.splice(i, 1);
        i--;
      }
    }
  }

  // Also fix any case where a chunk ends on a glue word right before a number/year (e.g. "... en" | "1519 ...")
  for (let i = 0; i < chunks.length - 1; i++) {
    const c = chunks[i];
    const n = chunks[i + 1];
    if (c.length >= 3 && n.length <= 3) {
      const last = c[c.length - 1];
      if (isGlueWord(last) && !hasStrongBreak(last) && !hasCommaBreak(last)) {
        n.unshift(c.pop()!);
      }
    }
  }

  return chunks.filter((c) => c.length > 0);
}

/**
 * Estimates relative spoken duration weight of a Spanish word based on vowel-cluster
 * syllables, character count, and natural punctuation pauses.
 */
export function syllableWeight(word: string): number {
  const clean = stripPunct(word);
  if (!clean) return 0.5;

  // Numbers take longer to pronounce when read aloud (e.g. "1519" -> "mil quinientos diecinueve")
  if (/\d/.test(clean)) {
    const digits = clean.replace(/\D/g, '').length;
    const base = digits >= 4 ? 5.2 : digits >= 3 ? 3.8 : digits >= 2 ? 2.4 : 1.5;
    const pause = hasStrongBreak(word) ? 1.8 : hasCommaBreak(word) ? 0.9 : 0;
    return base + pause;
  }

  const lower = clean.toLowerCase();
  const vowelGroups = lower.match(/[aeiouáéíóúü]+/gi);
  const syllables = vowelGroups ? vowelGroups.length : 1;
  const charBonus = Math.min(2.0, clean.length * 0.11);
  const pauseBonus = hasStrongBreak(word) ? 1.8 : hasCommaBreak(word) ? 0.9 : 0;

  return Math.max(0.7, syllables * 0.95 + charBonus + pauseBonus);
}

export function buildSceneKeywords(escena: Escena): Set<string> {
  const out = new Set<string>();
  const sources: string[] = [];
  if (escena.etiqueta) sources.push(escena.etiqueta);
  if (escena.sello) sources.push(escena.sello);
  if (escena.lugar) sources.push(escena.lugar);
  if (escena.frase) sources.push(escena.frase);
  if (escena.tesis?.respuesta) sources.push(escena.tesis.respuesta);
  if (escena.lugares) {
    for (const l of escena.lugares) {
      if (l.nombre) sources.push(l.nombre);
    }
  }

  for (const src of sources) {
    const parts = String(src).split(/\s+/);
    for (const p of parts) {
      const norm = normalizeWord(p);
      if (norm.length >= 4 && !STOPWORDS.has(p.toLowerCase().replace(/[^\p{L}]/gu, ''))) {
        out.add(norm);
      }
    }
  }
  return out;
}

export function isHighlightWord(
  word: string,
  prevWord: string | null,
  sceneKeywords: Set<string>,
  startsSentence: boolean
): boolean {
  const clean = stripPunct(word);
  if (!clean) return false;

  // Always highlight numbers, years, percentages, quantities
  if (/\d/.test(clean)) return true;

  // Roman numerals (centuries, monarchs) if 2+ chars or preceded by "siglo"
  const prevClean = prevWord ? normalizeWord(prevWord) : '';
  if (ROMAN_RE.test(clean) && (clean.length >= 2 || prevClean === 'siglo')) {
    return true;
  }

  const lowerClean = clean.toLowerCase();
  if (STOPWORDS.has(lowerClean)) return false;

  const norm = normalizeWord(clean);
  if (sceneKeywords.has(norm)) return true;

  // Strong documentary / viral keywords
  if (IMPACT_KEYWORDS.has(lowerClean) || IMPACT_KEYWORDS.has(norm)) return true;

  // Proper nouns mid-sentence (capitalized and not starting a sentence)
  if (!startsSentence && clean.length >= 3 && /^\p{Lu}/u.test(clean)) {
    return true;
  }

  return false;
}

/**
 * Analyzes real audio energy inside [sceneStart, sceneEnd] to trim leading/trailing
 * silence and identify active speech islands separated by breath pauses >= 0.18s.
 */
export function extractSpeechIntervals(
  buffer: AudioBufferLike | null,
  sceneStart: number,
  sceneEnd: number
): SpeechInterval[] {
  const duration = sceneEnd - sceneStart;
  if (!buffer || duration <= 0.4) {
    return [{ start: sceneStart, end: sceneEnd }];
  }

  const sr = buffer.sampleRate;
  const startSample = Math.max(0, Math.floor(sceneStart * sr));
  const endSample = Math.min(buffer.length, Math.ceil(sceneEnd * sr));
  if (endSample - startSample < Math.floor(sr * 0.25)) {
    return [{ start: sceneStart, end: sceneEnd }];
  }

  const chCount = buffer.numberOfChannels;
  const channels: Float32Array[] = [];
  for (let c = 0; c < chCount; c++) {
    channels.push(buffer.getChannelData(c));
  }

  const winSamples = Math.max(16, Math.floor(sr * 0.02)); // 20ms window
  const winDurSec = winSamples / sr;
  const rmsValues: number[] = [];
  let maxRms = 0;

  for (let i = startSample; i < endSample; i += winSamples) {
    const wEnd = Math.min(endSample, i + winSamples);
    let sumSq = 0;
    let count = 0;
    for (let j = i; j < wEnd; j += 2) {
      let peak = 0;
      for (let c = 0; c < chCount; c++) {
        const v = Math.abs(channels[c][j]);
        if (v > peak) peak = v;
      }
      sumSq += peak * peak;
      count++;
    }
    const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
    rmsValues.push(rms);
    if (rms > maxRms) maxRms = rms;
  }

  if (maxRms < 0.008) {
    return [{ start: sceneStart, end: sceneEnd }];
  }

  // Adaptive threshold relative to scene peak (robust for quiet or loud voz.mp3 recordings)
  const threshold = Math.max(0.012, maxRms * 0.08);
  const minPauseWins = Math.ceil(0.18 / winDurSec); // 180ms pause separates speech islands
  const minIslandWins = Math.ceil(0.10 / winDurSec); // ignore tiny clicks < 100ms

  const intervals: SpeechInterval[] = [];
  let inSpeech = false;
  let speechStartWin = 0;
  let silentCount = 0;
  let lastLoudWin = 0;

  for (let w = 0; w < rmsValues.length; w++) {
    const loud = rmsValues[w] >= threshold;
    if (loud) {
      if (!inSpeech) {
        inSpeech = true;
        speechStartWin = w;
      }
      lastLoudWin = w;
      silentCount = 0;
    } else if (inSpeech) {
      silentCount++;
      if (silentCount >= minPauseWins) {
        if (lastLoudWin - speechStartWin + 1 >= minIslandWins) {
          intervals.push({
            start: Math.max(sceneStart, sceneStart + speechStartWin * winDurSec - 0.03),
            end: Math.min(sceneEnd, sceneStart + (lastLoudWin + 1) * winDurSec + 0.04),
          });
        }
        inSpeech = false;
      }
    }
  }

  if (inSpeech && lastLoudWin - speechStartWin + 1 >= minIslandWins) {
    intervals.push({
      start: Math.max(sceneStart, sceneStart + speechStartWin * winDurSec - 0.03),
      end: Math.min(sceneEnd, sceneStart + (lastLoudWin + 1) * winDurSec + 0.04),
    });
  }

  if (intervals.length === 0) {
    return [{ start: sceneStart, end: sceneEnd }];
  }

  // Ensure intervals do not overlap after safety padding
  for (let i = 1; i < intervals.length; i++) {
    if (intervals[i].start < intervals[i - 1].end) {
      const mid = (intervals[i - 1].end + intervals[i].start) / 2;
      intervals[i - 1].end = mid;
      intervals[i].start = mid;
    }
  }

  return intervals;
}

/**
 * Maps a cumulative voiced-time coordinate v in [0, totalVoiced] onto real clock time
 * using the detected speech islands (skipping silent breath pauses cleanly).
 */
function voicedToClock(intervals: SpeechInterval[], voicedPos: number): number {
  let rem = Math.max(0, voicedPos);
  for (const seg of intervals) {
    const segDur = Math.max(0, seg.end - seg.start);
    if (rem <= segDur) {
      return seg.start + rem;
    }
    rem -= segDur;
  }
  return intervals[intervals.length - 1].end;
}

export function buildSubtitlesForScenes(
  escenas: Escena[],
  marcas: number[],
  audioBuffer: AudioBufferLike | null
): SubtitleCue[] {
  const cues: SubtitleCue[] = [];

  for (let i = 0; i < escenas.length; i++) {
    const esc = escenas[i];
    const text = String(esc.narracion || '').trim();
    if (!text) continue;

    const sceneStart = marcas[i] ?? 0;
    const sceneEnd = marcas[i + 1] ?? sceneStart + 5;
    if (sceneEnd <= sceneStart) continue;

    const chunks = splitIntoSubtitleChunks(text);
    if (chunks.length === 0) continue;

    const keywords = buildSceneKeywords(esc);
    const intervals = extractSpeechIntervals(audioBuffer, sceneStart, sceneEnd);
    const totalVoiced = intervals.reduce((acc, s) => acc + Math.max(0, s.end - s.start), 0);
    if (totalVoiced <= 0.05) continue;

    const weights = chunks.map((chunk) =>
      chunk.reduce((acc, w) => acc + syllableWeight(w), 0)
    );
    const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;

    let cumWeight = 0;
    let prevGlobalWord: string | null = null;
    let startsSentence = true;

    chunks.forEach((chunk, cIdx) => {
      const startVoiced = (cumWeight / totalWeight) * totalVoiced;
      cumWeight += weights[cIdx];
      const endVoiced = (cumWeight / totalWeight) * totalVoiced;

      const start = voicedToClock(intervals, startVoiced);
      const end = voicedToClock(intervals, endVoiced);

      const tokens: SubtitleToken[] = chunk.map((w) => {
        const highlight = isHighlightWord(w, prevGlobalWord, keywords, startsSentence);
        startsSentence = hasStrongBreak(w);
        prevGlobalWord = w;
        return {
          text: w.toUpperCase(),
          highlight,
        };
      });

      cues.push({
        sceneIndex: i,
        start,
        end: Math.max(start + 0.12, end),
        tokens,
        text: tokens.map((tk) => tk.text).join(' '),
      });
    });
  }

  return cues;
}

/**
 * Returns the active subtitle cue at time `t`, shifted by `offsetSec`:
 * positive offset delays subtitles (+0.3s -> appears 0.3s later),
 * negative offset advances subtitles (-0.3s -> appears 0.3s earlier).
 */
export function getActiveSubtitle(
  cues: SubtitleCue[],
  t: number,
  offsetSec = 0
): SubtitleCue | null {
  if (cues.length === 0) return null;
  const q = t - offsetSec;

  // Binary search for fast per-frame rendering
  let lo = 0;
  let hi = cues.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const c = cues[mid];
    if (q < c.start) {
      hi = mid - 1;
    } else if (q >= c.end) {
      lo = mid + 1;
    } else {
      return c;
    }
  }
  return null;
}
