import { CONTINUATION_PAGE, FIRST_PAGE } from "./layout.js";

/** Splits rows over pages. There is always a first page, even without transactions. */
export function paginate<T>(rows: readonly T[]): T[][] {
  const pages = [rows.slice(0, FIRST_PAGE.rowsPerPage)];
  for (let at = FIRST_PAGE.rowsPerPage; at < rows.length; at += CONTINUATION_PAGE.rowsPerPage) {
    pages.push(rows.slice(at, at + CONTINUATION_PAGE.rowsPerPage));
  }
  return pages;
}
