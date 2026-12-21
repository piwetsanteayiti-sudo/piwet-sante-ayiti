import { cleanOriginalName, detectFileType, extensionOf, pdfHasActiveContent } from './file-signature.js';

const bytes = (...values: number[]) => Uint8Array.from(values);
const text = (value: string) => new Uint8Array(Buffer.from(value, 'latin1'));

describe('detectFileType', () => {
  it('reconnaît les quatre types autorisés par leur signature', () => {
    expect(detectFileType(text('%PDF-1.7\n'))).toBe('application/pdf');
    expect(detectFileType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0))).toBe('image/png');
    expect(detectFileType(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('image/jpeg');
    expect(detectFileType(text('RIFF\x10\x00\x00\x00WEBPVP8 '))).toBe('image/webp');
  });

  it('refuse SVG, HTML, exécutable, GIF, fichier vide ou tronqué', () => {
    for (const content of [
      text('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'),
      text('<!DOCTYPE html><script>alert(1)</script>'),
      text('MZ\x90\x00'),
      text('GIF89a'),
      new Uint8Array(0),
      bytes(0x89, 0x50, 0x4e),
      text('RIFF\x10\x00\x00\x00WAVE'),
      text(' %PDF-1.7'),
    ]) {
      expect(detectFileType(content)).toBeNull();
    }
  });
});

describe('pdfHasActiveContent', () => {
  it('accepte un PDF sans action active, même avec /OpenAction', () => {
    expect(pdfHasActiveContent(text('%PDF-1.7\n1 0 obj << /Type /Catalog /OpenAction [3 0 R /Fit] >> endobj'))).toBe(false);
  });

  it('détecte script, lancement, fichier joint, y compris un nom échappé', () => {
    for (const body of ['/JavaScript (app.alert(1))', '/JS (x)', '/Launch << /F (cmd.exe) >>', '/EmbeddedFile', '/J#61vaScript (x)', '/XFA [ ]']) {
      expect(pdfHasActiveContent(text(`%PDF-1.7\n1 0 obj << /S ${body} >> endobj`))).toBe(true);
    }
  });

  it('ignore le contenu des flux (données binaires) et les noms plus longs', () => {
    expect(pdfHasActiveContent(text('%PDF-1.7\n4 0 obj << /Length 9 >> stream\n/JS (x)\nendstream endobj'))).toBe(false);
    expect(pdfHasActiveContent(text('%PDF-1.7\n<< /JSON 1 /Launcher 2 >>'))).toBe(false);
  });
});

describe('cleanOriginalName / extensionOf', () => {
  it('retire dossiers, caractères de contrôle et balises', () => {
    expect(cleanOriginalName('../../etc/passwd')).toBe('passwd');
    expect(cleanOriginalName('C:\\Users\\x\\rapport<script>.pdf')).toBe('rapportscript.pdf');
    expect(cleanOriginalName('a\u0000b\nc.png')).toBe('abc.png');
    expect(cleanOriginalName('x'.repeat(300))).toHaveLength(200);
    expect(cleanOriginalName('   ')).toBeNull();
    expect(cleanOriginalName(undefined)).toBeNull();
  });

  it('lit la dernière extension en minuscules', () => {
    expect(extensionOf('Rapport.PDF')).toBe('pdf');
    expect(extensionOf('image.png.svg')).toBe('svg');
    expect(extensionOf('sans-extension')).toBe('');
  });
});
