import { expect, it } from 'vitest';
import { isAnimatedImage } from './animatedImage';

const ascii = (value: string) => [...value].map((char) => char.charCodeAt(0));
const blob = (...parts: number[][]) => new Blob([new Uint8Array(parts.flat())]);
const gifHeader = [...ascii('GIF89a'), 1, 0, 1, 0, 0x80, 0, 0, 0, 0, 0, 255, 255, 255];
const gifControl = [0x21, 0xf9, 4, 0, 0, 0, 0, 0];
const gifFrame = [0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, 0x44, 1, 0];
const pngChunk = (type: string, size: number) => [0, 0, 0, size, ...ascii(type), ...new Array<number>(size + 4).fill(0)];
const png = [0x89, ...ascii('PNG'), 13, 10, 26, 10, ...pngChunk('IHDR', 13)];
const webp = (flags: number) => [...ascii('RIFF'), 0, 0, 0, 0, ...ascii('WEBPVP8X'), 10, 0, 0, 0, flags, 0, 0, 0];

it('detects more than one frame', async () => {
  expect(await isAnimatedImage(blob(gifHeader, gifControl, gifFrame, gifControl, gifFrame, [0x3b]))).toBe(true);
  expect(await isAnimatedImage(blob(png, pngChunk('acTL', 8), pngChunk('IDAT', 1)))).toBe(true);
  expect(await isAnimatedImage(blob(webp(0x02)))).toBe(true);
  expect(await isAnimatedImage(blob([0, 0, 0, 24], ascii('ftypavis')))).toBe(true);
});

it('ignores still and unknown files', async () => {
  expect(await isAnimatedImage(blob(gifHeader, gifControl, gifFrame, [0x3b]))).toBe(false);
  expect(await isAnimatedImage(blob(png, pngChunk('IDAT', 1), pngChunk('acTL', 8)))).toBe(false);
  expect(await isAnimatedImage(blob(webp(0x10)))).toBe(false);
  expect(await isAnimatedImage(blob([0, 0, 0, 24], ascii('ftypavif')))).toBe(false);
  expect(await isAnimatedImage(new Blob([]))).toBe(false);
});
