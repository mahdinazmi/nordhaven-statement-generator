import { describe, expect, it } from "vitest";
import { computeBalances } from "../../src/domain/balances.js";
import { formatIban, hasValidCheckDigits } from "../../src/domain/iban.js";
import { eurosToCents, formatCents } from "../../src/domain/money.js";
import { monthHeading, periodContains } from "../../src/domain/period.js";

describe("money", () => {
  it.each([
    [0, "0,00"],
    [-5, "-0,05"],
    [99_999, "999,99"],
    [100_000, "1.000,00"],
    [-123_456_789, "-1.234.567,89"],
  ])("formats %i cents as %s", (cents, expected) => {
    expect(formatCents(cents)).toBe(expected);
  });

  it("converts euros exactly and refuses fractions of a cent", () => {
    expect(eurosToCents(1.005)).toBeUndefined();
    expect(eurosToCents(-0.29)).toBe(-29);
    expect(eurosToCents(99_999_999.99)).toBe(9_999_999_999);
  });
});

describe("iban", () => {
  it("checks mod 97", () => {
    expect(hasValidCheckDigits("NL42NRDH0521473896")).toBe(true);
    expect(hasValidCheckDigits("NL43NRDH0521473896")).toBe(false);
  });

  it("groups by four", () => {
    expect(formatIban("NL42NRDH0521473896")).toBe("NL42 NRDH 0521 4738 96");
  });
});

describe("balances", () => {
  it("derives totals and the running balance", () => {
    expect(computeBalances(1000, [500, -2000, 1])).toEqual({
      totalIn: 501,
      totalOut: -2000,
      closing: -499,
      running: [1500, -500, -499],
    });
  });
});

describe("period", () => {
  const overNewYear = { from: "2026-12-15", to: "2027-01-14" };

  it.each([
    ["31-12", true],
    ["01-01", true],
    ["15-01", false],
    ["32-12", false],
  ])("decides whether %s falls inside a period over new year", (date, expected) => {
    expect(periodContains(overNewYear, date)).toBe(expected);
  });

  it("rejects dates that do not exist", () => {
    expect(periodContains({ from: "2026-01-01", to: "2026-12-31" }, "31-09")).toBe(false);
  });

  it("names the starting month", () => {
    expect(monthHeading(overNewYear)).toBe("December 2026");
  });
});
