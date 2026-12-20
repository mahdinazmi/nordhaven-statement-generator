import type { Cents } from "./money.js";

export interface Balances {
  totalIn: Cents;
  /** Zero or negative, as printed under "Totaal af". */
  totalOut: Cents;
  closing: Cents;
  /** Balance after each transaction, in order. */
  running: Cents[];
}

export function computeBalances(opening: Cents, amounts: readonly Cents[]): Balances {
  let totalIn = 0;
  let totalOut = 0;
  const running = amounts.map((amount) => {
    if (amount > 0) totalIn += amount;
    else totalOut += amount;
    return opening + totalIn + totalOut;
  });
  return { totalIn, totalOut, closing: opening + totalIn + totalOut, running };
}
