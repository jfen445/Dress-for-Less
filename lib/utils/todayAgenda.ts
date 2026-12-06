import type { Dayjs } from "dayjs";
import { Booking, BookingItem } from "../../common/types";
import { BookingStatus } from "../../common/enums/BookingStatus";
import { auckland } from "./timezone";

// A booking paired with just the items that put it on today's list — a
// multi-dress order can have one dress going out today and another next week.
export type AgendaEntry = { booking: Booking; items: BookingItem[] };

export type TodayAgenda = {
  today: string;
  overdue: AgendaEntry[];
  toPack: AgendaEntry[];
  packed: AgendaEntry[];
  progress: { packed: number; total: number };
};

// Statuses a booking can hold while its dress is still on our rail. Anything
// else (Being Returned, Washing, …) means it has already been out and back.
const AWAITING_PACK = new Set<string>([
  BookingStatus.NA,
  BookingStatus.Delayed,
  BookingStatus.Reparing,
]);

const byEventDate = (a: AgendaEntry, b: AgendaEntry) =>
  a.items[0].dateBooked.localeCompare(b.items[0].dateBooked) ||
  String(a.booking.orderNumber ?? "").localeCompare(
    String(b.booking.orderNumber ?? ""),
  );

const byDispatchDate = (a: AgendaEntry, b: AgendaEntry) =>
  a.items[0].blockedFrom.localeCompare(b.items[0].blockedFrom) ||
  byEventDate(a, b);

// What has to leave the shop today. `blockedFrom` is the dispatch day for Post
// and the earliest collection day for Pickup (tools/decisionmatrix.csv, via
// lib/utils/bookingWindow.ts), so "send today" is `blockedFrom === today`.
// Dates are naive YYYY-MM-DD strings, compared as strings.
export function buildTodayAgenda(
  bookings: Booking[],
  now: Dayjs = auckland.now(),
): TodayAgenda {
  const today = auckland.format(now);
  const agenda: TodayAgenda = {
    today,
    overdue: [],
    toPack: [],
    packed: [],
    progress: { packed: 0, total: 0 },
  };

  for (const booking of bookings) {
    // An unpaid row is a checkout hold, not an order.
    if (!booking.paymentSuccess || !booking.items?.length) continue;

    const dueToday = booking.items.filter((i) => i.blockedFrom === today);
    // Should already have gone and the event hasn't happened yet — still worth
    // sending. Once the event has passed there is nothing to rescue.
    const late = booking.items.filter(
      (i) => i.blockedFrom < today && i.dateBooked >= today,
    );
    if (!dueToday.length && !late.length) continue;

    const items = [...late, ...dueToday];
    if (booking.status === BookingStatus.Packed) {
      agenda.packed.push({ booking, items });
    } else if (AWAITING_PACK.has(booking.status ?? BookingStatus.NA)) {
      (late.length ? agenda.overdue : agenda.toPack).push({ booking, items });
    }
  }

  agenda.overdue.sort(byDispatchDate);
  agenda.toPack.sort(byEventDate);
  agenda.packed.sort(byEventDate);
  agenda.progress = {
    packed: agenda.packed.length,
    total: agenda.packed.length + agenda.overdue.length + agenda.toPack.length,
  };
  return agenda;
}

export type ReturnsAgenda = {
  today: string;
  overdue: AgendaEntry[];
  due: AgendaEntry[];
  back: AgendaEntry[];
  progress: { back: number; total: number };
};

// How far back an unreturned dress still counts as overdue. Older rows are
// most likely a status nobody updated, and would bury today's list.
export const RETURN_LOOKBACK_DAYS = 7;

// Statuses that mean the customer has handed the dress back (or posted it).
export const RETURNED_STATUSES = new Set<string>([
  BookingStatus.BeingReturned,
  BookingStatus.Returned,
  BookingStatus.Washing,
  BookingStatus.Drying,
]);

const byReturnDate = (a: AgendaEntry, b: AgendaEntry) =>
  (a.items[0].returnDate ?? "").localeCompare(b.items[0].returnDate ?? "") ||
  byEventDate(a, b);

// What should come back today, by the stored `item.returnDate`, plus anything
// due in the last RETURN_LOOKBACK_DAYS that still isn't back.
export function buildReturnsAgenda(
  bookings: Booking[],
  now: Dayjs = auckland.now(),
): ReturnsAgenda {
  const today = auckland.format(now);
  const earliest = auckland.format(now.subtract(RETURN_LOOKBACK_DAYS, "day"));
  const agenda: ReturnsAgenda = {
    today,
    overdue: [],
    due: [],
    back: [],
    progress: { back: 0, total: 0 },
  };

  for (const booking of bookings) {
    if (!booking.paymentSuccess || !booking.items?.length) continue;

    const isBack = RETURNED_STATUSES.has(booking.status ?? "");
    const dueToday = booking.items.filter((i) => i.returnDate === today);
    // A late return that has since come back is no longer anyone's job.
    const late = isBack
      ? []
      : booking.items.filter(
          (i) => !!i.returnDate && i.returnDate < today && i.returnDate >= earliest,
        );
    if (!dueToday.length && !late.length) continue;

    const items = [...late, ...dueToday];
    if (isBack) agenda.back.push({ booking, items });
    else (late.length ? agenda.overdue : agenda.due).push({ booking, items });
  }

  agenda.overdue.sort(byReturnDate);
  agenda.due.sort(byEventDate);
  agenda.back.sort(byEventDate);
  agenda.progress = {
    back: agenda.back.length,
    total: agenda.back.length + agenda.overdue.length + agenda.due.length,
  };
  return agenda;
}
