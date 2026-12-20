import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ValidationError } from "../../src/errors.js";
import { DEFAULT_STATEMENT } from "../../src/template/default-statement.js";
import { fontObjects, generate, pageContents, template, transactions } from "./helpers.js";

const issuesOf = (input: unknown) => {
  try {
    generate(input);
  } catch (error) {
    if (error instanceof ValidationError) return error.issues.map(({ path }) => path);
    throw error;
  }
  return [];
};

describe("fidelity", () => {
  it("returns the source byte for byte for empty and for default input", () => {
    expect(generate({}).equals(template)).toBe(true);
    expect(generate(DEFAULT_STATEMENT).equals(template)).toBe(true);
  });

  it.each([0, 15, 16, 34, 35, 49, 54, 200])(
    "keeps every font object byte-identical with %i transactions",
    (count) => {
      const pdf = generate({ transactions: transactions(count) });
      const source = fontObjects(template);
      fontObjects(pdf).forEach((object, index) => {
        expect(object.equals(source[index] ?? Buffer.alloc(0))).toBe(true);
      });
    },
  );
});

describe("editing", () => {
  it("accepts the sample input and derives the balances", () => {
    const sample: unknown = JSON.parse(readFileSync("test/fixtures/sample-input.json", "utf8"));
    const [page, ...rest] = pageContents(generate(sample));
    expect(rest).toHaveLength(0);
    for (const text of ["3.186,44", "-209,49", "5.476,95", "Pagina 1 van 1"]) {
      expect(page).toContain(`(${text})`);
    }
  });

  it("leaves nothing of the source's data behind", () => {
    const pdf = generate({
      holder: { prefix: "", firstName: "Zoë", lastName: "Smit" },
      address: ["Kade 1"],
      iban: "NL91 ABNA 0417 1643 00",
      transactions: [],
    });
    const content = pageContents(pdf).join();
    expect(content).toContain("(Zo\\353 Smit)");
    for (const old of ["Dalen", "Lindegracht", "1016 PX", "NL42", "Jumbo"]) {
      expect(content).not.toContain(old);
    }
  });

  it("right-aligns amounts of any length", () => {
    const [page] = pageContents(
      generate({ transactions: [{ ...transactions(1)[0], amount: -1234.5 }] }),
    );
    // 455.28 minus the width of "-1.234,50" at 9 pt: 3.00 + 6 x 5.004 + 2 x 2.502.
    expect(page).toContain("417.25 585.89 Tm (-1.234,50)");
  });

  it("sets new month headings from the embedded font without touching it", () => {
    const [page] = pageContents(
      generate({ period: { from: "2026-07-01", to: "2026-07-31" }, transactions: [] }),
    );
    // "July 2026": J, u, l and y are missing from the source's /W array.
    expect(page).toContain("/ActualText <FEFF004A0075006C007900200032003000320036>");
    expect(page).toContain("[<002D> 444 <0058> 389 <004F> 722 <005C> 444 <0003>");
  });
});

describe("repagination", () => {
  it.each([
    [0, 1],
    [15, 1],
    [16, 2],
    [34, 2],
    [35, 3],
    [53, 3],
    [54, 4],
  ])("puts %i transactions on %i pages", (count, expected) => {
    const pages = pageContents(generate({ transactions: transactions(count) }));
    expect(pages).toHaveLength(expected);
    pages.forEach((page, index) => {
      expect(page).toContain(`(Pagina ${String(index + 1)} van ${String(expected)})`);
    });
    expect(pages.join().match(/\(Shop \d+\)/g) ?? []).toHaveLength(count);
  });
});

describe("validation", () => {
  const [transaction] = transactions(1);

  it.each([
    ["not an object", [], [""]],
    ["misspelled field", { openingBalence: 1 }, [""]],
    ["IBAN check digits", { iban: "NL43NRDH0521473896" }, ["iban"]],
    ["reversed period", { period: { from: "2026-09-30", to: "2026-09-01" } }, ["period.to"]],
    ["wrong sign", { transactions: [{ ...transaction, amount: 5 }] }, ["transactions.0.amount"]],
    [
      "empty amount",
      { transactions: [{ ...transaction, amount: null }] },
      ["transactions.0.amount"],
    ],
    [
      "date outside period",
      { transactions: [{ ...transaction, date: "01-10" }] },
      ["transactions.0.date"],
    ],
    ["character the font lacks", { address: ["北京"] }, ["address.0"]],
    [
      "text that would overlap",
      { transactions: [{ ...transaction, name: "W".repeat(60) }] },
      ["transactions.0.name"],
    ],
  ])("reports the field for: %s", (_, input, expected) => {
    expect(issuesOf(input)).toEqual(expected);
  });
});
