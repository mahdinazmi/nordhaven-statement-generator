import type { Cents } from "./money.js";
import type { Period } from "./period.js";

/** The sign each type allows. "either" is for transfers between the holder's own accounts. */
export const TRANSACTION_TYPES = {
  "SEPA credit transfer": "in",
  "SEPA direct debit": "out",
  "Debit card payment": "out",
  "iDEAL payment": "out",
  "Online Banking": "either",
} as const;

export type TransactionType = keyof typeof TRANSACTION_TYPES;

export interface Transaction {
  /** dd-mm, as printed. */
  date: string;
  name: string;
  type: TransactionType;
  amount: Cents;
  description: string;
}

export interface Statement {
  holder: { prefix: string; firstName: string; lastName: string };
  address: string[];
  period: Period;
  /** Month heading; derived from the period when absent. */
  heading?: string | undefined;
  iban: string;
  bic: string;
  statementNo: string;
  openingBalance: Cents;
  transactions: Transaction[];
}
