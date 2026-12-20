/** Everything specific to source-statement.pdf: what its text says and where its columns sit. */

/** Text as printed in the source; each value is the anchor for the field that replaces it. */
export const SOURCE_TEXT = {
  holder: "Dhr J van Dalen",
  address: ["Lindegracht 142-C", "1016 PX  Amsterdam"],
  heading: "September 2026",
  period: "01/09/2026 - 30/09/2026",
  iban: "NL42 NRDH 0521 4738 96",
  bic: "NRDHNL2A",
  statementNo: "2026 / 09",
  openingBalance: "2.500,00",
  totalIn: "3.878,50",
  totalOut: "-3.778,59",
  closingBalance: "2.599,91",
} as const;

/** The vertical line in the left margin of every page. */
export const marginText = (statementNo: string): string =>
  `NORDHAVEN BANK - REKENINGAFSCHRIFT ${statementNo}`;

export const footerText = (page: number, pages: number): string =>
  `Pagina ${String(page)} van ${String(pages)}`;

/** Where right-aligned text ends, in points. */
export const RIGHT_EDGE = { page: 547.28, amount: 455.28 } as const;

/** Space between a right-hand label such as "IBAN" and its value. */
export const LABEL_GAP = 10;

/** Widest text, in points, that stays clear of its neighbours. */
export const MAX_WIDTH = {
  leftBlock: 340,
  heading: 150,
  statementNo: 120,
  name: 285,
  detail: 443,
} as const;

/** Vertical distance between two transactions. */
export const ROW_HEIGHT = 34;

export interface PageLayout {
  /** Baseline of the first transaction. */
  firstRow: number;
  rowsPerPage: number;
  /** The rule under the table header; rows start right after it. */
  headerRule: string;
}

export const FIRST_PAGE: PageLayout = {
  firstRow: 585.89,
  rowsPerPage: 15,
  headerRule: "0.80 w 48.00 600.89 m 547.28 600.89 l S 0 0 0 RG\n",
};

export const CONTINUATION_PAGE: PageLayout = {
  firstRow: 717.89,
  rowsPerPage: 19,
  headerRule: "0.80 w 48.00 732.89 m 547.28 732.89 l S 0 0 0 RG\n",
};

/** The rule above the footer; rows end right before it. */
export const FOOTER_RULE = "0.86 0.88 0.90 RG 0.60 w 48.00 42.00 m";

/** The rule that closes every transaction; captures its height. */
export const ROW_RULE = /0\.50 w 48\.00 ([\d.]+) m 547\.28 \1 l S 0 0 0 RG\n/;
