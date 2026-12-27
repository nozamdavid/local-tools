import { PDFDocument } from 'pdf-lib';
import { addFittedPage, pageGeometry, planSlices, pxToPt, type PageSetup } from '../_render/render';
import { createStage, rasterize, sanitizeRenderedDom } from '../../_office/renderStage';
import { DOCX_PREPARATION_ERROR, DOCX_RENDER_OPTIONS, prepareDocxBuffer } from '../../_office/prepareDocx';

export { prepareDocxBuffer } from '../../_office/prepareDocx';

export const LEGACY_DOC_MESSAGE =
  'Legacy .doc files are not supported. Open the file in Word or LibreOffice, save it as .docx, and try again.';

/** Returns an error message when the file is not a usable DOCX, otherwise null. */
export async function checkDocx(file: File): Promise<string | null> {
  const header = await file
    .slice(0, 4)
    .arrayBuffer()
    .catch(() => null);
  if (!header) return DOCX_PREPARATION_ERROR;
  const head = new Uint8Array(header);
  const isOle = head[0] === 0xd0 && head[1] === 0xcf && head[2] === 0x11 && head[3] === 0xe0;
  if (isOle || /\.doc$/i.test(file.name)) return LEGACY_DOC_MESSAGE;

  const isZip = head[0] === 0x50 && head[1] === 0x4b;
  if (!isZip) return 'This file is not a valid DOCX document.';

  return null;
}

interface RenderedPage {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  /** How much of the section is drawn once this page is added, from 0 to 1. */
  done: number;
}

/**
 * docx-preview only breaks pages at explicit page breaks, so a long section can be much
 * taller than the page. Those are cut into page-sized pieces at block boundaries and
 * drawn inside the section's own margins. Pages come one at a time, because the canvases of a
 * long section do not fit in memory together.
 */
async function* renderSectionPages(section: HTMLElement): AsyncGenerator<RenderedPage> {
  const style = getComputedStyle(section);
  const width = Math.ceil(section.offsetWidth);
  const total = Math.ceil(section.scrollHeight);
  const pageHeight = Math.ceil(parseFloat(style.minHeight) || section.offsetHeight);

  if (total <= pageHeight * 1.02) {
    const height = Math.max(total, pageHeight);
    yield { canvas: await rasterize(section, width, height), width, height, done: 1 };
    return;
  }

  const padTop = parseFloat(style.paddingTop) || 0;
  const padBottom = parseFloat(style.paddingBottom) || 0;
  const sliceHeight = Math.max(100, pageHeight - padTop - padBottom);
  const slices = planSlices(section, total - padBottom, sliceHeight, padTop);

  for (const [index, { y, h }] of slices.entries()) {
    const slice = await rasterize(section, width, Math.ceil(h), y);
    const ratio = slice.width / width;

    const canvas = document.createElement('canvas');
    canvas.width = slice.width;
    canvas.height = Math.ceil(pageHeight * ratio);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not create a drawing surface.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(slice, 0, Math.round(padTop * ratio));
    slice.width = 0;
    slice.height = 0;

    yield { canvas, width, height: pageHeight, done: (index + 1) / slices.length };
  }
}

export async function wordToPdf(file: File, setup: PageSetup, onProgress: (ratio: number) => void): Promise<{ blob: Blob; pages: number }> {
  const problem = await checkDocx(file);
  if (problem) throw new Error(problem);

  const cleanBuffer = await prepareDocxBuffer(file);
  const docx = await import('docx-preview');
  const { stage, dispose } = createStage(816);

  try {
    await docx.renderAsync(cleanBuffer, stage, undefined, {
      ...DOCX_RENDER_OPTIONS,
      inWrapper: false,
    });
    onProgress(0.2);

    sanitizeRenderedDom(stage);
    const images = Array.from(stage.querySelectorAll<HTMLImageElement>('img'));
    await Promise.all(images.map((img) => img.decode().catch(() => undefined)));

    const sections = Array.from(stage.querySelectorAll<HTMLElement>('section'));
    if (sections.length === 0) throw new Error('No pages could be rendered from this document.');

    const pdf = await PDFDocument.create();

    let pages = 0;

    for (let i = 0; i < sections.length; i++) {
      for await (const page of renderSectionPages(sections[i])) {
        if (setup.size === 'match') {
          await addFittedPage(pdf, page.canvas, page.width, page.height, pxToPt(page.width), pxToPt(page.height), 0, setup.format);
        } else {
          const orientation = page.width > page.height ? 'landscape' : 'portrait';
          const geo = pageGeometry(setup.size, orientation, 0);
          await addFittedPage(pdf, page.canvas, page.width, page.height, geo.widthPt, geo.heightPt, 0, setup.format);
        }
        pages++;
        onProgress(0.2 + (0.75 * (i + page.done)) / sections.length);
      }
    }

    const bytes = await pdf.save();
    onProgress(1);
    return {
      blob: new Blob([bytes as BlobPart], { type: 'application/pdf' }),
      pages,
    };
  } finally {
    dispose();
  }
}
