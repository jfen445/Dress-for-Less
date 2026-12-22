import { SALE_BLOCKED_UNTIL, type BookingWindow } from "./bookingWindow";
import { isSaleRow } from "../dresses/listingType";

// Whether one copy of a size can be sold, from the dress's stock and the rows
// already booked against that size. Pure — no Sanity, no Mongo — so the
// product page and the reserve import the same rule and can't disagree.
//
// The rule (Q3 of the sales plan, which may be relaxed later — change it here
// only): a copy is sellable only if it is free on *every* date from today on,
// i.e. selling it would not collide with any rental already booked. And no
// more of a size are sold than the dress's "For sale" quantity: every sale row
// counts, unpaid holds too, so two buyers can't both take the last one.

export type SaleWindowRow = BookingWindow & { size: string; kind?: string | null };

// A sale occupies its copy from the day it is reserved, for ever.
export const saleWindow = (today: string): BookingWindow => ({
  blockedFrom: today,
  blockedUntil: SALE_BLOCKED_UNTIL,
});

// The most rows that are out at the same moment, on or after `from`. Windows
// are half-open [blockedFrom, blockedUntil) — the same convention as
// isDateBlockedForRange — so a rental ending the day the next one starts is
// one copy used twice, not two copies. A plain overlap count gets that wrong:
// every future rental overlaps an open-ended sale window.
export function peakConcurrentFrom(rows: BookingWindow[], from: string): number {
  const events: Array<[string, number]> = [];
  for (const row of rows) {
    // A booking from before windows existed: the server's findSaleBlockers
    // skips it too, so the two can't disagree about a size.
    if (!row.blockedFrom || !row.blockedUntil) continue;
    if (row.blockedUntil <= from) continue; // over before the sale starts
    const start = row.blockedFrom > from ? row.blockedFrom : from;
    if (start >= row.blockedUntil) continue;
    events.push([start, +1], [row.blockedUntil, -1]);
  }
  // Ends sort before starts on the same day, which is what half-open means.
  events.sort(([a, da], [b, db]) => (a === b ? da - db : a < b ? -1 : 1));

  let current = 0;
  let peak = 0;
  for (const [, delta] of events) {
    current += delta;
    if (current > peak) peak = current;
  }
  return peak;
}

export type SaleAvailability = {
  available: boolean;
  stock: number;
  // Copies committed at the busiest moment from today on (sold or rented).
  peak: number;
  // Sales of this size so far, against the most that may be sold (null: no
  // cap, as for an admin recording a sale that already happened).
  sold: number;
  quota: number | null;
};

export function saleAvailability(
  stock: number,
  rows: SaleWindowRow[],
  size: string,
  today: string,
  quota: number | null,
): SaleAvailability {
  const sizeRows = rows.filter((row) => row.size === size);
  const sold = sizeRows.filter(isSaleRow).length;
  if (!(stock > 0)) return { available: false, stock: 0, peak: 0, sold, quota };
  const peak = peakConcurrentFrom(sizeRows, today);
  return {
    available: peak < stock && (quota === null || sold < quota),
    stock,
    peak,
    sold,
    quota,
  };
}

// A block-out still in force on or after `today` takes its size off sale, the
// same as the reserve's checkBlockOut(dressId, size, today, SALE_BLOCKED_UNTIL).
export const isBlockedOutFrom = (
  blockOuts: { size: string; endDate: string }[],
  size: string,
  today: string,
) => blockOuts.some((b) => b.size === size && b.endDate >= today);

// Which sizes the product page offers to buy, keyed by upper-case size. A
// size not for sale at all is left out; one sold out or booked is false. The
// reserve re-checks; this only decides what's offered and greyed out.
export function buyableSizes(
  stock: Record<string, number | undefined>,
  quotas: Record<string, number>,
  rows: SaleWindowRow[],
  blockOuts: { size: string; endDate: string }[],
  today: string,
): Record<string, boolean> {
  return Object.fromEntries(
    Object.entries(stock)
      .filter(([key]) => (quotas[key.toLowerCase()] ?? 0) > 0)
      .map(([key, count]) => {
        const size = key.toUpperCase();
        const quota = quotas[key.toLowerCase()] ?? 0;
        return [
          size,
          saleAvailability(Number(count ?? 0), rows, size, today, quota).available &&
            !isBlockedOutFrom(blockOuts, size, today),
        ];
      }),
  );
}
