import type { Workbook } from 'exceljs';
import { translate } from '../../lib/i18n';
import { ArchiveLimitError } from '../../lib/zip';
import { loadOfficeZip } from './prepareOffice';

/** Opens an XLSX file with ExcelJS after bounding how far its archive can expand. */
export async function loadWorkbook(file: Blob): Promise<Workbook> {
  const { default: ExcelJS } = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  try {
    const zip = await loadOfficeZip(await file.arrayBuffer());
    await workbook.xlsx.load(await zip.generateAsync({ type: 'arraybuffer' }));
    return workbook;
  } catch (cause) {
    if (cause instanceof ArchiveLimitError) throw cause;
    throw new Error(translate('Could not read the spreadsheet. The file may be corrupt.'), { cause });
  }
}
