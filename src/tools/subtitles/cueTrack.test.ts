import { describe, expect, it } from 'vitest';
import { buildConcatList, buildCueSegments } from './cueTrack';

const cue = (id: number, start: number, end: number) => ({ id: String(id), start, end, text: `Cue ${id}` });
const summary = (cues: ReturnType<typeof cue>[]) =>
  buildCueSegments(cues).map(({ cues: visible, durationMs }) => [visible.map(({ id }) => Number(id)), durationMs]);

describe('buildCueSegments', () => {
  it('fills the gaps between cues with empty segments', () => {
    expect(summary([cue(1, 0.517, 1.217), cue(2, 1.5, 1.9)])).toEqual([
      [[], 517],
      [[1], 700],
      [[], 283],
      [[2], 400],
    ]);
  });

  it('shows overlapping cues together, whatever their order', () => {
    expect(summary([cue(1, 1, 3), cue(2, 0, 2)])).toEqual([
      [[2], 1000],
      [[1, 2], 1000],
      [[1], 1000],
    ]);
  });

  it('keeps one image per cue for the maximum cue count', () => {
    const cues = Array.from({ length: 10_000 }, (_, index) => cue(index, index, index + 0.5));
    const visible = buildCueSegments(cues).filter((segment) => segment.cues.length > 0);
    expect(visible).toHaveLength(10_000);
    expect(visible.every((segment) => segment.cues.length === 1)).toBe(true);
  });
});

it('writes a concat list with millisecond times and a closing image', () => {
  expect(buildConcatList([{ name: 'cue_0.png', durationMs: 33 }], 'cue_blank.png')).toBe(
    'ffconcat version 1.0\nfile cue_0.png\noption framerate 1000\nduration 0.033\nfile cue_blank.png\noption framerate 1000\n',
  );
});
