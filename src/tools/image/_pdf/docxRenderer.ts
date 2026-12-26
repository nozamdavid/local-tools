import { translate } from '../../../lib/i18n';
import { DOCX_RENDER_OPTIONS, prepareDocxBuffer } from '../../_office/prepareDocx';
import { createStage, rasterize, sanitizeRenderedDom } from '../../_office/renderStage';

export interface DocxRenderOptions {
  format: 'image/jpeg' | 'image/png';
  quality?: number;
  onProgress?: (current: number, total: number) => void;
}

export async function renderDocxToImages(
  file: File | Blob,
  baseFilename: string,
  options: DocxRenderOptions,
): Promise<{ name: string; blob: Blob }[]> {
  const cleanBuffer = await prepareDocxBuffer(file);
  const docx = await import('docx-preview');

  const { stage: container, dispose } = createStage(816);

  try {
    await docx.renderAsync(cleanBuffer, container, undefined, { ...DOCX_RENDER_OPTIONS, inWrapper: false });
    sanitizeRenderedDom(container);

    let pageElements = Array.from(container.querySelectorAll('section'));
    if (pageElements.length === 0) {
      pageElements = Array.from(container.querySelectorAll('.docx-page, .docx_page'));
    }
    if (pageElements.length === 0) {
      pageElements = (Array.from(container.children) as HTMLElement[]).filter((el) => el.tagName !== 'STYLE' && el.tagName !== 'SCRIPT');
    }
    if (pageElements.length === 0) {
      pageElements = [container];
    }

    const totalPages = pageElements.length;
    const items: { name: string; blob: Blob }[] = [];
    const ext = options.format === 'image/jpeg' ? 'jpg' : 'png';
    const cleanBase = baseFilename.replace(/\.docx$/i, '');

    for (let idx = 0; idx < totalPages; idx++) {
      options.onProgress?.(idx, totalPages);
      const pageEl = pageElements[idx] as HTMLElement;

      const canvas = await rasterize(pageEl, Math.ceil(pageEl.offsetWidth), Math.ceil(pageEl.offsetHeight));

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, options.format, options.format === 'image/jpeg' ? (options.quality ?? 0.92) : undefined),
      );

      canvas.width = 0;
      canvas.height = 0;

      if (!blob?.size || blob.type !== options.format) {
        throw new Error(translate('Failed to rasterize DOCX page {page}', { page: idx + 1 }));
      }

      items.push({
        name: `${cleanBase}-page-${idx + 1}.${ext}`,
        blob,
      });
    }

    options.onProgress?.(totalPages, totalPages);
    return items;
  } finally {
    dispose();
  }
}
