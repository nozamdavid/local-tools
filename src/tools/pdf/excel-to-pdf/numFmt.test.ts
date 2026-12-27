import { describe, expect, it } from 'vitest';
import { formatCellNumber } from './numFmt';

describe('formatCellNumber', () => {
  it.each([
    [0.125, '0.0%', '12.5%'],
    [0.5, '0%', '50%'],
    [1234.5, '$#,##0.00', '$1,234.50'],
    [-1234.5, '$#,##0.00', '-$1,234.50'],
    [-1234.5, '#,##0.00_);(#,##0.00)', '(1,234.50)'],
    [1234.5, '#,##0.00\\ [$€-407]', '1,234.50 €'],
    [1234567, '#,##0', '1,234,567'],
    [999, '#,##0', '999'],
    [1234567, '#,##0.0,,"M"', '1.2M'],
    [1.005, '0.00', '1.01'],
    [7, '000', '007'],
    [0.5, '#.##', '.5'],
    [12, '0.0##', '12.0'],
    [5551234567, '(000) 000-0000', '(555) 123-4567'],
    [12345, '0.00E+00', '1.23E+04'],
    [0.00012, '0.0E+00', '1.2E-04'],
    [5, '0 "days"', '5 days'],
    [0, '#,##0;-#,##0;"-"', '-'],
    [3, '[Red][<5]0.0;[Blue]0', '3.0'],
    [9, '[Red][<5]0.0;[Blue]0', '9'],
    [0.1 + 0.2, 'General', '0.3'],
    [1234.5, undefined, '1234.5'],
    [5, ';;;', ''],
  ])('formats %s with %s', (value, format, expected) => {
    expect(formatCellNumber(value, format)).toBe(expected);
  });

  const date = new Date(Date.UTC(2024, 2, 5, 14, 7, 9));
  it.each([
    ['yyyy-mm-dd hh:mm', '2024-03-05 14:07'],
    ['dd/mm/yyyy', '05/03/2024'],
    ['d-mmm-yy', '5-Mar-24'],
    ['dddd, mmmm d, yyyy', 'Tuesday, March 5, 2024'],
    ['h:mm AM/PM', '2:07 PM'],
    ['mm:ss', '07:09'],
    ['[$-409]d\\.m\\.yyyy;@', '5.3.2024'],
  ])('formats a date with %s', (format, expected) => {
    expect(formatCellNumber(date, format)).toBe(expected);
  });

  it('counts elapsed hours past one day', () => {
    expect(formatCellNumber(new Date(Date.UTC(1899, 11, 31, 1, 30)), '[h]:mm')).toBe('25:30');
  });
});
