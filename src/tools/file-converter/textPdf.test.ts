import fs from 'node:fs';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { textToPdf } from './textPdf';

const FONT_FILE = 'node_modules/pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf';
const loadFont = vi.fn(async () => new Response(fs.readFileSync(FONT_FILE)));

beforeEach(() => {
  loadFont.mockClear();
  vi.stubGlobal('fetch', loadFont);
});

async function pageTexts(blob: Blob): Promise<string[][]> {
  const pdf = await getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
  const pages: string[][] = [];
  for (let number = 1; number <= pdf.numPages; number++) {
    const { items } = await (await pdf.getPage(number)).getTextContent();
    pages.push(items.flatMap((item) => ('str' in item && item.str.trim() ? [item.str] : [])));
  }
  await pdf.loadingTask.destroy();
  return pages;
}

describe('textToPdf', () => {
  it('writes Cyrillic, Greek and Central European text as selectable text', async () => {
    const lines = ['Привет, мир', 'Καλημέρα κόσμε', 'Zażółć gęślą jaźń → №5'];
    expect(await pageTexts(await textToPdf(lines.join('\n')))).toEqual([lines]);
    expect(loadFont).toHaveBeenCalledOnce();
  });

  it('keeps the built-in font for Western European text', async () => {
    expect(await pageTexts(await textToPdf('Déjà vu — 5 €\r\nsecond'))).toEqual([['Déjà vu — 5 €', 'second']]);
    expect(loadFont).not.toHaveBeenCalled();
  });

  it('ignores control characters, which no font can draw', async () => {
    expect(await pageTexts(await textToPdf('page one\f\0next\u200b'))).toEqual([['page onenext']]);
  });

  it('wraps long lines and adds pages', async () => {
    const pages = await pageTexts(await textToPdf(`${'ж'.repeat(200)}\n${'строка\n'.repeat(60)}`));
    expect(pages).toHaveLength(2);
    expect(pages[0].filter((line) => line.startsWith('ж')).join('')).toBe('ж'.repeat(200));
    expect(pages.flat().filter((line) => line === 'строка')).toHaveLength(60);
  });

  it('explains a font that cannot be loaded', async () => {
    loadFont.mockResolvedValueOnce(new Response(null, { status: 404 }));
    await expect(textToPdf('Привет')).rejects.toThrow('The font for this text could not be loaded.');
  });
});
