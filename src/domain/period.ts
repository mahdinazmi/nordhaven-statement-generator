const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** ISO dates, both inclusive. */
export interface Period {
  from: string;
  to: string;
}

/** "2026-09-01" becomes "01/09/2026". */
const formatDate = (iso: string): string => iso.split("-").reverse().join("/");

export const formatPeriod = (period: Period): string =>
  `${formatDate(period.from)} - ${formatDate(period.to)}`;

export const monthHeading = (period: Period): string =>
  `${MONTHS[Number(period.from.slice(5, 7)) - 1] ?? ""} ${period.from.slice(0, 4)}`;

/** Rows print dd-mm without a year, so any year the period touches may supply it. */
export function periodContains(period: Period, dayMonth: string): boolean {
  const monthDay = dayMonth.split("-").reverse().join("-");
  const lastYear = Number(period.to.slice(0, 4));
  for (let year = Number(period.from.slice(0, 4)); year <= lastYear; year++) {
    const iso = `${String(year).padStart(4, "0")}-${monthDay}`;
    if (isRealDate(iso) && iso >= period.from && iso <= period.to) return true;
  }
  return false;
}

/** Date rolls 31 September over to 1 October, so compare after a round trip. */
function isRealDate(iso: string): boolean {
  const date = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso);
}
