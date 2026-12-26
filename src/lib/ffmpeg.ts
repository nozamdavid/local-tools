import { FFmpeg } from '@ffmpeg/ffmpeg';
import { translate } from './i18n';
import { withMediaJobLock } from './mediaQueue';

export const FFMPEG_CORE_VERSION = '0.12.10';
const FFMPEG_CORE_BASE = `https://cdn.jsdelivr.net/npm/@ffmpeg/core@${FFMPEG_CORE_VERSION}/dist/esm`;
const coreURL = `${FFMPEG_CORE_BASE}/ffmpeg-core.js`;
const wasmURL = `${FFMPEG_CORE_BASE}/ffmpeg-core.wasm`;

export function mimeFromName(name: string): string {
  const dot = name.lastIndexOf('.');
  const ext = dot >= 0 ? name.slice(dot + 1).toLowerCase() : name.toLowerCase();
  switch (ext) {
    case 'mp4':
      return 'video/mp4';
    case 'webm':
      return 'video/webm';
    case 'mov':
      return 'video/quicktime';
    case 'mkv':
      return 'video/x-matroska';
    case 'avi':
      return 'video/x-msvideo';
    case 'gif':
      return 'image/gif';
    case 'mp3':
      return 'audio/mpeg';
    case 'aac':
      return 'audio/aac';
    case 'm4a':
      return 'audio/mp4';
    case 'wav':
      return 'audio/wav';
    case 'ogg':
      return 'audio/ogg';
    case 'png':
      return 'image/png';
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'srt':
      return 'text/plain';
    case 'vtt':
      return 'text/vtt';
    case 'txt':
      return 'text/plain';
    default:
      return 'application/octet-stream';
  }
}

const DOWNLOAD_STALL_MS = 30_000;

/** Downloads an engine file. A transfer that stops making progress fails instead of holding the media queue. */
async function downloadEngineFile(url: string, type: string): Promise<string> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expectProgress = () => {
    clearTimeout(timer);
    timer = setTimeout(() => controller.abort(), DOWNLOAD_STALL_MS);
  };
  try {
    expectProgress();
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
    const chunks: BlobPart[] = [];
    const reader = response.body.getReader();
    for (;;) {
      expectProgress();
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
    }
    return URL.createObjectURL(new Blob(chunks, { type }));
  } catch (cause) {
    throw new Error(translate('The media engine could not be downloaded. Check your connection and try again.'), { cause });
  } finally {
    clearTimeout(timer);
  }
}

/** Stops waiting when the signal aborts. The shared work itself continues for the next caller. */
function waitUnlessAborted<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  return new Promise<T>((resolve, reject) => {
    const abort = () => reject(signal.reason);
    signal.addEventListener('abort', abort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
  });
}

let ffmpegInstance: FFmpeg | null = null;
let loadPromise: Promise<FFmpeg> | null = null;

// The bundled WASM Opus encoder can trap on stereo audio.
export const WEBM_AUDIO_ENCODER = 'libvorbis';

function resetWorker(ffmpeg: FFmpeg) {
  if (ffmpegInstance !== ffmpeg) return;
  ffmpegInstance = null;
  loadPromise = null;
  ffmpeg.terminate();
}

export async function getFFmpeg(): Promise<FFmpeg> {
  if (ffmpegInstance && ffmpegInstance.loaded) {
    return ffmpegInstance;
  }
  if (!loadPromise) {
    loadPromise = (async () => {
      const ffmpeg = new FFmpeg();
      const [core, wasm] = await Promise.allSettled([
        downloadEngineFile(coreURL, 'text/javascript'),
        downloadEngineFile(wasmURL, 'application/wasm'),
      ]);
      try {
        if (core.status === 'rejected') throw core.reason;
        if (wasm.status === 'rejected') throw wasm.reason;
        await ffmpeg.load({ coreURL: core.value, wasmURL: wasm.value });
        ffmpegInstance = ffmpeg;
        return ffmpeg;
      } catch (error) {
        ffmpeg.terminate();
        loadPromise = null;
        throw error;
      } finally {
        if (core.status === 'fulfilled') URL.revokeObjectURL(core.value);
        if (wasm.status === 'fulfilled') URL.revokeObjectURL(wasm.value);
      }
    })();
  }
  return loadPromise;
}

export interface RunFFmpegInput {
  name: string;
  data: File | Blob | Uint8Array;
}

export interface RunFFmpegOptions {
  inputs: RunFFmpegInput[];
  args: string[];
  output: string;
  onProgress?: (ratio: number) => void;
  onLog?: (line: string) => void;
  signal?: AbortSignal;
}

export function runFFmpeg(opts: RunFFmpegOptions): Promise<Blob> {
  return withMediaJobLock(() => runFFmpegWithinMediaJob(opts), opts.signal);
}

/** Use only inside a `withMediaJobLock` callback, such as an adapter fallback. */
export async function runFFmpegWithinMediaJob(opts: RunFFmpegOptions): Promise<Blob> {
  opts.signal?.throwIfAborted();
  const ffmpeg = await waitUnlessAborted(getFFmpeg(), opts.signal);
  const logLines: string[] = [];
  // Aborting a worker message alone does not stop the synchronous WASM job.
  // Only the operation holding the media lock may terminate this instance.
  const abort = () => resetWorker(ffmpeg);
  opts.signal?.addEventListener('abort', abort, { once: true });

  const handleLog = ({ message }: { message: string }) => {
    logLines.push(message);
    if (logLines.length > 50) {
      logLines.shift();
    }
    opts.onLog?.(message);
  };

  const handleProgress = ({ progress }: { progress: number }) => {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
    opts.onProgress?.(clamped);
  };

  ffmpeg.on('log', handleLog);
  ffmpeg.on('progress', handleProgress);

  const filesToCleanup = new Set<string>();

  try {
    if (opts.signal?.aborted) {
      abort();
      opts.signal.throwIfAborted();
    }
    for (const input of opts.inputs) {
      let buffer: Uint8Array;
      if (input.data instanceof Uint8Array) {
        // FFmpeg transfers this buffer to its worker. Keep the caller's input reusable.
        buffer = input.data.slice();
      } else {
        const ab = await input.data.arrayBuffer();
        buffer = new Uint8Array(ab);
      }
      opts.signal?.throwIfAborted();
      filesToCleanup.add(input.name);
      await ffmpeg.writeFile(input.name, buffer);
    }

    filesToCleanup.add(opts.output);

    const exitCode = await ffmpeg.exec(opts.args).catch((error: unknown) => {
      // A rejected exec can leave the WASM core unusable. A normal nonzero exit resets it.
      resetWorker(ffmpeg);
      throw error;
    });

    if (exitCode !== 0) {
      const recentLogs = logLines.slice(-20).join('\n');
      throw new Error(`FFmpeg exited with code ${exitCode}${recentLogs ? `:\n${recentLogs}` : ''}`);
    }

    const outData = await ffmpeg.readFile(opts.output);
    opts.signal?.throwIfAborted();
    opts.onProgress?.(1);

    const mime = mimeFromName(opts.output);
    if (typeof outData === 'string') {
      return new Blob([outData], { type: mime });
    }
    const raw = outData as Uint8Array;
    const buffer = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
    return new Blob([buffer as ArrayBuffer], { type: mime });
  } catch (error) {
    opts.signal?.throwIfAborted();
    throw error;
  } finally {
    opts.signal?.removeEventListener('abort', abort);
    for (const file of filesToCleanup) {
      if (!ffmpeg.loaded) break;
      try {
        await ffmpeg.deleteFile(file);
      } catch {
        // Ignore deletion error
      }
    }
    ffmpeg.off('log', handleLog);
    ffmpeg.off('progress', handleProgress);
  }
}
