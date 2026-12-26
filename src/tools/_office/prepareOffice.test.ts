import JSZip from 'jszip';
import { expect, it, vi } from 'vitest';
import { loadBoundedZip } from '../../lib/zip';
import { renderDocxToImages } from '../image/_pdf/docxRenderer';
import { DEFAULT_PAGE_SETUP } from '../pdf/_render/render';
import { powerpointToPdf } from '../pdf/powerpoint-to-pdf/convert';
import { wordToPdf } from '../pdf/word-to-pdf/convert';
import { standaloneHtmlPage } from './docxToHtml';
import { DOCX_RENDER_OPTIONS } from './prepareDocx';
import { prepareOfficeBuffer } from './prepareOffice';

const conversions = [
  { label: 'Word to PDF', extension: 'docx', run: (file: File) => wordToPdf(file, DEFAULT_PAGE_SETUP, () => {}) },
  { label: 'PowerPoint to PDF', extension: 'pptx', run: (file: File) => powerpointToPdf(file, DEFAULT_PAGE_SETUP, () => {}) },
  { label: 'DOCX to PNG', extension: 'docx', run: (file: File) => renderDocxToImages(file, 'sample', { format: 'image/png' }) },
];

it.each(conversions)('$label rejects failed archive preparation before rendering', async ({ extension, run }) => {
  const file = new File([new Uint8Array([0x50, 0x4b, 0x03, 0x04])], `sample.${extension}`);
  await expect(run(file)).rejects.toThrow(`save a fresh .${extension} copy`);

  const readError = new Error('File read failed');
  vi.spyOn(file, 'arrayBuffer').mockRejectedValue(readError);
  await expect(run(file)).rejects.toMatchObject({ cause: readError });
});

const LIMITS = { entries: 3, entryBytes: 1000, totalBytes: 1500 };
async function archive(sizes: number[]) {
  const zip = new JSZip();
  sizes.forEach((size, index) => zip.file(`part-${index}.xml`, new Uint8Array(size)));
  return zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' });
}

it.each([
  ['too many entries', [1, 1, 1, 1]],
  ['one oversized entry', [1001]],
  ['an oversized total', [800, 800]],
])('rejects an archive with %s', async (_label, sizes) => {
  await expect(loadBoundedZip(await archive(sizes), LIMITS, 'Too large')).rejects.toThrow('Too large');
});

it('rejects an archive that understates its expanded size', async () => {
  const buffer = await archive([5000]);
  const view = new DataView(buffer);
  for (let offset = 0; offset < buffer.byteLength - 4; offset++) {
    if (view.getUint32(offset, true) === 0x02014b50) view.setUint32(offset + 24, 10, true);
  }
  await expect(loadBoundedZip(buffer, LIMITS, 'Too large')).rejects.toThrow('Too large');
});

it('opens an archive within the limits and neutralizes its external relationships', async () => {
  const zip = new JSZip();
  zip.file(
    'word/_rels/document.xml.rels',
    '<Relationships><Relationship Id="1" Type="x/image" Target="https://evil.example/a.png" TargetMode="External"/></Relationships>',
  );
  zip.file('word/document.xml', '<document/>');
  const output = await JSZip.loadAsync(await prepareOfficeBuffer(await zip.generateAsync({ type: 'arraybuffer' }), 'Failed'));
  expect(await output.file('word/_rels/document.xml.rels')!.async('text')).not.toContain('evil.example');
  expect(await output.file('word/document.xml')!.async('text')).toBe('<document/>');
});

it('exports DOCX markup in a page that blocks scripts and escapes the file name', () => {
  const html = standaloneHtmlPage('</title><script>alert(1)</script>', '<p>Body</p>');
  expect(html).toMatch(/^<!DOCTYPE html><html><head>\s*<meta http-equiv="Content-Security-Policy" content="default-src 'none'/);
  expect(html).not.toContain('<script>');
  expect(DOCX_RENDER_OPTIONS.renderAltChunks).toBe(false);
});
