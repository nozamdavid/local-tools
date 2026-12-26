import { expect, it } from 'vitest';
import { readJxlSize } from './jxlHeader';

/** Packs [value, bits] fields least significant bit first, as the codestream does. */
function codestream(...fields: [number, number][]): number[] {
  const bits = fields.flatMap(([value, count]) => Array.from({ length: count }, (_, i) => Math.floor(value / 2 ** i) % 2));
  const bytes = [0xff, 0x0a];
  for (let i = 0; i < bits.length; i += 8) bytes.push(bits.slice(i, i + 8).reduce((sum, bit, index) => sum + bit * 2 ** index, 0));
  return bytes;
}

it('reads small, ratio and explicit sizes', () => {
  expect(readJxlSize(new Uint8Array(codestream([1, 1], [3, 5], [1, 3])))).toEqual({ width: 32, height: 32 });
  expect(readJxlSize(new Uint8Array(codestream([0, 1], [1, 2], [1079, 13], [5, 3])))).toEqual({ width: 1920, height: 1080 });
  expect(readJxlSize(new Uint8Array(codestream([0, 1], [3, 2], [99_999, 30], [0, 3], [2, 2], [199_999, 18])))).toEqual({
    width: 200_000,
    height: 100_000,
  });
});

it('finds the codestream inside a container', () => {
  const box = (type: string, body: number[]) => [0, 0, 0, body.length + 8, ...[...type].map((char) => char.charCodeAt(0)), ...body];
  const image = codestream([1, 1], [0, 5], [7, 3]);
  expect(readJxlSize(new Uint8Array([...box('JXL ', [13, 10, 0x87, 10]), ...box('jxlc', image)]))).toEqual({ width: 16, height: 8 });
  expect(readJxlSize(new Uint8Array([...box('JXL ', [13, 10, 0x87, 10]), ...box('jxlp', [0, 0, 0, 0, ...image])]))).toEqual({
    width: 16,
    height: 8,
  });
});

it('returns null for truncated or foreign data', () => {
  expect(readJxlSize(new Uint8Array([0xff, 0x0a]))).toBeNull();
  expect(readJxlSize(new Uint8Array(32))).toBeNull();
});
