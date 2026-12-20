/** Money is held as an integer number of cents: 0.1 + 0.2 must not reach a bank statement. */
export type Cents = number;

/** Returns undefined when the amount has more than two decimals. */
export function eurosToCents(euros: number): Cents | undefined {
  const cents = Math.round(euros * 100);
  return Math.abs(euros * 100 - cents) < 1e-4 ? cents : undefined;
}

/** Dutch notation: 123456 becomes "1.234,56". */
export function formatCents(cents: Cents): string {
  const absolute = Math.abs(cents);
  const whole = String(Math.floor(absolute / 100)).replace(/\B(?=(\d{3})+$)/g, ".");
  const fraction = String(absolute % 100).padStart(2, "0");
  return `${cents < 0 ? "-" : ""}${whole},${fraction}`;
}
