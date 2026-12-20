import { computeBalances, type Balances } from "../domain/balances.js";
import { formatIban } from "../domain/iban.js";
import { formatCents } from "../domain/money.js";
import { formatPeriod, monthHeading } from "../domain/period.js";
import type { Statement } from "../domain/statement.js";
import { ValidationError, type ValidationIssue } from "../errors.js";
import { ContentStream, coordinate, type TextRun } from "../pdf/content-stream.js";
import { PdfDocument, reference } from "../pdf/document.js";
import { IdentityHFont, WinAnsiFont, literalString, type PdfFont } from "../pdf/fonts.js";
import {
  CONTINUATION_PAGE,
  FIRST_PAGE,
  FOOTER_RULE,
  LABEL_GAP,
  MAX_WIDTH,
  RIGHT_EDGE,
  ROW_HEIGHT,
  SOURCE_TEXT,
  footerText,
  marginText,
  type PageLayout,
} from "./layout.js";
import { paginate } from "./pagination.js";
import { RowPrinter, type Row } from "./row.js";

interface Fonts {
  regular: PdfFont;
  bold: PdfFont;
  heading: PdfFont;
}

/** Object numbers of a page and its content stream. */
interface Page {
  object: number;
  contents: number;
}

/** Applies a statement to the template. Unchanged data returns the template's exact bytes. */
export function renderStatement(template: Buffer, statement: Statement): Buffer {
  const document = PdfDocument.parse(template);
  const pageTree = reference(document.getObject(document.root), "Pages");
  const sourcePages = readPages(document, pageTree);
  const [firstPage, continuationPage] = sourcePages;
  if (!firstPage || !continuationPage) throw new Error("Template needs at least two pages");

  const fonts = readFonts(document, firstPage);
  const balances = computeBalances(
    statement.openingBalance,
    statement.transactions.map(({ amount }) => amount),
  );
  const rows = toRows(statement, balances);
  assertPrintable(statement, rows, fonts);

  const readContent = (page: Page) =>
    new ContentStream(document.getStream(page.contents).toString("latin1"));
  const firstContent = readContent(firstPage);
  const firstBody = tableBody(firstContent, FIRST_PAGE);
  const printer = new RowPrinter(
    firstContent.source.slice(firstBody.start, firstBody.end),
    fonts.regular,
  );
  // Pages beyond the template's own are cloned from this one, so read it before any edit.
  const continuationSource = readContent(continuationPage).source;

  const pages = paginate(rows);
  const pageObjects = pages.map((pageRows, index) => {
    const own = sourcePages[index];
    const content = own ? readContent(own) : new ContentStream(continuationSource);
    const layout = index === 0 ? FIRST_PAGE : CONTINUATION_PAGE;

    if (index === 0) editHeader(content, statement, balances, fonts);
    editMargin(content, statement.statementNo);

    const { start, end } = tableBody(content, layout);
    const printed = pageRows.map((row, position) =>
      printer.print(row, layout.firstRow - position * ROW_HEIGHT),
    );
    content.replace(start, end, printed.join(""));

    const sourceFooter = footerText(own ? index + 1 : 2, sourcePages.length);
    const footerRun = content.findRun(fonts.regular.show(sourceFooter));
    alignRight(content, footerRun, footerText(index + 1, pages.length), fonts.regular);

    return writePage(document, own, continuationPage, content);
  });

  for (const page of sourcePages.slice(pages.length)) {
    document.remove(page.object);
    document.remove(page.contents);
  }
  if (pages.length !== sourcePages.length) setPageTree(document, pageTree, pageObjects);
  return document.save();
}

function readPages(document: PdfDocument, pageTree: number): Page[] {
  const kids = /\/Kids \[([^\]]*)\]/.exec(document.getObject(pageTree))?.[1] ?? "";
  return [...kids.matchAll(/(\d+) 0 R/g)].map((match) => {
    const object = Number(match[1]);
    return { object, contents: reference(document.getObject(object), "Contents") };
  });
}

function setPageTree(document: PdfDocument, pageTree: number, pageObjects: number[]): void {
  const kids = pageObjects.map((number) => `${String(number)} 0 R`).join(" ");
  document.setObject(
    pageTree,
    document
      .getObject(pageTree)
      .replace(/\/Count \d+/, `/Count ${String(pageObjects.length)}`)
      .replace(/\/Kids \[[^\]]*\]/, `/Kids [ ${kids} ]`),
  );
}

function readFonts(document: PdfDocument, page: Page): Fonts {
  const resources = document.getObject(reference(document.getObject(page.object), "Resources"));
  return {
    regular: new WinAnsiFont(document, reference(resources, "F1")),
    bold: new WinAnsiFont(document, reference(resources, "F2")),
    heading: new IdentityHFont(document, reference(resources, "F3")),
  };
}

function toRows({ transactions }: Statement, { running }: Balances): Row[] {
  return transactions.map(({ date, name, type, amount, description }, index) => ({
    date,
    name,
    detail: description ? `${type} - ${description}` : type,
    amount: formatCents(amount),
    balance: formatCents(running[index] ?? 0),
    isCredit: amount > 0,
  }));
}

const headingOf = ({ heading, period }: Statement): string => heading ?? monthHeading(period);

const holderOf = ({ holder }: Statement): string =>
  [holder.prefix, holder.firstName, holder.lastName].filter(Boolean).join(" ");

/** Rejects text the embedded fonts cannot show or the layout cannot hold, naming the field. */
function assertPrintable(statement: Statement, rows: Row[], fonts: Fonts): void {
  const issues: ValidationIssue[] = [];
  const check = (path: string, text: string, font: PdfFont, size: number, maxWidth: number) => {
    const unsupported = [...new Set(font.unsupported(text))];
    if (unsupported.length > 0) {
      const list = unsupported.map((character) => JSON.stringify(character)).join(", ");
      issues.push({ path, message: `The statement's font cannot show: ${list}` });
    } else if (font.width(text, size) > maxWidth) {
      issues.push({ path, message: "Too long to fit on the statement" });
    }
  };

  check("holder", holderOf(statement), fonts.bold, 11, MAX_WIDTH.leftBlock);
  statement.address.forEach((line, index) => {
    check(`address.${String(index)}`, line, fonts.regular, 9, MAX_WIDTH.leftBlock);
  });
  check("heading", headingOf(statement), fonts.heading, 13, MAX_WIDTH.heading);
  check("statementNo", statement.statementNo, fonts.bold, 8.5, MAX_WIDTH.statementNo);
  rows.forEach((row, index) => {
    const path = `transactions.${String(index)}`;
    check(`${path}.name`, row.name, fonts.bold, 9, MAX_WIDTH.name);
    check(`${path}.description`, row.detail, fonts.regular, 8.5, MAX_WIDTH.detail);
  });
  if (issues.length > 0) throw new ValidationError(issues);
}

function editHeader(
  content: ContentStream,
  statement: Statement,
  balances: Balances,
  { regular, bold, heading }: Fonts,
): void {
  const replaceText = (from: string, to: string, font: PdfFont) => {
    content.replaceRun(content.findRun(font.show(from)), { show: font.show(to) });
  };
  /** The value ends on the page edge and its label sits in front of it, so both move. */
  const replaceLabelled = (label: string, from: string, to: string) => {
    const valueLeft = alignRight(content, content.findRun(bold.show(from)), to, bold);
    const labelRun = content.findRun(regular.show(label));
    const labelWidth = regular.width(label, Number(labelRun.size));
    content.replaceRun(labelRun, { x: coordinate(valueLeft - LABEL_GAP - labelWidth) });
  };

  replaceText(SOURCE_TEXT.holder, holderOf(statement), bold);
  SOURCE_TEXT.address.forEach((line, index) => {
    replaceText(line, statement.address[index] ?? "", regular);
  });
  const headingRun = content.findRun(heading.show(SOURCE_TEXT.heading));
  alignRight(content, headingRun, headingOf(statement), heading);

  replaceLabelled("Periode", SOURCE_TEXT.period, formatPeriod(statement.period));
  replaceLabelled("IBAN", SOURCE_TEXT.iban, formatIban(statement.iban));
  replaceLabelled("BIC", SOURCE_TEXT.bic, statement.bic);
  replaceLabelled("Afschrift", SOURCE_TEXT.statementNo, statement.statementNo);

  replaceText(SOURCE_TEXT.openingBalance, formatCents(statement.openingBalance), bold);
  replaceText(SOURCE_TEXT.totalIn, formatCents(balances.totalIn), bold);
  replaceText(SOURCE_TEXT.totalOut, formatCents(balances.totalOut), bold);
  replaceText(SOURCE_TEXT.closingBalance, formatCents(balances.closing), bold);
}

function editMargin(content: ContentStream, statementNo: string): void {
  const from = literalString(marginText(SOURCE_TEXT.statementNo));
  const start = content.locate(from);
  content.replace(start, start + from.length, literalString(marginText(statementNo)));
}

/** Replaces a run so that it ends on the page's right edge; returns its new left edge. */
function alignRight(content: ContentStream, run: TextRun, text: string, font: PdfFont): number {
  const left = RIGHT_EDGE.page - font.width(text, Number(run.size));
  content.replaceRun(run, { x: coordinate(left), show: font.show(text) });
  return left;
}

function tableBody(content: ContentStream, layout: PageLayout): { start: number; end: number } {
  return {
    start: content.locate(layout.headerRule) + layout.headerRule.length,
    end: content.locate(FOOTER_RULE),
  };
}

/** Writes content to its own page, or to a clone of the continuation page when there is none. */
function writePage(
  document: PdfDocument,
  own: Page | undefined,
  continuation: Page,
  content: ContentStream,
): number {
  const edited = content.toString();
  const bytes = Buffer.from(edited, "latin1");
  if (own) {
    if (edited !== content.source) document.setStream(own.contents, bytes);
    return own.object;
  }
  const page: Page = { object: document.allocate(), contents: document.allocate() };
  document.setObject(
    page.object,
    document
      .getObject(continuation.object)
      .replace(/\/Contents \d+ 0 R/, `/Contents ${String(page.contents)} 0 R`),
  );
  document.setStream(page.contents, bytes);
  return page.object;
}
