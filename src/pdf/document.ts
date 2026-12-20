import { createHash } from "node:crypto";
import { deflateSync, inflateSync } from "node:zlib";

const toBytes = (text: string): Buffer => Buffer.from(text, "latin1");

/**
 * A PDF held as untouched byte ranges, one per indirect object.
 *
 * Only objects that are explicitly replaced are ever re-serialised. Everything else, fonts
 * included, is copied verbatim on save; just its offset in the xref table changes.
 *
 * Supports what the template uses: one classic xref table, no object streams, no encryption.
 */
export class PdfDocument {
  private readonly changed = new Map<number, Buffer>();
  private readonly removed = new Set<number>();
  private nextNumber: number;

  private constructor(
    private readonly source: Buffer,
    private readonly header: Buffer,
    /** Object number to original bytes, in file order. */
    private readonly objects: Map<number, Buffer>,
    private readonly trailer: string,
  ) {
    this.nextNumber = Math.max(...objects.keys()) + 1;
  }

  static parse(source: Buffer): PdfDocument {
    const tail = source.toString("latin1", Math.max(0, source.lastIndexOf("startxref")));
    const xrefOffset = Number(/^startxref\s+(\d+)/.exec(tail)?.[1] ?? NaN);
    const xref = Number.isNaN(xrefOffset) ? "" : source.toString("latin1", xrefOffset);
    const table = /^xref\s+0 \d+\s+([\s\S]*?)trailer\s*(<<[\s\S]*>>)\s*startxref/.exec(xref);
    if (!table?.[1] || !table[2]) throw new Error("Unsupported PDF: expected a classic xref table");

    const entries = [...table[1].matchAll(/(\d{10}) \d{5} ([nf])/g)]
      .map((entry, number) => ({ number, offset: Number(entry[1]), inUse: entry[2] === "n" }))
      .filter((entry) => entry.inUse)
      .sort((a, b) => a.offset - b.offset);
    const objects = new Map(
      entries.map(({ number, offset }, index) => [
        number,
        source.subarray(offset, entries[index + 1]?.offset ?? xrefOffset),
      ]),
    );
    return new PdfDocument(source, source.subarray(0, entries[0]?.offset), objects, table[2]);
  }

  /** Object number of the document catalog. */
  get root(): number {
    return reference(this.trailer, "Root");
  }

  /** The object's dictionary or value as text, without any stream data. */
  getObject(number: number): string {
    const bytes = this.bytesOf(number);
    const ends = [bytes.indexOf("stream\n"), bytes.indexOf("endobj")].filter((at) => at >= 0);
    return bytes.toString("latin1", bytes.indexOf("obj") + 3, Math.min(...ends)).trim();
  }

  getStream(number: number): Buffer {
    const dictionary = this.getObject(number);
    const length = /\/Length (\d+)(?! \d+ R)\b/.exec(dictionary)?.[1];
    if (length === undefined || !dictionary.includes("/Filter /FlateDecode")) {
      throw new Error(`Unsupported PDF: object ${String(number)} is not a plain Flate stream`);
    }
    const bytes = this.bytesOf(number);
    const start = bytes.indexOf("stream\n") + "stream\n".length;
    return inflateSync(bytes.subarray(start, start + Number(length)));
  }

  setObject(number: number, value: string): void {
    this.changed.set(number, toBytes(`${String(number)} 0 obj\n${value}\nendobj\n`));
  }

  setStream(number: number, content: Buffer): void {
    const data = deflateSync(content);
    const dictionary = `<< /Length ${String(data.length)} /Filter /FlateDecode >>`;
    this.changed.set(
      number,
      Buffer.concat([
        toBytes(`${String(number)} 0 obj\n${dictionary}\nstream\n`),
        data,
        toBytes("\nendstream\nendobj\n"),
      ]),
    );
  }

  /** Reserves the number of a new object; give it a value with setObject or setStream. */
  allocate(): number {
    return this.nextNumber++;
  }

  remove(number: number): void {
    this.removed.add(number);
  }

  save(): Buffer {
    if (this.changed.size === 0 && this.removed.size === 0) return Buffer.from(this.source);

    const chunks = [this.header];
    const offsets = new Map<number, number>();
    let position = this.header.length;
    for (const [number, bytes] of new Map([...this.objects, ...this.changed])) {
      if (this.removed.has(number)) continue;
      offsets.set(number, position);
      chunks.push(bytes);
      position += bytes.length;
    }

    // The first /ID names the original document, the second this revision of it.
    const hash = createHash("md5");
    for (const chunk of chunks) hash.update(chunk);
    const trailer = this.trailer
      .replace(/\/Size \d+/, `/Size ${String(this.nextNumber)}`)
      .replace(/(\/ID \[\s*<[^>]*>\s*)<[^>]*>/, `$1<${hash.digest("hex")}>`);

    const xref = this.xrefTable(offsets);
    chunks.push(toBytes(`${xref}trailer ${trailer}\nstartxref\n${String(position)}\n%%EOF\n`));
    return Buffer.concat(chunks);
  }

  private xrefTable(offsets: Map<number, number>): string {
    const numbers = Array.from({ length: this.nextNumber }, (_, number) => number);
    const free = numbers.filter((number) => !offsets.has(number));
    const entries = numbers.map((number) => {
      const offset = offsets.get(number);
      if (offset !== undefined) return `${String(offset).padStart(10, "0")} 00000 n \n`;
      // Free entries form a linked list that starts and ends at object 0.
      const next = free[free.indexOf(number) + 1] ?? 0;
      return `${String(next).padStart(10, "0")} ${number === 0 ? "65535" : "00001"} f \n`;
    });
    return `xref\n0 ${String(numbers.length)}\n${entries.join("")}`;
  }

  private bytesOf(number: number): Buffer {
    const bytes = this.changed.get(number) ?? this.objects.get(number);
    if (!bytes) throw new Error(`PDF object ${String(number)} does not exist`);
    return bytes;
  }
}

/** Reads `/Key 12 0 R`, or the first reference of `/Key [ 12 0 R ]`, from a dictionary. */
export function reference(dictionary: string, key: string): number {
  const match = new RegExp(`/${key}\\s+\\[?\\s*(\\d+) 0 R`).exec(dictionary);
  if (!match) throw new Error(`PDF dictionary has no reference /${key}`);
  return Number(match[1]);
}
