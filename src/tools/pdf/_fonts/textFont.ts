import { StandardFonts, type PDFDocument, type PDFFont } from 'pdf-lib';
import unicodeFontUrl from 'pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf?url';

/** Line breaks and tabs have no glyph. The code that lays out text handles them. */
const LAYOUT_CHARACTER = /[\t\n\v\f\r\u0085\u2028\u2029]/;

export interface TextFont {
  font: PDFFont;
  /** Whether the font has a glyph for every character. pdf-lib throws or draws empty boxes for the others. */
  supports: (text: string) => boolean;
}

function textFont(font: PDFFont): TextFont {
  const characters = new Set(font.getCharacterSet());
  return {
    font,
    supports: (text) => {
      for (const character of text) if (!characters.has(character.codePointAt(0)!) && !LAYOUT_CHARACTER.test(character)) return false;
      return true;
    },
  };
}

async function loadUnicodeFont(): Promise<ArrayBuffer> {
  try {
    const response = await fetch(unicodeFontUrl);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.arrayBuffer();
  } catch (cause) {
    throw new Error('The font for this text could not be loaded. Check your connection and try again.', { cause });
  }
}

/** Helvetica, which every PDF reader has. It covers Western European text only. */
export async function embedStandardFont(pdf: PDFDocument): Promise<TextFont> {
  return textFont(await pdf.embedFont(StandardFonts.Helvetica));
}

/** Liberation Sans, with the same widths as Helvetica. It adds Cyrillic, Greek, and Central European letters. */
export async function embedUnicodeFont(pdf: PDFDocument): Promise<TextFont> {
  const [{ default: fontkit }, bytes] = await Promise.all([import('@pdf-lib/fontkit'), loadUnicodeFont()]);
  pdf.registerFontkit(fontkit);
  return textFont(await pdf.embedFont(bytes));
}
