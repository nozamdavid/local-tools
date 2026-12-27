export const MAX_TILES = 400;

interface Size {
  width: number;
  height: number;
}

/**
 * Places tiles in a grid centred on the image and returns their top-left corners before rotation.
 * The gap separates the rotated tiles. It grows when the image would need more than MAX_TILES.
 */
export function tilePositions(image: Size, tile: Size, rotation: number, gap: number): { x: number; y: number }[] {
  const angle = (rotation * Math.PI) / 180;
  const cos = Math.abs(Math.cos(angle));
  const sin = Math.abs(Math.sin(angle));
  const rotated = { width: tile.width * cos + tile.height * sin, height: tile.width * sin + tile.height * cos };

  let stepX = Math.max(1, rotated.width + gap);
  let stepY = Math.max(1, rotated.height + gap);
  // Steps on each side of the centre whose tile still reaches into the image.
  const reach = (size: number, tileSize: number, step: number) => Math.max(0, Math.ceil((size + tileSize) / 2 / step) - 1);
  let columns = reach(image.width, rotated.width, stepX);
  let rows = reach(image.height, rotated.height, stepY);
  while ((2 * columns + 1) * (2 * rows + 1) > MAX_TILES) {
    stepX *= 1.1;
    stepY *= 1.1;
    columns = reach(image.width, rotated.width, stepX);
    rows = reach(image.height, rotated.height, stepY);
  }

  const positions: { x: number; y: number }[] = [];
  for (let row = -rows; row <= rows; row++) {
    for (let column = -columns; column <= columns; column++) {
      positions.push({
        x: Math.round((image.width - tile.width) / 2 + column * stepX),
        y: Math.round((image.height - tile.height) / 2 + row * stepY),
      });
    }
  }
  return positions;
}
