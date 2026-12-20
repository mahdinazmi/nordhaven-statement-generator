import { describe, expect, it } from "vitest";
import { ContentStream } from "../../src/pdf/content-stream.js";
import { literalString } from "../../src/pdf/fonts.js";

const SOURCE =
  "BT /F1 9 Tf 1 0 0 1 48.00 50.00 Tm (a) Tj ET\nBT /F1 9 Tf 1 0 0 1 48.00 40.00 Tm (b) Tj ET";

describe("ContentStream", () => {
  it("returns the source when nothing changes", () => {
    const stream = new ContentStream(SOURCE);
    for (const run of stream.runs) stream.replaceRun(run, {});
    expect(stream.toString()).toBe(SOURCE);
  });

  it("does not confuse inserted text with a later anchor", () => {
    const stream = new ContentStream(SOURCE);
    stream.replaceRun(stream.findRun("(a) Tj"), { show: "(b) Tj" });
    stream.replaceRun(stream.findRun("(b) Tj"), { show: "(c) Tj" });
    expect(new ContentStream(stream.toString()).runs.map((run) => run.show)).toEqual([
      "(b) Tj",
      "(c) Tj",
    ]);
  });

  it("fails loudly on a missing anchor", () => {
    expect(() => new ContentStream(SOURCE).findRun("(x) Tj")).toThrow("exactly once");
  });
});

describe("literalString", () => {
  it("escapes delimiters and non-ASCII bytes", () => {
    expect(literalString("a) Tj \\ (é€")).toBe("(a\\) Tj \\\\ \\(\\351\\200)");
  });
});
