import { z } from "zod";
import { ValidationError } from "../errors.js";
import { hasValidCheckDigits } from "./iban.js";
import { eurosToCents } from "./money.js";
import { periodContains } from "./period.js";
import { TRANSACTION_TYPES, type Statement, type TransactionType } from "./statement.js";

const MAX_EUROS = 99_999_999.99;
const MAX_TRANSACTIONS = 1000;
const MAX_PERIOD_YEARS = 10;

// Normalised so that "e" plus a combining accent becomes the single character the font has.
const text = z.string().trim().normalize();
const requiredText = text.min(1, "Required");

const euros = z
  .number("Enter an amount")
  .min(-MAX_EUROS)
  .max(MAX_EUROS)
  .transform((value, context) => {
    const cents = eurosToCents(value);
    if (cents === undefined) {
      context.addIssue({ code: "custom", message: "Use at most two decimals" });
      return z.NEVER;
    }
    return cents;
  });

const transaction = z
  .strictObject({
    date: z.string().regex(/^\d{2}-\d{2}$/, "Use dd-mm"),
    name: requiredText,
    type: z.enum(Object.keys(TRANSACTION_TYPES) as TransactionType[]),
    amount: euros,
    description: text,
    // In the sample input, but the source layout prints it nowhere.
    reference: z.string().optional(),
  })
  .superRefine(({ type, amount }, context) => {
    const direction = TRANSACTION_TYPES[type];
    const fail = (message: string) => {
      context.addIssue({ code: "custom", path: ["amount"], message });
    };
    if (amount === 0) fail("Must not be zero");
    else if (direction === "in" && amount < 0) fail(`${type} is money in: use a positive amount`);
    else if (direction === "out" && amount > 0) fail(`${type} is money out: use a negative amount`);
  });

const period = z
  .strictObject({ from: z.iso.date(), to: z.iso.date() })
  .refine(({ from, to }) => from <= to, { path: ["to"], error: "Must not be before 'from'" })
  .refine(({ from, to }) => Number(to.slice(0, 4)) - Number(from.slice(0, 4)) <= MAX_PERIOD_YEARS, {
    path: ["to"],
    error: `Period must not span more than ${String(MAX_PERIOD_YEARS)} years`,
  });

const statement = z
  .strictObject({
    holder: z.strictObject({ prefix: text, firstName: text, lastName: requiredText }),
    address: z.array(text).min(1).max(2),
    period,
    heading: text.optional().transform((value) => (value === "" ? undefined : value)),
    iban: z
      .string()
      .transform((value) => value.replace(/\s/g, "").toUpperCase())
      .pipe(
        z
          .string()
          .regex(/^NL\d{2}[A-Z]{4}\d{10}$/, {
            error: "Must be a Dutch IBAN (NL, 18 characters)",
            abort: true,
          })
          .refine(hasValidCheckDigits, "Check digits are wrong"),
      ),
    bic: text
      .toUpperCase()
      .regex(/^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/, "Must be 8 or 11 characters"),
    statementNo: requiredText,
    openingBalance: euros,
    transactions: z.array(transaction).max(MAX_TRANSACTIONS),
  })
  .superRefine(({ period, transactions }, context) => {
    if (period.from > period.to) return; // Already reported; do not repeat it for every row.
    transactions.forEach(({ date }, index) => {
      if (!periodContains(period, date)) {
        context.addIssue({
          code: "custom",
          path: ["transactions", index, "date"],
          message: "Not a date inside the statement period",
        });
      }
    });
  });

/** The JSON shape accepted from users: amounts are in euros. */
export type StatementInput = z.input<typeof statement>;

export function parseStatement(input: unknown): Statement {
  const result = statement.safeParse(input);
  if (result.success) return result.data;
  throw new ValidationError(
    result.error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message })),
  );
}
