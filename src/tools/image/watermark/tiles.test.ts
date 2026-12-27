import { describe, expect, it } from 'vitest';
import { MAX_TILES, tilePositions } from './tiles';

const image = { width: 4000, height: 3000 };

describe('tilePositions', () => {
  it('needs few tiles for a 12-megapixel photo with the default settings', () => {
    const tiles = tilePositions(image, { width: 1200, height: 360 }, -30, 400);
    expect(tiles).toHaveLength(9);
    expect(tiles[4]).toEqual({ x: 1400, y: 1320 });
  });

  it.each([
    [image, { width: 200, height: 60 }],
    [
      { width: 1000, height: 20_000 },
      { width: 50, height: 20 },
    ],
    [
      { width: 12_000, height: 9000 },
      { width: 40, height: 20 },
    ],
  ])('never exceeds the limit (%o, tile %o)', (size, tile) => {
    const tiles = tilePositions(size, tile, -30, 0);
    expect(tiles.length).toBeLessThanOrEqual(MAX_TILES);
    expect(tiles.length).toBeGreaterThan(MAX_TILES / 2);
  });

  it('returns only tiles that touch the image, and fills it to the edges', () => {
    const tile = { width: 300, height: 100 };
    const tiles = tilePositions(image, tile, 0, 100);
    for (const { x, y } of tiles) {
      expect(x + tile.width > 0 && x < image.width && y + tile.height > 0 && y < image.height).toBe(true);
    }
    const columns = tiles.map(({ x }) => x);
    const rows = tiles.map(({ y }) => y);
    expect(Math.min(...columns)).toBeLessThanOrEqual(100);
    expect(Math.max(...columns) + tile.width).toBeGreaterThanOrEqual(image.width - 100);
    expect(Math.min(...rows)).toBeLessThanOrEqual(100);
    expect(Math.max(...rows) + tile.height).toBeGreaterThanOrEqual(image.height - 100);
  });

  it('scales with the image, so a batch looks the same at every size', () => {
    const small = tilePositions({ width: 400, height: 300 }, { width: 120, height: 36 }, -30, 40);
    expect(small).toHaveLength(tilePositions(image, { width: 1200, height: 360 }, -30, 400).length);
  });

  it('does not overlap rotated tiles', () => {
    const tiles = tilePositions(image, { width: 600, height: 100 }, 90, 0);
    const columns = [...new Set(tiles.map(({ x }) => x))];
    expect(columns[1] - columns[0]).toBe(100);
  });
});
