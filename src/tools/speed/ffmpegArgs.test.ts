import { describe, expect, it } from 'vitest';
import { buildSpeedArgs } from './ffmpegArgs';

const option = (args: string[], name: string) => args[args.indexOf(name) + 1];

describe('buildSpeedArgs', () => {
  it.each([0.25, 1.5, 2, 4])('keeps every source frame at %sx', (speed) => {
    const args = buildSpeedArgs('input.mp4', 'output.mp4', speed, true);
    expect(option(args, '-fps_mode')).toBe('passthrough');
    expect(option(args, '-enc_time_base')).toBe('1:90000');
    expect(option(args, '-vf')).toMatch(new RegExp(`^settb=1/90000,setpts=PTS/${speed},`));
    expect(args).not.toContain('-r');
    expect(args.at(-1)).toBe('output.mp4');
  });

  it('chains tempo stages within the range atempo accepts', () => {
    expect(option(buildSpeedArgs('a.mp4', 'b.mp4', 3, true), '-af')).toBe('atempo=2,atempo=1.5');
    expect(option(buildSpeedArgs('a.mp4', 'b.mp4', 0.25, true), '-af')).toBe('atempo=0.5,atempo=0.5');
  });

  it('drops the audio track when it is not kept', () => {
    const args = buildSpeedArgs('a.mp4', 'b.mp4', 2, false);
    expect(args).toContain('-an');
    expect(args).not.toContain('-af');
  });
});
