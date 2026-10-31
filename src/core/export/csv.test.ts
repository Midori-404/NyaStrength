import { csvCell, toCsv } from './csv';

describe('csv', () => {
  it('quotes only when needed and doubles quotes', () => {
    expect(csvCell('Bench')).toBe('Bench');
    expect(csvCell('Push, heavy')).toBe('"Push, heavy"');
    expect(csvCell('the "good" one')).toBe('"the ""good"" one"');
    expect(csvCell('line 1\nline 2')).toBe('"line 1\nline 2"');
  });

  it('writes numbers, empties and booleans', () => {
    expect(csvCell(102.5)).toBe('102.5');
    expect(csvCell(0)).toBe('0');
    expect(csvCell(null)).toBe('');
    expect(csvCell(undefined)).toBe('');
    expect(csvCell(Number.NaN)).toBe('');
    expect(csvCell(true)).toBe('yes');
  });

  it('neutralises spreadsheet formulas in text', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('+1')).toBe("'+1");
    expect(csvCell('-5 kg')).toBe("'-5 kg");
    expect(csvCell('@me')).toBe("'@me");
    expect(csvCell(-5)).toBe('-5'); // real numbers are untouched
  });

  it('builds a document with a BOM and CRLF line endings', () => {
    expect(
      toCsv(
        ['a', 'b'],
        [
          [1, 'x'],
          [null, 'y, z'],
        ],
      ),
    ).toBe('﻿a,b\r\n1,x\r\n,"y, z"\r\n');
  });
});
