import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { sheetToModel } from './workbook';

/** Saves and reopens the sheet, because ExcelJS fills in cell types and merges while reading. */
async function model(fill: (sheet: ExcelJS.Worksheet) => void) {
  const written = new ExcelJS.Workbook();
  fill(written.addWorksheet('Data'));
  const read = new ExcelJS.Workbook();
  await read.xlsx.load(await written.xlsx.writeBuffer());
  return sheetToModel(read.worksheets[0]);
}

const texts = (sheet: Awaited<ReturnType<typeof model>>) => sheet?.rows.map((row) => row.map((cell) => cell && cell.text));

describe('sheetToModel', () => {
  it('shows numbers, dates and booleans in their cell format', async () => {
    const sheet = await model((ws) => {
      ws.addRow([0.125, 1234.5, new Date(Date.UTC(2024, 2, 15, 14, 30)), false, { formula: 'A1*2', result: 0.25 }]);
      ws.getCell('A1').numFmt = '0.0%';
      ws.getCell('B1').numFmt = '$#,##0.00';
      ws.getCell('C1').numFmt = 'yyyy-mm-dd hh:mm';
      ws.getCell('E1').numFmt = '0%';
    });
    expect(texts(sheet)).toEqual([['12.5%', '$1,234.50', '2024-03-15 14:30', 'FALSE', '25%']]);
    expect(sheet?.rows[0].map((cell) => cell?.align)).toEqual(['right', 'right', 'right', 'left', 'right']);
  });

  it('shortens the blank area before a stray far cell', async () => {
    const sheet = await model((ws) => {
      ws.getCell('A1').value = 'Header';
      ws.getCell('A3').value = 'Row 3';
      ws.getCell('XFD1048576').value = 'Stray';
    });
    expect(sheet?.rows).toHaveLength(1 + 1 + 1 + 20 + 1);
    expect(sheet?.rows[0]).toHaveLength(1 + 5 + 1);
    expect(texts(sheet)?.map((row) => row.filter(Boolean))).toEqual([['Header'], [], ['Row 3'], ...Array(20).fill([]), ['Stray']]);
  });

  it('rejects a sheet with more cells than the browser can draw', async () => {
    const workbook = new ExcelJS.Workbook();
    const ws = workbook.addWorksheet('Big');
    for (let i = 1; i <= 700; i++) ws.getCell(i, i).value = i;
    expect(() => sheetToModel(ws)).toThrow('Sheet "Big" is too large to convert in the browser.');
  });

  it('spans merged cells over the visible rows and columns only', async () => {
    const sheet = await model((ws) => {
      ws.getCell('A1').value = 'Title';
      ws.mergeCells('A1:C2');
      ws.addRow(['a', 'hidden', 'c']);
      ws.getColumn(2).hidden = true;
      ws.addRow(['secret', 'secret', 'secret']).hidden = true;
      ws.addRow(['last', '', '']);
    });
    expect(texts(sheet)).toEqual([
      ['Title', null],
      [null, null],
      ['a', 'c'],
      ['last', ''],
    ]);
    expect(sheet?.rows[0][0]).toMatchObject({ colSpan: 2, rowSpan: 2 });
  });

  it('returns nothing for a sheet without visible values', async () => {
    expect(await model((ws) => (ws.getCell('B2').value = ''))).toBeNull();
  });
});
