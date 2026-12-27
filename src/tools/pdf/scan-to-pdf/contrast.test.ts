import { describe, expect, it } from 'vitest';
import { contrastRange } from './contrast';

/** A 100×100 page made of [grey level, share of pixels] parts. */
function page(...parts: [number, number][]): Uint8ClampedArray {
  return Uint8ClampedArray.from(parts.flatMap(([level, share]) => Array<number>(Math.round(share * 10_000)).fill(level)));
}

const stretched = (gray: Uint8ClampedArray, level: number) => {
  const { low, high } = contrastRange(gray);
  return Math.max(0, Math.min(255, ((level - low) * 255) / (high - low)));
};

describe('contrastRange', () => {
  it('keeps a blank page white', () => {
    expect(stretched(page([255, 1]), 255)).toBe(255);
    expect(stretched(page([228, 1]), 228)).toBe(255);
  });

  it('keeps sparse ink dark on white paper', () => {
    const white = page([0, 0.005], [255, 0.995]);
    expect(stretched(white, 255)).toBe(255);
    expect(stretched(white, 0)).toBe(0);

    const faint = page([120, 0.003], [230, 0.997]);
    expect(stretched(faint, 230)).toBe(255);
    expect(stretched(faint, 120)).toBe(0);
  });

  it('does not amplify the noise of nearly blank paper', () => {
    expect(stretched(page([226, 0.3], [228, 0.4], [230, 0.3]), 226)).toBeGreaterThan(230);
  });

  it('keeps a black page black', () => {
    expect(stretched(page([0, 1]), 0)).toBe(0);
    expect(stretched(page([0, 0.995], [255, 0.005]), 0)).toBe(0);
  });

  it('stretches a normal page between its 1st and 99th percentile', () => {
    expect(contrastRange(page([10, 0.005], [40, 0.2], [200, 0.79], [250, 0.005]))).toEqual({ low: 40, high: 200 });
  });
});
