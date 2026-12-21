import { describe, expect, it } from 'vitest';

import { toCsv } from './csv.ts';

describe('toCsv', () => {
  it('writes a header and the rows, quoting what needs it', () => {
    expect(
      toCsv([
        ['Name', 'Total'],
        ['Cruz, "Ana"\nB', 2],
      ]),
    ).toBe('Name,Total\r\n"Cruz, ""Ana""\nB",2\r\n');
  });

  it.each(['=1+1', '+63', '-2', '@SUM(A1)'])('never lets %s run as a formula', (value) => {
    expect(toCsv([[value]])).toBe(`'${value}\r\n`);
  });

  it('leaves numbers as numbers', () => {
    expect(toCsv([[0, 12]])).toBe('0,12\r\n');
  });
});
