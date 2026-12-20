import { readFileSync } from "node:fs";
import { createStatementGenerator } from "../../src/application/generate-statement.js";
import { templatePath } from "../../src/config.js";
import { PdfDocument } from "../../src/pdf/document.js";

export const template = readFileSync(templatePath);
export const generate = createStatementGenerator(template);

export const transactions = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    date: "01-09",
    name: `Shop ${String(index + 1)}`,
    type: "Debit card payment",
    amount: -1,
    description: "Test",
  }));

/** Decoded content streams, in page order. */
export function pageContents(pdf: Buffer): string[] {
  const document = PdfDocument.parse(pdf);
  const kids = /\/Kids \[([^\]]*)\]/.exec(document.getObject(3))?.[1] ?? "";
  return Array.from(kids.matchAll(/(\d+) 0 R/g), ([, page]) => {
    const contents = /\/Contents (\d+)/.exec(document.getObject(Number(page)))?.[1];
    return document.getStream(Number(contents)).toString("latin1");
  });
}

/** The exact bytes of every font, font descriptor and font file: objects 8 and 11 to 20. */
export function fontObjects(pdf: Buffer): Buffer[] {
  const xref = pdf.toString("latin1", pdf.lastIndexOf("\nxref"));
  const offsets = Array.from(xref.matchAll(/(\d{10}) \d{5} [nf]/g), ([, offset]) => Number(offset));
  return [8, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20].map((number) => {
    const start = offsets[number] ?? 0;
    return pdf.subarray(start, pdf.indexOf("\nendobj", start));
  });
}
