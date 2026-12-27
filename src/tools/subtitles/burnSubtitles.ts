import { runFFmpeg, type RunFFmpegInput } from '../../lib/ffmpeg';
import { withSuffix } from '../../lib/format';
import { translate } from '../../lib/i18n';
import type { SubtitleCue } from '../_whisper';
import { buildConcatList, buildCueSegments } from './cueTrack';

export interface SubtitleStyleOptions {
  fontSize: number; // base size (e.g. 28)
  color: string; // e.g. '#ffffff'
  backgroundBox: boolean;
  position: 'bottom' | 'top';
}

function wrapText(ctx: Context2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const lines: string[] = [];
  let currentLine = words[0];

  for (let i = 1; i < words.length; i++) {
    const word = words[i];
    const testLine = `${currentLine} ${word}`;
    const metrics = ctx.measureText(testLine);
    if (metrics.width > maxWidth) {
      lines.push(currentLine);
      currentLine = word;
    } else {
      currentLine = testLine;
    }
  }
  lines.push(currentLine);
  return lines;
}

type Context2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

function createCanvas(width: number, height: number): { canvas: HTMLCanvasElement | OffscreenCanvas; ctx: Context2D } {
  const canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(width, height) : document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d') as Context2D | null;
  if (!ctx) throw new Error(translate('Canvas 2D context not available'));
  return { canvas, ctx };
}

/** Lays out and draws cues in frame coordinates. */
function createCuePainter(width: number, height: number, style: SubtitleStyleOptions) {
  // Scale font size proportionally to video height (normalized to 720p)
  const scale = Math.max(0.4, Math.min(3.0, height / 720));
  const fontSizePx = Math.round(style.fontSize * scale);
  const lineHeight = Math.round(fontSizePx * 1.35);
  const centerX = Math.round(width / 2);
  const padX = Math.round(fontSizePx * 0.45);
  const padY = Math.round(fontSizePx * 0.2);
  const radius = Math.round(fontSizePx * 0.25);
  const outline = Math.max(2, Math.round(fontSizePx * 0.12));

  const setFont = (ctx: Context2D) => {
    ctx.font = `600 ${fontSizePx}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
  };

  const layout = (ctx: Context2D, cue: SubtitleCue) => {
    const lines = wrapText(ctx, cue.text.trim(), Math.round(width * 0.85));
    const startY = Math.round(
      style.position === 'top' ? height * 0.08 + lineHeight / 2 : height * 0.88 - lines.length * lineHeight + lineHeight / 2,
    );
    return lines.map((line, index) => ({ line, width: ctx.measureText(line).width, y: startY + index * lineHeight }));
  };

  return {
    /** The part of the frame that the cue covers, including its background and outline. */
    measure(ctx: Context2D, cue: SubtitleCue): Box {
      setFont(ctx);
      const lines = layout(ctx, cue);
      const halfWidth = Math.max(...lines.map((line) => line.width)) / 2 + padX + outline;
      return {
        left: Math.max(0, Math.floor(centerX - halfWidth)),
        top: Math.max(0, lines[0].y - lineHeight),
        right: Math.min(width, Math.ceil(centerX + halfWidth)),
        bottom: Math.min(height, lines[lines.length - 1].y + lineHeight),
      };
    },
    draw(ctx: Context2D, cue: SubtitleCue): void {
      setFont(ctx);
      for (const { line, width: lineWidth, y } of layout(ctx, cue)) {
        if (style.backgroundBox) {
          const boxX = centerX - lineWidth / 2 - padX;
          const boxY = y - lineHeight / 2 + padY / 2;
          const boxW = lineWidth + padX * 2;
          const boxH = lineHeight - padY;

          ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
          if (typeof ctx.roundRect === 'function') {
            ctx.beginPath();
            ctx.roundRect(boxX, boxY, boxW, boxH, radius);
            ctx.fill();
          } else {
            ctx.fillRect(boxX, boxY, boxW, boxH);
          }
        }

        // Text outline for contrast
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = outline;
        ctx.lineJoin = 'round';
        ctx.strokeText(line, centerX, y);

        // Text fill
        ctx.fillStyle = style.color;
        ctx.fillText(line, centerX, y);
      }
    },
  };
}

async function canvasToUint8Array(canvas: HTMLCanvasElement | OffscreenCanvas): Promise<Uint8Array> {
  let blob: Blob | null;
  if (typeof OffscreenCanvas !== 'undefined' && canvas instanceof OffscreenCanvas) {
    blob = await canvas.convertToBlob({ type: 'image/png' });
  } else {
    blob = await new Promise<Blob | null>((resolve) => (canvas as HTMLCanvasElement).toBlob(resolve, 'image/png'));
  }

  if (!blob) {
    throw new Error(translate('Failed to convert canvas to PNG blob'));
  }

  const ab = await blob.arrayBuffer();
  return new Uint8Array(ab);
}

export async function burnSubtitlesIntoVideo(
  videoFile: File,
  cues: SubtitleCue[],
  style: SubtitleStyleOptions,
  videoWidth: number = 1280,
  videoHeight: number = 720,
  onProgress?: (ratio: number) => void,
  signal?: AbortSignal,
): Promise<Blob> {
  const safeWidth = videoWidth > 0 ? videoWidth : 1280;
  const safeHeight = videoHeight > 0 ? videoHeight : 720;

  // Filter valid cues that have text and valid timing
  const validCues = cues.filter((c) => c.text.trim().length > 0 && Number.isFinite(c.start) && Number.isFinite(c.end) && c.end > c.start);

  const inputVideoExt = videoFile.name.includes('.') ? videoFile.name.slice(videoFile.name.lastIndexOf('.')) : '.mp4';
  const inputVideoName = `input${inputVideoExt}`;
  const outputName = withSuffix(videoFile.name, '-subtitled-burned', 'mp4');

  if (validCues.length === 0) {
    // No cues to burn, just transcode / copy input
    return runFFmpeg({
      inputs: [{ name: inputVideoName, data: videoFile }],
      args: ['-i', inputVideoName, '-c', 'copy', outputName],
      output: outputName,
      onProgress,
      signal,
    });
  }

  // Phase 1: Draw each change of the visible cues on an image that covers only the subtitle area.
  // FFmpeg reads the images as one timed track, so it holds a single image in memory at a time.
  onProgress?.(0.05);
  const painter = createCuePainter(safeWidth, safeHeight, style);
  const { ctx: measuring } = createCanvas(1, 1);
  const area: Box = { left: safeWidth, top: safeHeight, right: 0, bottom: 0 };
  for (const cue of validCues) {
    const box = painter.measure(measuring, cue);
    area.left = Math.min(area.left, box.left);
    area.top = Math.min(area.top, box.top);
    area.right = Math.max(area.right, box.right);
    area.bottom = Math.max(area.bottom, box.bottom);
  }
  // Overlay positions on subsampled video are even.
  area.left -= area.left % 2;
  area.top -= area.top % 2;

  const { canvas, ctx } = createCanvas(Math.max(2, area.right - area.left), Math.max(2, area.bottom - area.top));
  const blankName = 'cue_blank.png';
  const inputs: RunFFmpegInput[] = [
    { name: inputVideoName, data: videoFile },
    { name: blankName, data: await canvasToUint8Array(canvas) },
  ];
  const track: { name: string; durationMs: number }[] = [];

  for (const { cues: visible, durationMs } of buildCueSegments(validCues)) {
    signal?.throwIfAborted();
    if (visible.length === 0) {
      track.push({ name: blankName, durationMs });
      continue;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.translate(-area.left, -area.top);
    for (const cue of visible) painter.draw(ctx, cue);
    const name = `cue_${track.length}.png`;
    inputs.push({ name, data: await canvasToUint8Array(canvas) });
    track.push({ name, durationMs });
  }
  const trackName = 'cues.ffconcat';
  inputs.push({ name: trackName, data: new TextEncoder().encode(buildConcatList(track, blankName)) });

  onProgress?.(0.15);

  // Phase 2: Place the subtitle track over the video
  const args = [
    '-i',
    inputVideoName,
    '-f',
    'concat',
    '-safe',
    '0',
    '-i',
    trackName,
    '-filter_complex',
    `[0:v][1:v]overlay=${area.left}:${area.top}:eof_action=pass[out_v]`,
    '-map',
    '[out_v]',
    '-map',
    '0:a?',
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '23',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'copy',
    '-movflags',
    '+faststart',
    outputName,
  ];

  return runFFmpeg({
    inputs,
    args,
    output: outputName,
    onProgress: (ffmpegRatio) => {
      // Map ffmpeg progress from 0.15 to 1.0
      onProgress?.(0.15 + ffmpegRatio * 0.85);
    },
    signal,
  });
}
