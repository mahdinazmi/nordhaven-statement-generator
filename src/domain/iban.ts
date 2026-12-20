/** ISO 7064 mod 97-10: move the first four characters to the end, map A-Z to 10-35, expect 1. */
export function hasValidCheckDigits(iban: string): boolean {
  let remainder = 0;
  for (const character of iban.slice(4) + iban.slice(0, 4)) {
    for (const digit of String(parseInt(character, 36))) {
      remainder = (remainder * 10 + Number(digit)) % 97;
    }
  }
  return remainder === 1;
}

export const formatIban = (iban: string): string => iban.replace(/(.{4})(?=.)/g, "$1 ");
