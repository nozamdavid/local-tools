import { escapeHtml, insertFirstInHead } from '../../lib/inertMarkup';
import { DOCX_RENDER_OPTIONS, prepareDocxBuffer } from './prepareDocx';
import { createStage, sanitizeRenderedDom } from './renderStage';

const EXPORT_CSP =
  "default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:; script-src 'none'; object-src 'none'; frame-src 'none'; connect-src 'none'; base-uri 'none'; form-action 'none'";

/** Wraps sanitized markup in a standalone page that cannot run scripts or reach the network. */
export function standaloneHtmlPage(title: string, body: string): string {
  return insertFirstInHead(
    `<!DOCTYPE html><html><head><title>${escapeHtml(title)}</title></head><body>${body}</body></html>`,
    `<meta http-equiv="Content-Security-Policy" content="${EXPORT_CSP}"><meta charset="utf-8">`,
  );
}

export async function docxToHtml(file: Blob, title: string): Promise<Blob> {
  const buffer = await prepareDocxBuffer(file);
  const { renderAsync } = await import('docx-preview');
  const { stage, dispose } = createStage(816);
  try {
    await renderAsync(buffer, stage, undefined, DOCX_RENDER_OPTIONS);
    sanitizeRenderedDom(stage);
    return new Blob([standaloneHtmlPage(title, stage.innerHTML)], { type: 'text/html' });
  } finally {
    dispose();
  }
}
