import type { Cell, CellValue, Color, Worksheet } from 'exceljs';
import { translate } from '../../../lib/i18n';
import { formatCellNumber } from './numFmt';

export interface CellModel {
  text: string;
  bold: boolean;
  italic: boolean;
  color?: string;
  background?: string;
  align: string;
  colSpan: number;
  rowSpan: number;
}

export interface SheetModel {
  name: string;
  /** null marks a position covered by a merged cell. */
  rows: (CellModel | null)[][];
}

const MAX_CELLS = 400_000;
/** Longer runs of blank rows or columns shrink to this many, so a stray far cell does not add thousands of blank pages. */
const MAX_BLANK_ROWS = 20;
const MAX_BLANK_COLUMNS = 5;

function argbToCss(color?: Partial<Color>): string | undefined {
  const argb = color?.argb;
  if (!argb || argb.length < 6) return undefined;
  return `#${argb.slice(-6)}`;
}

/** The value a cell shows: a formula gives its cached result. */
function shownValue(value: CellValue): CellValue {
  return value && typeof value === 'object' && 'result' in value ? shownValue(value.result ?? null) : value;
}

function valueText(cell: Cell): string {
  const value = shownValue(cell.value);
  if (value === null || value === undefined) return cell.formula ? `=${cell.formula}` : '';
  if (typeof value === 'number' || value instanceof Date) return formatCellNumber(value, cell.numFmt);
  if (typeof value === 'string') return value;
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  if ('error' in value) return String(value.error);
  return cell.text;
}

const isCovered = (cell: Cell) => cell.isMerged && cell.master !== cell;

function toCellModel(cell: Cell | undefined): CellModel {
  if (!cell || isCovered(cell)) return { text: '', bold: false, italic: false, align: 'left', colSpan: 1, rowSpan: 1 };
  const fill = cell.fill;
  const value = shownValue(cell.value);
  return {
    text: valueText(cell),
    bold: !!cell.font?.bold,
    italic: !!cell.font?.italic,
    color: argbToCss(cell.font?.color),
    background: fill?.type === 'pattern' && fill.pattern !== 'none' ? argbToCss(fill.fgColor) : undefined,
    align: cell.alignment?.horizontal ?? (typeof value === 'number' || value instanceof Date ? 'right' : 'left'),
    colSpan: 1,
    rowSpan: 1,
  };
}

function parseAddress(address: string): { col: number; row: number } {
  const match = address.match(/^([A-Z]+)(\d+)$/);
  if (!match) return { col: 0, row: 0 };
  let col = 0;
  for (const letter of match[1]) col = col * 26 + (letter.charCodeAt(0) - 64);
  return { col, row: Number(match[2]) };
}

/** Adds the blank positions between used ones, up to the limit per gap. */
function withGaps(used: number[], maxBlank: number, isHidden: (position: number) => boolean): number[] {
  const positions: number[] = [];
  used.forEach((position, index) => {
    const previous = index > 0 ? used[index - 1] : position - 1;
    for (let blank = previous + 1; blank < Math.min(position, previous + 1 + maxBlank); blank++) {
      if (!isHidden(blank)) positions.push(blank);
    }
    positions.push(position);
  });
  return positions;
}

/** Index range of the sorted positions that lie between two sheet positions, inclusive. */
function indexRange(positions: number[], from: number, to: number): [number, number] {
  const firstAtLeast = (target: number) => {
    let low = 0;
    let high = positions.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (positions[middle] < target) low = middle + 1;
      else high = middle;
    }
    return low;
  };
  return [firstAtLeast(from), firstAtLeast(to + 1)];
}

/** Reads the visible used area of a sheet. The cost follows its filled cells, not the distance between them. */
export function sheetToModel(sheet: Worksheet): SheetModel | null {
  const usedRows: number[] = [];
  const usedColumns = new Set<number>();
  sheet.eachRow((row, rowNumber) => {
    if (row.hidden) return;
    let used = false;
    row.eachCell((cell, column) => {
      if (isCovered(cell) || cell.value === '') return;
      used = true;
      usedColumns.add(column);
    });
    if (used) usedRows.push(rowNumber);
  });

  const isHiddenColumn = (column: number) => sheet.getColumn(column).hidden === true;
  const shownColumns = [...usedColumns].filter((column) => !isHiddenColumn(column)).sort((a, b) => a - b);
  if (usedRows.length === 0 || shownColumns.length === 0) return null;
  const rowNumbers = withGaps(usedRows, MAX_BLANK_ROWS, (row) => sheet.findRow(row)?.hidden === true);
  const columns = withGaps(shownColumns, MAX_BLANK_COLUMNS, isHiddenColumn);
  if (rowNumbers.length * columns.length > MAX_CELLS) {
    throw new Error(translate('Sheet "{name}" is too large to convert in the browser.', { name: sheet.name }));
  }

  const rows: SheetModel['rows'] = rowNumbers.map((rowNumber) => {
    const row = sheet.findRow(rowNumber);
    return columns.map((column) => toCellModel(row?.findCell(column)));
  });

  for (const range of sheet.model.merges ?? []) {
    const [from, to = from] = range.split(':');
    const start = parseAddress(from);
    const end = parseAddress(to);
    const [top, bottom] = indexRange(rowNumbers, start.row, end.row);
    const [left, right] = indexRange(columns, start.col, end.col);
    if (top >= bottom || left >= right) continue;

    const master = toCellModel(sheet.findRow(start.row)?.findCell(start.col));
    for (let row = top; row < bottom; row++) rows[row].fill(null, left, right);
    rows[top][left] = { ...master, colSpan: right - left, rowSpan: bottom - top };
  }

  return { name: sheet.name, rows };
}
