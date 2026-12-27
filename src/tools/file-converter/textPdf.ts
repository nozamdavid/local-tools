import { PDFDocument, rgb } from 'pdf-lib';
import { embedStandardFont, embedUnicodeFont } from '../pdf/_fonts/textFont';

const FONT_SIZE = 11;
const MARGIN = 50;
const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const TEXT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const LINE_HEIGHT = FONT_SIZE * 1.4;
const INK = 26;

const PIXELS_PER_POINT = 2.5;
const BROWSER_FONT = '"Liberation Sans", Arial, Helvetica, sans-serif';

/** Control and invisible formatting characters that no font draws. */
const INVISIBLE = /[\0-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\u200b\u2060\ufeff]/g;

interface Line {
  text: string;
  y: number;
}

function browserContext(width: number, height: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is not available in this browser.');
  return { canvas, ctx };
}

/** Draws lines with the fonts of the browser, which also cover scripts such as Chinese and Arabic, and emoji. */
async function drawLinesAsImage(lines: Line[]): Promise<ArrayBuffer> {
  const { canvas, ctx } = browserContext(Math.ceil(PAGE_WIDTH * PIXELS_PER_POINT), Math.ceil(PAGE_HEIGHT * PIXELS_PER_POINT));
  ctx.scale(PIXELS_PER_POINT, PIXELS_PER_POINT);
  ctx.font = `${FONT_SIZE}px ${BROWSER_FONT}`;
  ctx.fillStyle = `rgb(${INK} ${INK} ${INK})`;
  for (const { text, y } of lines) ctx.fillText(text, MARGIN, PAGE_HEIGHT - y);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  canvas.width = 0;
  canvas.height = 0;
  if (!blob) throw new Error('Could not encode a rendered page.');
  return blob.arrayBuffer();
}

/** Sets plain text on A4 pages. Lines with characters that the PDF fonts lack are placed as images. */
export async function textToPdf(rawText: string, onProgress?: (ratio: number) => void): Promise<Blob> {
  const text = rawText.replace(INVISIBLE, '').replace(/\t/g, '    ');
  const pdf = await PDFDocument.create();
  const standard = await embedStandardFont(pdf);
  const { font, supports } = standard.supports(text) ? standard : await embedUnicodeFont(pdf);

  let measuring: CanvasRenderingContext2D | undefined;
  const widths = new Map<string, number>();
  const widthOf = (character: string) => {
    let width = widths.get(character);
    if (width === undefined) {
      if (supports(character)) width = font.widthOfTextAtSize(character, FONT_SIZE);
      else {
        measuring ??= browserContext(1, 1).ctx;
        measuring.font = `${FONT_SIZE}px ${BROWSER_FONT}`;
        width = measuring.measureText(character).width;
      }
      widths.set(character, width);
    }
    return width;
  };

  const segmenter = new Intl.Segmenter();
  const pages: Line[][] = [[]];
  let y = PAGE_HEIGHT - MARGIN;
  const addLine = (line: string) => {
    if (y < MARGIN + LINE_HEIGHT) {
      pages.push([]);
      y = PAGE_HEIGHT - MARGIN;
    }
    pages[pages.length - 1].push({ text: line, y });
    y -= LINE_HEIGHT;
  };

  for (const line of text.split(/\r\n|\r|\n/)) {
    let segment = '';
    let segmentWidth = 0;
    const characters = supports(line) ? line : Array.from(segmenter.segment(line), (item) => item.segment);
    for (const character of characters) {
      const width = widthOf(character);
      if (segment && segmentWidth + width > TEXT_WIDTH) {
        addLine(segment);
        segment = '';
        segmentWidth = 0;
      }
      segment += character;
      segmentWidth += width;
    }
    addLine(segment);
  }

  for (const [index, lines] of pages.entries()) {
    const page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    const imageLines: Line[] = [];
    for (const line of lines) {
      if (supports(line.text)) {
        page.drawText(line.text, { x: MARGIN, y: line.y, size: FONT_SIZE, font, color: rgb(INK / 255, INK / 255, INK / 255) });
      } else imageLines.push(line);
    }
    if (imageLines.length > 0) {
      const image = await pdf.embedPng(await drawLinesAsImage(imageLines));
      page.drawImage(image, { x: 0, y: 0, width: PAGE_WIDTH, height: PAGE_HEIGHT });
    }
    onProgress?.((index + 1) / pages.length);
  }

  const bytes = await pdf.save();
  return new Blob([bytes as BlobPart], { type: 'application/pdf' });
}
