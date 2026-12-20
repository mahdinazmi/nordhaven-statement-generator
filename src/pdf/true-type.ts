/** Reads the two things needed from a TrueType file: character to glyph, and glyph advance. */
export class TrueTypeProgram {
  private readonly unitsPerEm: number;
  private readonly metricCount: number;
  private readonly metrics: number;
  private readonly cmap: number;

  constructor(private readonly data: Buffer) {
    const tables = new Map<string, number>();
    for (let index = 0; index < data.readUInt16BE(4); index++) {
      const record = 12 + index * 16;
      tables.set(data.toString("latin1", record, record + 4), data.readUInt32BE(record + 8));
    }
    const table = (tag: string): number => {
      const offset = tables.get(tag);
      if (offset === undefined) throw new Error(`Embedded font has no ${tag} table`);
      return offset;
    };
    this.unitsPerEm = data.readUInt16BE(table("head") + 18);
    this.metricCount = data.readUInt16BE(table("hhea") + 34);
    this.metrics = table("hmtx");
    this.cmap = this.findUnicodeCmap(table("cmap"));
  }

  /** Advance width in thousandths of an em. */
  advance(glyph: number): number {
    const index = Math.min(glyph, this.metricCount - 1);
    return Math.round((this.data.readUInt16BE(this.metrics + index * 4) * 1000) / this.unitsPerEm);
  }

  /** Looks the character up in the cmap format 4 segments; 0 means the font lacks it. */
  glyphId(character: string): number {
    const code = character.codePointAt(0) ?? 0;
    if (code > 0xffff) return 0;
    const { data, cmap } = this;
    // Parallel arrays follow each other: endCode, (padding), startCode, idDelta, idRangeOffset.
    const arrayLength = data.readUInt16BE(cmap + 6);
    for (let offset = 0; offset < arrayLength; offset += 2) {
      if (code > data.readUInt16BE(cmap + 14 + offset)) continue;
      const start = data.readUInt16BE(cmap + 16 + arrayLength + offset);
      if (code < start) return 0;
      const delta = data.readUInt16BE(cmap + 16 + arrayLength * 2 + offset);
      const rangeAt = cmap + 16 + arrayLength * 3 + offset;
      const range = data.readUInt16BE(rangeAt);
      if (range === 0) return (code + delta) & 0xffff;
      const glyph = data.readUInt16BE(rangeAt + range + (code - start) * 2);
      return glyph === 0 ? 0 : (glyph + delta) & 0xffff;
    }
    return 0;
  }

  private findUnicodeCmap(cmap: number): number {
    const { data } = this;
    for (let index = 0; index < data.readUInt16BE(cmap + 2); index++) {
      const record = cmap + 4 + index * 8;
      const subtable = cmap + data.readUInt32BE(record + 4);
      const isWindowsUnicode =
        data.readUInt16BE(record) === 3 && data.readUInt16BE(record + 2) === 1;
      if (isWindowsUnicode && data.readUInt16BE(subtable) === 4) return subtable;
    }
    throw new Error("Embedded font has no Unicode cmap");
  }
}
