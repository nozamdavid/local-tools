import type JSZip from 'jszip';
import { translate } from '../../lib/i18n';
import { neutralizeOfficeRels } from '../../lib/inertMarkup';
import { ArchiveLimitError, loadBoundedZip } from '../../lib/zip';

/** Generous for real documents, and small enough that expanding one cannot exhaust the tab. */
export const OFFICE_ARCHIVE_LIMITS = {
  entries: 10_000,
  entryBytes: 128 * 1024 * 1024,
  totalBytes: 512 * 1024 * 1024,
} as const;

/** Opens an OOXML archive within the expanded-size limits. */
export function loadOfficeZip(buffer: ArrayBuffer): Promise<JSZip> {
  return loadBoundedZip(
    buffer,
    OFFICE_ARCHIVE_LIMITS,
    translate(
      'This document expands to more data than this tool can open safely. Remove large media or split the document, then try again.',
    ),
  );
}

/** Prepares an OOXML archive before a renderer sees any of its relationships. */
export async function prepareOfficeBuffer(
  input: Blob | ArrayBuffer,
  errorMessage: string,
  prepareParts?: (zip: JSZip) => Promise<void>,
): Promise<ArrayBuffer> {
  try {
    const buffer = input instanceof ArrayBuffer ? input : await input.arrayBuffer();
    const zip = await loadOfficeZip(buffer);
    await prepareParts?.(zip);
    for (const [filename, file] of Object.entries(zip.files)) {
      if (!file.dir && filename.toLowerCase().endsWith('.rels')) {
        zip.file(filename, neutralizeOfficeRels(await file.async('text')));
      }
    }
    return await zip.generateAsync({ type: 'arraybuffer' });
  } catch (cause) {
    if (cause instanceof ArchiveLimitError) throw cause;
    throw new Error(errorMessage, { cause });
  }
}
