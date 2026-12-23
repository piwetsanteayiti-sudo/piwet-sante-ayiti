import { csvCell, toCsv } from './newsletter-csv.js';

describe('export CSV (M8, menace M25)', () => {
  it.each([
    ['=SOMME(A1:A2)', `"'=SOMME(A1:A2)"`],
    ['+33 1', `"'+33 1"`],
    ['-2+3', `"'-2+3"`],
    ['@cmd', `"'@cmd"`],
    ['\tTAB', `"'\tTAB"`],
    ['\rCR', `"'\rCR"`],
  ])('neutralise une formule : %j', (value, expected) => {
    expect(csvCell(value)).toBe(expected);
  });

  it('entoure de guillemets, double les guillemets, valeur vide pour null', () => {
    expect(csvCell('a"b,c')).toBe('"a""b,c"');
    expect(csvCell(null)).toBe('""');
    expect(csvCell(42)).toBe('"42"');
  });

  it('BOM UTF-8, lignes en CRLF', () => {
    expect(toCsv(['email'], [['marie@exemple.org']])).toBe('\uFEFF"email"\r\n"marie@exemple.org"\r\n');
  });
});
