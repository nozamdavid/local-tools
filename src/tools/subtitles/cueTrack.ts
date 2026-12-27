import type { SubtitleCue } from '../_whisper';

export interface CueSegment {
  /** Cues on screen for the whole segment, in drawing order. Empty between cues. */
  cues: SubtitleCue[];
  durationMs: number;
}

const toMs = (seconds: number) => Math.max(0, Math.round(seconds * 1000));

/** Splits the timeline from zero to the last cue at every point where the visible cues change. */
export function buildCueSegments(cues: SubtitleCue[]): CueSegment[] {
  const timed = cues.map((cue) => ({ cue, start: toMs(cue.start), end: toMs(cue.end) })).filter(({ start, end }) => end > start);
  const byStart = timed.map((_, index) => index).sort((a, b) => timed[a].start - timed[b].start);
  const times = [...new Set([0, ...timed.flatMap(({ start, end }) => [start, end])])].sort((a, b) => a - b);

  const segments: CueSegment[] = [];
  let active: number[] = [];
  let next = 0;
  for (let i = 0; i + 1 < times.length; i++) {
    active = active.filter((index) => timed[index].end > times[i]);
    while (next < byStart.length && timed[byStart[next]].start <= times[i]) active.push(byStart[next++]);
    segments.push({
      cues: [...active].sort((a, b) => a - b).map((index) => timed[index].cue),
      durationMs: times[i + 1] - times[i],
    });
  }
  return segments;
}

/** Lists still images for FFmpeg's concat demuxer. The default image rate would round every time to 40 ms. */
export function buildConcatList(images: { name: string; durationMs: number }[], lastImage: string): string {
  const entry = (name: string) => `file ${name}\noption framerate 1000\n`;
  const timed = images.map(({ name, durationMs }) => `${entry(name)}duration ${(durationMs / 1000).toFixed(3)}\n`);
  return `ffconcat version 1.0\n${timed.join('')}${entry(lastImage)}`;
}
