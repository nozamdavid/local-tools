const RATIOS = [
  [1, 1],
  [12, 10],
  [4, 3],
  [3, 2],
  [16, 9],
  [5, 4],
  [2, 1],
];
const DIMENSION_BITS = [9, 13, 18, 30];

/** The start of the codestream, which a container keeps in its first jxlc or jxlp box. */
function codestreamStart(bytes: Uint8Array): number {
  if (bytes[0] === 0xff && bytes[1] === 0x0a) return 0;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 0;
  while (offset + 8 <= bytes.length) {
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    const size = view.getUint32(offset);
    const header = size === 1 ? 16 : 8;
    if (type === 'jxlc') return offset + header;
    if (type === 'jxlp') return offset + header + 4;
    // Zero means "to the end of the file", and a larger 64-bit size cannot fit in memory.
    if (size < 8) return -1;
    offset += size;
  }
  return -1;
}

/** Reads the coded size from a JPEG XL header without decoding any pixels. Returns null when there is no readable one. */
export function readJxlSize(bytes: Uint8Array): { width: number; height: number } | null {
  const start = codestreamStart(bytes);
  if (start < 0 || bytes[start] !== 0xff || bytes[start + 1] !== 0x0a) return null;
  let position = (start + 2) * 8;
  const read = (count: number) => {
    let value = 0;
    for (let i = 0; i < count; i++, position++) value += ((bytes[position >> 3] >> (position & 7)) & 1) * 2 ** i;
    return value;
  };
  const small = read(1) === 1;
  const dimension = () => (small ? (read(5) + 1) * 8 : read(DIMENSION_BITS[read(2)]) + 1);
  const height = dimension();
  const ratio = read(3);
  const width = ratio ? Math.floor((height * RATIOS[ratio - 1][0]) / RATIOS[ratio - 1][1]) : dimension();
  return position <= bytes.length * 8 ? { width, height } : null;
}
