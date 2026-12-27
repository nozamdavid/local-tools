import { addElementPages, pageGeometry, type PageSetup } from '../_render/render';
import { loadWorkbook } from '../../_office/loadWorkbook';
import { createStage } from '../../_office/renderStage';
import { sheetToModel, type SheetModel } from './workbook';

export const LEGACY_XLS_MESSAGE =
  'Legacy .xls files are not supported. Open the file in Excel or LibreOffice, save it as .xlsx, and try again.';

export async function checkXlsx(file: File): Promise<string | null> {
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  const isOle = head[0] === 0xd0 && head[1] === 0xcf && head[2] === 0x11 && head[3] === 0xe0;
  if (isOle || /\.xls$/i.test(file.name)) return LEGACY_XLS_MESSAGE;

  const isZip = head[0] === 0x50 && head[1] === 0x4b;
  if (!isZip) return 'This file is not a valid XLSX spreadsheet.';

  return null;
}

function renderSheetToElement(sheet: SheetModel): HTMLElement {
  const container = document.createElement('div');
  container.style.padding = '8px';
  container.style.boxSizing = 'border-box';
  container.style.background = '#ffffff';
  container.style.fontFamily = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

  const title = document.createElement('h3');
  title.textContent = sheet.name;
  title.style.margin = '0 0 10px 0';
  title.style.fontSize = '14px';
  title.style.fontWeight = '600';
  title.style.color = '#111827';
  container.appendChild(title);

  const table = document.createElement('table');
  table.style.borderCollapse = 'collapse';
  table.style.width = '100%';
  table.style.fontSize = '11px';
  table.style.lineHeight = '1.3';
  table.style.color = '#1f2937';
  table.style.tableLayout = 'auto';

  const tbody = document.createElement('tbody');
  table.appendChild(tbody);

  sheet.rows.forEach((row, rowIndex) => {
    const tr = document.createElement('tr');
    const isHeader = rowIndex === 0;
    for (const cell of row) {
      if (!cell) continue;
      const td = document.createElement(isHeader ? 'th' : 'td');
      td.textContent = cell.text;
      if (cell.colSpan > 1) td.colSpan = cell.colSpan;
      if (cell.rowSpan > 1) td.rowSpan = cell.rowSpan;

      td.style.border = '1px solid #d0d5dd';
      td.style.padding = '4px 8px';
      td.style.verticalAlign = 'top';
      td.style.wordBreak = 'break-word';
      td.style.textAlign = cell.align;
      if (cell.bold || (isHeader && !cell.background)) td.style.fontWeight = '600';
      if (cell.italic) td.style.fontStyle = 'italic';
      if (cell.color) td.style.color = cell.color;
      if (cell.background) td.style.backgroundColor = cell.background;
      else if (isHeader) td.style.backgroundColor = '#f9fafb';

      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  });

  container.appendChild(table);
  return container;
}

export async function excelToPdf(
  file: File,
  setup: PageSetup,
  onProgress: (ratio: number) => void,
): Promise<{ blob: Blob; pages: number }> {
  const problem = await checkXlsx(file);
  if (problem) throw new Error(problem);

  const [workbook, { PDFDocument }] = await Promise.all([loadWorkbook(file), import('pdf-lib')]);

  const sheets = workbook.worksheets
    .filter((sheet) => sheet.state === 'visible')
    .map(sheetToModel)
    .filter((sheet) => sheet !== null);

  if (sheets.length === 0) {
    throw new Error('The spreadsheet contains no data to convert.');
  }

  onProgress(0.2);

  const geo = pageGeometry(setup.size === 'letter' ? 'letter' : 'a4', setup.orientation, setup.marginMm);

  const { stage, dispose } = createStage(geo.contentWpx);
  const pdf = await PDFDocument.create();
  let totalPages = 0;

  try {
    for (let s = 0; s < sheets.length; s++) {
      const sheetEl = renderSheetToElement(sheets[s]);
      stage.appendChild(sheetEl);
      totalPages += await addElementPages(pdf, sheetEl, geo, setup.format, (done, total) =>
        onProgress(0.2 + (0.75 * (s + done / total)) / sheets.length),
      );
      stage.removeChild(sheetEl);
    }

    if (totalPages === 0) {
      throw new Error('No pages could be rendered from this spreadsheet.');
    }

    const bytes = await pdf.save();
    onProgress(1);

    return {
      blob: new Blob([bytes as BlobPart], { type: 'application/pdf' }),
      pages: totalPages,
    };
  } finally {
    dispose();
  }
}
