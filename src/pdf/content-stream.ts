/** One horizontal `BT … Tj ET` run. Numbers stay as source text so untouched parts round-trip. */
export interface TextRun {
  start: number;
  end: number;
  font: string;
  size: string;
  x: string;
  y: string;
  /** Operand and operator, e.g. `(van Dalen) Tj`. */
  show: string;
}

const TEXT_RUN =
  /BT \/(F\d+) ([\d.]+) Tf 1 0 0 1 ([\d.]+) ([\d.]+) Tm ((?:\((?:\\.|[^\\()])*\)|<[0-9A-F]*>) Tj) ET/g;

/** Coordinates are printed with two decimals, like the source does. */
export const coordinate = (value: number): string => value.toFixed(2);

/**
 * Edits against an immutable source: positions always refer to the original text, so text a user
 * typed can never be mistaken for a template anchor.
 */
export class ContentStream {
  readonly runs: readonly TextRun[];
  private readonly edits: { start: number; end: number; replacement: string }[] = [];

  constructor(readonly source: string) {
    this.runs = [...source.matchAll(TEXT_RUN)].map((match) => {
      const [whole, font = "", size = "", x = "", y = "", show = ""] = match;
      return { start: match.index, end: match.index + whole.length, font, size, x, y, show };
    });
  }

  /** The position of a literal that must occur exactly once. */
  locate(literal: string): number {
    const at = this.source.indexOf(literal);
    if (at < 0 || this.source.includes(literal, at + 1)) {
      throw new Error(`Template anchor must occur exactly once: ${literal}`);
    }
    return at;
  }

  findRun(show: string): TextRun {
    const [run, duplicate] = this.runs.filter((candidate) => candidate.show === show);
    if (!run || duplicate) throw new Error(`Template text must occur exactly once: ${show}`);
    return run;
  }

  replace(start: number, end: number, replacement: string): void {
    this.edits.push({ start, end, replacement });
  }

  replaceRun(run: TextRun, changes: Partial<Pick<TextRun, "x" | "y" | "show">>): void {
    const { font, size, x, y, show } = { ...run, ...changes };
    this.replace(run.start, run.end, `BT /${font} ${size} Tf 1 0 0 1 ${x} ${y} Tm ${show} ET`);
  }

  toString(): string {
    let result = "";
    let position = 0;
    for (const { start, end, replacement } of this.edits.toSorted((a, b) => a.start - b.start)) {
      if (start < position) throw new Error("Overlapping content stream edits");
      result += this.source.slice(position, start) + replacement;
      position = end;
    }
    return result + this.source.slice(position);
  }
}
