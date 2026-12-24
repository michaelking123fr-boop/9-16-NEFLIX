import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSceneKeywords,
  buildSubtitlesForScenes,
  extractSpeechIntervals,
  getActiveSubtitle,
  isHighlightWord,
  splitIntoSubtitleChunks,
  syllableWeight,
  type AudioBufferLike,
} from './subtitles';

test('splitIntoSubtitleChunks produces 2-4 word blocks and keeps "en 1519" together', () => {
  const chunks = splitIntoSubtitleChunks(
    'El navegante partió desde Huelva en 1519 rumbo a lo desconocido. Nadie volvió a saber de su barco.'
  );
  assert.ok(chunks.length >= 4);
  for (const c of chunks) {
    assert.ok(c.length >= 2 && c.length <= 4, `Chunk "${c.join(' ')}" should be 2-4 words`);
  }
  const joined = chunks.map((c) => c.join(' ').toLowerCase());
  assert.ok(
    joined.some((j) => j.includes('en 1519')),
    `Expected "en 1519" to stay together, got: ${JSON.stringify(joined)}`
  );
});

test('syllableWeight gives numbers and longer words greater duration weight', () => {
  assert.ok(syllableWeight('1519') > syllableWeight('el'));
  assert.ok(syllableWeight('expedición.') > syllableWeight('de'));
});

test('isHighlightWord highlights years, numbers, scene keywords, and key nouns', () => {
  const kw = buildSceneKeywords({
    narracion: 'En 1519 zarpó de Sevilla hacia un misterio oculto.',
    etiqueta: 'LA RUTA',
    sello: 'CLASIFICADO',
    lugares: [{ nombre: 'Sevilla', lat: 37.39, lon: -5.98 }],
  });
  assert.equal(isHighlightWord('1519', 'en', kw, false), true);
  assert.equal(isHighlightWord('Sevilla', 'de', kw, false), true);
  assert.equal(isHighlightWord('misterio', 'un', kw, false), true);
  assert.equal(isHighlightWord('de', 'zarpó', kw, false), false);
});

test('extractSpeechIntervals trims leading and trailing silence and splits internal pauses', () => {
  const sr = 1000;
  const totalSec = 6;
  const data = new Float32Array(sr * totalSec);
  // Speech from 0.8s to 2.4s
  for (let i = 800; i < 2400; i++) data[i] = 0.6 * Math.sin(i * 0.2);
  // Speech from 3.2s to 5.0s
  for (let i = 3200; i < 5000; i++) data[i] = 0.6 * Math.sin(i * 0.2);

  const mockBuf: AudioBufferLike = {
    sampleRate: sr,
    length: data.length,
    numberOfChannels: 1,
    getChannelData: () => data,
  };

  const intervals = extractSpeechIntervals(mockBuf, 0, totalSec);
  assert.equal(intervals.length, 2);
  assert.ok(intervals[0].start > 0.7 && intervals[0].start < 0.85);
  assert.ok(intervals[0].end > 2.35 && intervals[0].end < 2.5);
  assert.ok(intervals[1].start > 3.1 && intervals[1].start < 3.25);
  assert.ok(intervals[1].end > 4.95 && intervals[1].end < 5.1);
});

test('buildSubtitlesForScenes emits monotonic cues and getActiveSubtitle honors offsetSec', () => {
  const cues = buildSubtitlesForScenes(
    [
      {
        narracion: 'En 1519 una flota secreta zarpó desde Huelva con rumbo al misterio.',
        etiqueta: 'LA FLOTA',
      },
      {
        narracion: 'Tres meses después hallaron el mapa prohibido en la isla.',
        sello: 'PROHIBIDO',
      },
    ],
    [0, 5, 10],
    null
  );

  assert.ok(cues.length >= 4);
  for (let i = 1; i < cues.length; i++) {
    assert.ok(cues[i].start >= cues[i - 1].start, 'cues must be monotonic');
  }

  const first = cues[0];
  // With 0 offset, visible right inside first cue
  assert.equal(getActiveSubtitle(cues, first.start + 0.05, 0)?.text, first.text);
  // With +0.5s delay offset, should not appear yet at first.start + 0.05
  assert.equal(getActiveSubtitle(cues, first.start + 0.05, 0.5), null);
  // With +0.5s delay offset, should appear at first.start + 0.55
  assert.equal(getActiveSubtitle(cues, first.start + 0.55, 0.5)?.text, first.text);
  // With -0.5s advance offset, should appear 0.5s earlier
  assert.equal(getActiveSubtitle(cues, Math.max(0, cues[1].start - 0.35), -0.5)?.text, cues[1].text);
});
