import { reference, type PdfDocument } from "./document.js";
import { TrueTypeProgram } from "./true-type.js";

export interface PdfFont {
  /** Characters this embedded font cannot show. */
  unsupported(text: string): string[];
  /** Advance width in points. */
  width(text: string, size: number): number;
  /** The operators that paint the text, e.g. `(abc) Tj`. */
  show(text: string): string;
}

// Bytes 0x80 to 0x9F, where WinAnsi differs from Latin-1; spaces mark the undefined ones. Spelled
// out because Node 20's TextDecoder("windows-1252") wrongly decodes this range as Latin-1.
const HIGH_CONTROLS = "€ ‚ƒ„…†‡ˆ‰Š‹Œ Ž  ‘’“”•–—˜™š›œ žŸ";

const WIN_ANSI = new Map(
  Array.from({ length: 224 }, (_, index) => index + 32).flatMap((byte): [string, number][] => {
    if (byte === 0x7f) return [];
    if (byte < 0x80 || byte > 0x9f) return [[String.fromCharCode(byte), byte]];
    const character = HIGH_CONTROLS.charAt(byte - 0x80);
    return character === " " ? [] : [[character, byte]];
  }),
);

/** A simple TrueType font with /WinAnsiEncoding: one byte per character, widths in /Widths. */
export class WinAnsiFont implements PdfFont {
  private readonly widths: number[];
  private readonly firstChar: number;

  constructor(document: PdfDocument, fontNumber: number) {
    const dictionary = document.getObject(fontNumber);
    const widths = /\/Widths\s*\[([^\]]*)\]/.exec(dictionary)?.[1];
    const firstChar = /\/FirstChar (\d+)/.exec(dictionary)?.[1];
    if (!widths || !firstChar || !dictionary.includes("/WinAnsiEncoding")) {
      throw new Error(`PDF object ${String(fontNumber)} is not a WinAnsi font`);
    }
    this.widths = widths.trim().split(/\s+/).map(Number);
    this.firstChar = Number(firstChar);
  }

  unsupported(text: string): string[] {
    return Array.from(text).filter((character) => !WIN_ANSI.has(character));
  }

  width(text: string, size: number): number {
    const units = encodeWinAnsi(text).reduce(
      (sum, byte) => sum + (this.widths[byte - this.firstChar] ?? 0),
      0,
    );
    return (units * size) / 1000;
  }

  show(text: string): string {
    return `${literalString(text)} Tj`;
  }
}

function encodeWinAnsi(text: string): number[] {
  return Array.from(text).map((character) => {
    const byte = WIN_ANSI.get(character);
    if (byte === undefined) throw new Error(`Not in WinAnsi: ${character}`);
    return byte;
  });
}

/** Escapes the string delimiters, so input can never break out into drawing operators. */
export function literalString(text: string): string {
  const escaped = encodeWinAnsi(text).map((byte) => {
    const character = String.fromCharCode(byte);
    if (/[\\()]/.test(character)) return `\\${character}`;
    return byte < 127 ? character : `\\${byte.toString(8)}`;
  });
  return `(${escaped.join("")})`;
}

/** The width a viewer assumes for glyphs missing from /W when the font has no /DW. */
const DEFAULT_CID_WIDTH = 1000;

/**
 * A Type0 font with /Identity-H: strings hold two-byte glyph IDs of the embedded TrueType file.
 *
 * That file has all Latin glyphs, but /W and /ToUnicode list only those the source text used.
 * Rather than touch the font objects, `show` makes up for both inside the content stream: TJ
 * offsets correct the advance, and /ActualText keeps copy and search working.
 */
export class IdentityHFont implements PdfFont {
  private readonly declaredWidths: Map<number, number>;
  private readonly program: TrueTypeProgram;

  constructor(document: PdfDocument, fontNumber: number) {
    const dictionary = document.getObject(fontNumber);
    if (!dictionary.includes("/Identity-H")) {
      throw new Error(`PDF object ${String(fontNumber)} is not an Identity-H font`);
    }
    const descendant = document.getObject(reference(dictionary, "DescendantFonts"));
    this.declaredWidths = new Map(
      [...descendant.matchAll(/(\d+) \[ (\d+) \]/g)].map((m) => [Number(m[1]), Number(m[2])]),
    );
    const descriptor = document.getObject(reference(descendant, "FontDescriptor"));
    this.program = new TrueTypeProgram(document.getStream(reference(descriptor, "FontFile2")));
  }

  unsupported(text: string): string[] {
    return Array.from(text).filter((character) => this.program.glyphId(character) === 0);
  }

  width(text: string, size: number): number {
    const units = this.glyphs(text).reduce((sum, glyph) => sum + this.advance(glyph), 0);
    return (units * size) / 1000;
  }

  show(text: string): string {
    const glyphs = this.glyphs(text);
    if (glyphs.every((glyph) => this.declaredWidths.has(glyph))) {
      return `<${glyphs.map(hex16).join("")}> Tj`;
    }
    const parts = glyphs.map((glyph) => {
      const assumed = this.declaredWidths.get(glyph) ?? DEFAULT_CID_WIDTH;
      const surplus = assumed - this.advance(glyph);
      return surplus === 0 ? `<${hex16(glyph)}>` : `<${hex16(glyph)}> ${String(surplus)}`;
    });
    const utf16 = Array.from({ length: text.length }, (_, i) => hex16(text.charCodeAt(i))).join("");
    return `/Span << /ActualText <FEFF${utf16}> >> BDC [${parts.join(" ")}] TJ EMC`;
  }

  private glyphs(text: string): number[] {
    return Array.from(text).map((character) => this.program.glyphId(character));
  }

  private advance(glyph: number): number {
    return this.declaredWidths.get(glyph) ?? this.program.advance(glyph);
  }
}

const hex16 = (value: number): string => value.toString(16).toUpperCase().padStart(4, "0");
