/** Share of the darkest and lightest pixels that the stretch ignores, so specks do not set the range. */
const CLIPPED_SHARE = 0.01;
/** A narrower range means the page is blank or nearly so. Stretching it further would only amplify noise. */
const MIN_RANGE = 64;

/** Finds the grey levels that become black and white. Paper is the light end, so a narrow range grows towards black. */
export function contrastRange(gray: Uint8ClampedArray): { low: number; high: number } {
  const histogram = new Uint32Array(256);
  for (const value of gray) histogram[value]++;
  const clipped = gray.length * CLIPPED_SHARE;

  let low = 0;
  let high = 255;
  for (let count = histogram[0]; low < 255 && count < clipped; count += histogram[low]) low++;
  for (let count = histogram[255]; high > 0 && count < clipped; count += histogram[high]) high--;

  if (high - low < MIN_RANGE) {
    low = Math.max(0, high - MIN_RANGE);
    high = low + MIN_RANGE;
  }
  return { low, high };
}
