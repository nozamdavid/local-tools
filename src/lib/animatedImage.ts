const text = (bytes: Uint8Array, offset: number, length: number) => String.fromCharCode(...bytes.subarray(offset, offset + length));

function gifHasSecondFrame(bytes: Uint8Array): boolean {
  const skipBlocks = (offset: number) => {
    while (offset < bytes.length && bytes[offset] !== 0) offset += bytes[offset] + 1;
    return offset + 1;
  };
  const colorTable = (flags: number) => (flags & 0x80 ? 3 * 2 ** ((flags & 7) + 1) : 0);
  let offset = 13 + colorTable(bytes[10]);
  let frames = 0;
  while (offset < bytes.length) {
    if (bytes[offset] === 0x21) offset = skipBlocks(offset + 2);
    else if (bytes[offset] === 0x2c) {
      if (++frames > 1) return true;
      offset = skipBlocks(offset + 11 + colorTable(bytes[offset + 9]));
    } else return false;
  }
  return false;
}

function pngIsAnimated(bytes: Uint8Array): boolean {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let offset = 8; offset + 8 <= bytes.length; offset += view.getUint32(offset) + 12) {
    const type = text(bytes, offset + 4, 4);
    if (type === 'acTL') return true;
    if (type === 'IDAT') return false;
  }
  return false;
}

/** Whether a GIF, WebP, AVIF or PNG holds more than one frame. Canvas tools only draw the first one. */
export async function isAnimatedImage(file: Blob): Promise<boolean> {
  const head = new Uint8Array(await file.slice(0, 64).arrayBuffer());
  if (text(head, 0, 4) === 'GIF8') return gifHasSecondFrame(new Uint8Array(await file.arrayBuffer()));
  if (text(head, 0, 4) === 'RIFF' && text(head, 8, 8) === 'WEBPVP8X') return (head[20] & 0x02) !== 0;
  if (text(head, 4, 4) === 'ftyp') return text(head, 8, 4) === 'avis';
  if (text(head, 1, 3) === 'PNG') return pngIsAnimated(new Uint8Array(await file.arrayBuffer()));
  return false;
}
