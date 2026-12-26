import type JSZip from 'jszip';

const MAX_ZIP_BYTES = 1024 * 1024 * 1024;
const COMPRESSED =
  /\.(?:jpe?g|png|webp|gif|avif|heic|jxl|mp[34]|m4[av]|mov|webm|mkv|ogg|opus|flac|aac|pdf|docx|xlsx|pptx|epub|zip|3mf|glb)$/i;

/** Keeps folders but drops absolute roots, parent steps and characters that Windows cannot extract. */
function safeEntryName(name: string): string {
  const parts = name
    .replace(/\\/g, '/')
    .split('/')
    // eslint-disable-next-line no-control-regex
    .map((part) => part.replace(/[\u0000-\u001f<>:"|?*]/g, '_').trim())
    .filter((part) => part && part !== '.' && part !== '..');
  return parts.join('/') || 'file';
}

/** Zips blobs in memory. Duplicate names get a " (2)", " (3)" suffix instead of overwriting each other. */
export async function zipFiles(files: { name: string; blob: Blob }[]): Promise<Blob> {
  if (files.reduce((total, { blob }) => total + blob.size, 0) > MAX_ZIP_BYTES) {
    throw new Error('These files are too large to combine into one ZIP. Download them separately.');
  }
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const used = new Set<string>();

  for (const { name: requested, blob } of files) {
    const name = safeEntryName(requested);
    const dot = name.lastIndexOf('.');
    const extensionStart = dot > name.lastIndexOf('/') + 1 ? dot : name.length;
    let finalName = name;
    for (let n = 2; used.has(finalName); n++) {
      finalName = `${name.slice(0, extensionStart)} (${n})${name.slice(extensionStart)}`;
    }
    used.add(finalName);
    // Deflating media again costs time and saves nothing.
    zip.file(finalName, blob, COMPRESSED.test(finalName) ? { compression: 'STORE' } : undefined);
  }

  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}

export interface ArchiveLimits {
  entries: number;
  entryBytes: number;
  totalBytes: number;
}

/** An archive that would expand past the limits a tab can safely hold. */
export class ArchiveLimitError extends Error {}

/** Totals from the central directory. Archives without a readable one return null and fail later in JSZip. */
function declaredArchiveSize(bytes: Uint8Array): { entries: number; largestEntry: number; totalBytes: number } | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  const earliestEnd = Math.max(0, end - 0xffff);
  while (end >= earliestEnd && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < earliestEnd) return null;

  let entries = 0;
  let largestEntry = 0;
  let totalBytes = 0;
  let offset = view.getUint32(end + 16, true);
  while (offset + 46 <= end && view.getUint32(offset, true) === 0x02014b50) {
    const size = view.getUint32(offset + 24, true);
    entries++;
    // ZIP64 keeps the real size elsewhere. The bounded read below still counts those bytes.
    if (size !== 0xffffffff) {
      largestEntry = Math.max(largestEntry, size);
      totalBytes += size;
    }
    offset += 46 + view.getUint16(offset + 28, true) + view.getUint16(offset + 30, true) + view.getUint16(offset + 32, true);
  }
  return { entries, largestEntry, totalBytes };
}

/**
 * Opens an archive whose expanded size is bounded. The directory rejects an honest oversized
 * archive before anything expands, and the counted reads catch one that lies about its sizes.
 */
export async function loadBoundedZip(buffer: ArrayBuffer, limits: ArchiveLimits, limitMessage: string): Promise<JSZip> {
  const declared = declaredArchiveSize(new Uint8Array(buffer));
  if (
    declared &&
    (declared.entries > limits.entries || declared.largestEntry > limits.entryBytes || declared.totalBytes > limits.totalBytes)
  ) {
    throw new ArchiveLimitError(limitMessage);
  }

  const { default: Zip } = await import('jszip');
  const zip = await Zip.loadAsync(buffer);
  const files = Object.values(zip.files).filter((file) => !file.dir);
  if (files.length > limits.entries) throw new ArchiveLimitError(limitMessage);
  let remaining = limits.totalBytes;
  for (const file of files) {
    const bytes = await readZipEntry(file, Math.min(limits.entryBytes, remaining), limitMessage);
    remaining -= bytes.byteLength;
    zip.file(file.name, bytes, { createFolders: false });
  }
  return zip;
}

interface ZipEntryStream {
  on(event: 'data', listener: (chunk: Uint8Array) => void): ZipEntryStream;
  on(event: 'error', listener: (error: Error) => void): ZipEntryStream;
  on(event: 'end', listener: () => void): ZipEntryStream;
  pause(): ZipEntryStream;
  resume(): ZipEntryStream;
}

export function readZipEntry(entry: unknown, maxBytes: number, limitMessage: string): Promise<Uint8Array> {
  // JSZip exposes this in the browser but omits it from its type definitions.
  const stream = (entry as { internalStream(type: 'uint8array'): ZipEntryStream }).internalStream('uint8array');
  return new Promise((resolve, reject) => {
    const chunks: Uint8Array[] = [];
    let byteLength = 0;
    stream
      .on('data', (chunk) => {
        byteLength += chunk.byteLength;
        if (byteLength > maxBytes) {
          stream.pause();
          chunks.length = 0;
          reject(new ArchiveLimitError(limitMessage));
          return;
        }
        chunks.push(chunk);
      })
      .on('error', reject)
      .on('end', () => {
        if (byteLength > maxBytes) return;
        try {
          const output = new Uint8Array(byteLength);
          let offset = 0;
          for (const chunk of chunks) {
            output.set(chunk, offset);
            offset += chunk.byteLength;
          }
          resolve(output);
        } catch (error) {
          reject(error);
        }
      })
      .resume();
  });
}
