import { ContentStream, coordinate } from "../pdf/content-stream.js";
import type { PdfFont } from "../pdf/fonts.js";
import { RIGHT_EDGE, ROW_RULE } from "./layout.js";

/** A transaction as the strings that get printed. */
export interface Row {
  date: string;
  name: string;
  detail: string;
  amount: string;
  balance: string;
  isCredit: boolean;
}

/**
 * Prints rows by cloning the operators of a transaction in the source, so colours, sizes and rules
 * come from the document. Two prototypes are needed because credits are painted green.
 */
export class RowPrinter {
  private readonly credit: string;
  private readonly debit: string;

  /** `rows` is the source's own table body, which starts with a credit followed by a debit. */
  constructor(
    rows: string,
    /** Font of the amount columns. */
    private readonly font: PdfFont,
  ) {
    const credit = firstRow(rows);
    this.credit = credit;
    this.debit = firstRow(rows.slice(credit.length));
  }

  print(row: Row, baseline: number): string {
    const stream = new ContentStream(row.isCredit ? this.credit : this.debit);
    const [date, name, detail, amount, balance, extra] = stream.runs;
    if (!date || !name || !detail || !amount || !balance || extra) {
      throw new Error("Template transaction does not have exactly five texts");
    }
    const { font } = this;
    const moved = (y: string) => coordinate(baseline + Number(y) - Number(date.y));
    const rightAligned = (text: string, size: string, edge: number) =>
      coordinate(edge - font.width(text, Number(size)));

    stream.replaceRun(date, { y: moved(date.y), show: font.show(row.date) });
    stream.replaceRun(name, { y: moved(name.y), show: font.show(row.name) });
    stream.replaceRun(detail, { y: moved(detail.y), show: font.show(row.detail) });
    stream.replaceRun(amount, {
      x: rightAligned(row.amount, amount.size, RIGHT_EDGE.amount),
      y: moved(amount.y),
      show: font.show(row.amount),
    });
    stream.replaceRun(balance, {
      x: rightAligned(row.balance, balance.size, RIGHT_EDGE.page),
      y: moved(balance.y),
      show: font.show(row.balance),
    });

    const { index, text, y } = findRule(stream.source);
    stream.replace(index, index + text.length, text.replaceAll(y, moved(y)));
    return stream.toString();
  }
}

/** A row runs up to and including the rule that closes it. */
function firstRow(rows: string): string {
  const { index, text } = findRule(rows);
  return rows.slice(0, index + text.length);
}

function findRule(source: string): { index: number; text: string; y: string } {
  const match = ROW_RULE.exec(source);
  if (!match?.[1]) throw new Error("Template transaction has no closing rule");
  return { index: match.index, text: match[0], y: match[1] };
}
