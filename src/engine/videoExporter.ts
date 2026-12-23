import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import type { ExportProgress } from '../types/documentary';
import { DocumentaryEngine } from './docEngine';
import { FPS } from './math';

export interface ExportResult {
  blob: Blob;
  filename: string;
  formatLabel: string;
}

function canUseWebCodecsH264(): boolean {
  return (
    typeof window !== 'undefined' &&
    'VideoEncoder' in window &&
    'VideoFrame' in window &&
    typeof VideoEncoder.isConfigSupported === 'function'
  );
}

export async function exportDocumentaryMp4(
  engine: DocumentaryEngine,
  mixedAudio: AudioBuffer | null,
  baseFileName: string,
  onProgress: (p: ExportProgress) => void,
  signal: AbortSignal
): Promise<ExportResult> {
  const outW = engine.W;
  const outH = engine.H;
  const resTag = `${outW}×${outH}`;
  const isVert = engine.aspect === '9:16';
  const fileSuffix = isVert ? '9x16_1080x1920' : '16x9_1920x1080';
  const totalFrames = Math.max(1, Math.ceil(engine.total * FPS));
  const tStart = performance.now();
  const safeName = baseFileName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '') || 'documental';

  const update = (
    phase: ExportProgress['phase'],
    currentFrame: number,
    formatLabel: string,
    error?: string
  ) => {
    onProgress({
      active: phase !== 'listo' && phase !== 'error',
      phase,
      currentFrame,
      totalFrames,
      percent: Math.min(100, Math.round((currentFrame / totalFrames) * 100)),
      elapsedSec: (performance.now() - tStart) / 1000,
      formatLabel,
      error,
    });
  };

  // Strategy 1: Deterministic WebCodecs H.264 + AAC -> TRUE MP4 30fps via mp4-muxer
  if (canUseWebCodecsH264()) {
    try {
      const videoConfig: VideoEncoderConfig = {
        codec: 'avc1.4d002a', // H.264 Main Profile L4.2 (supports 1920x1080 & 1080x1920 @ 30fps)
        width: outW,
        height: outH,
        bitrate: 6_500_000,
        framerate: FPS,
        latencyMode: 'quality',
      };
      const vSupport = await VideoEncoder.isConfigSupported(videoConfig);
      if (vSupport.supported) {
        update('preparando', 0, `MP4 H.264 ${resTag}`);

        let audioSupported = false;
        let audioConfig: AudioEncoderConfig | null = null;
        if (mixedAudio && 'AudioEncoder' in window && typeof AudioEncoder.isConfigSupported === 'function') {
          audioConfig = {
            codec: 'mp4a.40.2',
            sampleRate: mixedAudio.sampleRate,
            numberOfChannels: Math.min(2, mixedAudio.numberOfChannels),
            bitrate: 192_000,
          };
          try {
            const aSupport = await AudioEncoder.isConfigSupported(audioConfig);
            audioSupported = Boolean(aSupport.supported);
          } catch {
            audioSupported = false;
          }
        }

        const target = new ArrayBufferTarget();
        const muxer = new Muxer({
          target,
          video: {
            codec: 'avc',
            width: outW,
            height: outH,
          },
          audio:
            audioSupported && audioConfig
              ? {
                  codec: 'aac',
                  sampleRate: audioConfig.sampleRate,
                  numberOfChannels: audioConfig.numberOfChannels,
                }
              : undefined,
          fastStart: 'in-memory',
        });

        let encErr: Error | null = null;
        const videoEncoder = new VideoEncoder({
          output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
          error: (e) => {
            encErr = e;
          },
        });
        videoEncoder.configure(videoConfig);

        const offCanvas = document.createElement('canvas');
        offCanvas.width = outW;
        offCanvas.height = outH;
        const ctx = offCanvas.getContext('2d', { alpha: false })!;

        for (let i = 0; i < totalFrames; i++) {
          if (signal.aborted) {
            videoEncoder.close();
            throw new Error('Exportación cancelada por el usuario.');
          }
          if (encErr) throw encErr;

          engine.renderFrame(ctx, i / FPS);
          const timestampUs = Math.round((i / FPS) * 1_000_000);
          const durationUs = Math.round((1 / FPS) * 1_000_000);
          const frame = new VideoFrame(offCanvas, {
            timestamp: timestampUs,
            duration: durationUs,
          });
          videoEncoder.encode(frame, { keyFrame: i % 60 === 0 });
          frame.close();

          // Throttle queue so GPU/CPU stays responsive
          while (videoEncoder.encodeQueueSize > 8) {
            await new Promise((r) => setTimeout(r, 8));
          }
          if (i % 3 === 0 || i === totalFrames - 1) {
            update('renderizando', i + 1, `MP4 H.264 ${resTag}`);
            await new Promise((r) => setTimeout(r, 0));
          }
        }

        await videoEncoder.flush();
        videoEncoder.close();

        // Encode audio track (voice + SFX mixed)
        if (audioSupported && audioConfig && mixedAudio) {
          update('codificando', totalFrames, `MP4 H.264 + AAC (${resTag})`);
          const audioEncoder = new AudioEncoder({
            output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
            error: (e) => {
              console.warn('AudioEncoder warning:', e);
            },
          });
          audioEncoder.configure(audioConfig);

          const chCount = audioConfig.numberOfChannels;
          const sr = audioConfig.sampleRate;
          const blockSize = 1024;
          const totalSamples = mixedAudio.length;
          const ch0 = mixedAudio.getChannelData(0);
          const ch1 = mixedAudio.numberOfChannels > 1 ? mixedAudio.getChannelData(1) : ch0;

          for (let offset = 0; offset < totalSamples; offset += blockSize) {
            if (signal.aborted) {
              audioEncoder.close();
              throw new Error('Exportación cancelada por el usuario.');
            }
            const frames = Math.min(blockSize, totalSamples - offset);
            const planar = new Float32Array(frames * chCount);
            planar.set(ch0.subarray(offset, offset + frames), 0);
            if (chCount > 1) {
              planar.set(ch1.subarray(offset, offset + frames), frames);
            }
            const audioData = new AudioData({
              format: 'f32-planar',
              sampleRate: sr,
              numberOfFrames: frames,
              numberOfChannels: chCount,
              timestamp: Math.round((offset / sr) * 1_000_000),
              data: planar,
            });
            audioEncoder.encode(audioData);
            audioData.close();
            if (offset % (blockSize * 40) === 0) {
              await new Promise((r) => setTimeout(r, 0));
            }
          }
          await audioEncoder.flush();
          audioEncoder.close();
        }

        muxer.finalize();
        const blob = new Blob([target.buffer], { type: 'video/mp4' });
        update('listo', totalFrames, `MP4 H.264 ${resTag}`);
        return {
          blob,
          filename: `${safeName}_${fileSuffix}.mp4`,
          formatLabel: `MP4 H.264 ${resTag}`,
        };
      }
    } catch (err) {
      if (signal.aborted) throw err;
      console.warn('WebCodecs H.264 export fallback to MediaRecorder:', err);
    }
  }

  // Strategy 2: MediaRecorder fallback (captures real-time canvas + WebAudio)
  const mimeCandidates = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  const chosenMime =
    mimeCandidates.find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) ||
    '';
  const ext = chosenMime.includes('mp4') ? 'mp4' : 'webm';
  const label = ext === 'mp4' ? `MP4 ${resTag}` : `WebM ${resTag} (navegador sin H.264)`;

  const recCanvas = document.createElement('canvas');
  recCanvas.width = outW;
  recCanvas.height = outH;
  const rctx = recCanvas.getContext('2d', { alpha: false })!;
  const videoStream = recCanvas.captureStream(FPS);

  let audioCtx: AudioContext | null = null;
  let audioSrc: AudioBufferSourceNode | null = null;
  if (mixedAudio) {
    audioCtx = new AudioContext({ sampleRate: mixedAudio.sampleRate });
    const dest = audioCtx.createMediaStreamDestination();
    audioSrc = audioCtx.createBufferSource();
    audioSrc.buffer = mixedAudio;
    audioSrc.connect(dest);
    dest.stream.getAudioTracks().forEach((tr) => videoStream.addTrack(tr));
  }

  const chunks: Blob[] = [];
  const recorder = new MediaRecorder(videoStream, {
    ...(chosenMime ? { mimeType: chosenMime } : {}),
    videoBitsPerSecond: 6_000_000,
  });
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  const done = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: chosenMime || 'video/webm' }));
    recorder.onerror = () => reject(new Error('No se pudo grabar el video.'));
  });

  recorder.start(250);
  if (audioSrc && audioCtx) {
    if (audioCtx.state === 'suspended') await audioCtx.resume();
    audioSrc.start();
  }

  const wallStart = performance.now();
  while (true) {
    if (signal.aborted) {
      recorder.stop();
      audioSrc?.stop();
      await audioCtx?.close();
      throw new Error('Exportación cancelada por el usuario.');
    }
    const elapsed = (performance.now() - wallStart) / 1000;
    const clamped = Math.min(engine.total, elapsed);
    engine.renderFrame(rctx, clamped);
    update('renderizando', Math.min(totalFrames, Math.floor(clamped * FPS)), label);
    if (elapsed >= engine.total) break;
    await new Promise((r) => requestAnimationFrame(r));
  }

  recorder.stop();
  audioSrc?.stop();
  await audioCtx?.close();
  const blob = await done;
  update('listo', totalFrames, label);
  return {
    blob,
    filename: `${safeName}_${fileSuffix}.${ext}`,
    formatLabel: label,
  };
}

export function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
