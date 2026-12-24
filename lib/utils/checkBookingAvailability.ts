import { getDressPricing } from "../../sanity/sanity.query";
import { getBookingAvailabilityByDress } from "../db/booking-dao";
import {
  isDateBlockedForEvent,
  isDateBlockedForRange,
} from "./bookingWindow";
import { DeliveryType } from "../../common/enums/DeliveryType";
import { isRentable, isSellable, saleQuotaFor } from "../dresses/listingType";
import { saleAvailability, type SaleAvailability } from "./saleAvailability";
import { auckland } from "./timezone";

// Server-side counterpart to the Calendar's disabledDays stock-count check —
// shared so the client and server can never disagree about what's bookable.
// Identifies one reservation for the purpose of ordering it against others.
export type ReservationRank = { reservedAt: string; paymentIntent: string };

export type BlockingRow = {
  dressId: string;
  size: string;
  blockedFrom: string;
  blockedUntil: string;
  bookingId?: string;
  orderNumber?: string;
  dateBooked?: string;
  returnDate?: string;
  paymentSuccess?: boolean;
  reservedAt?: string;
  paymentIntent?: string;
};

// Does this existing row take precedence over the given reservation?
//
// A confirmed booking, or one predating the reservation scheme, always wins.
// Between two unpaid reservations the earlier one wins, with the payment intent
// breaking an exact tie. The ordering is total and depends on nothing local, so
// two checkouts racing for the same date independently reach the same verdict
// about which of them should give way — without which both would back out and
// neither would get the dress.
export function outranksReservation(
  // Which dress a row is for has no bearing on the ordering, so it isn't asked
  // for: this settles precedence between two reservations, not availability.
  row: Omit<BlockingRow, "dressId">,
  candidate: ReservationRank,
): boolean {
  if (row.paymentSuccess || !row.reservedAt) return true;
  if (row.reservedAt !== candidate.reservedAt) {
    return row.reservedAt < candidate.reservedAt;
  }
  return (row.paymentIntent ?? "") < candidate.paymentIntent;
}

export type AvailabilityCheck = {
  available: boolean;
  stock: number;
  // The rows standing in the way, so a caller can say which booking conflicts
  // rather than only that something does.
  blocking: BlockingRow[];
};

export type AvailabilityOptions = {
  excludePaymentIntent?: string;
  // When supplied, only rows that outrank this reservation are counted. The
  // reserve uses it to re-check after writing, to settle a race it may have
  // lost to a checkout that started fractionally earlier.
  outranking?: ReservationRank;
  // Set by the admin edit path so a booking doesn't collide with itself.
  excludeBookingId?: string;
  // Rows that are not in the database yet — the other lines of the same admin
  // request. Without these, two overlapping lines in one submission would each
  // be checked against a world that does not contain the other, and both pass.
  alsoConsider?: BlockingRow[];
  // An admin-chosen return date. Omitted by every customer path, which lets the
  // date be derived from eventDate — passing one derived at the call site would
  // be the same thing said less safely.
  returnDate?: string;
  // Admin paths: a dress Studio no longer rents may still have bookings to
  // edit or add by hand. Stock and overlaps still apply.
  ignoreListing?: boolean;
};

// Which existing rows block a booking of `eventDate`, counted against the
// dress's stock for that size. With options.returnDate the candidate is checked
// as a range ending on that date; without it, on its derived return date.
export async function findBlockingBookings(
  dressId: string,
  size: string,
  eventDate: string,
  deliveryType: DeliveryType,
  options: AvailabilityOptions = {},
): Promise<AvailabilityCheck> {
  const {
    excludePaymentIntent,
    outranking,
    excludeBookingId,
    alsoConsider,
    returnDate,
    ignoreListing,
  } = options;

  const dress = await getDressPricing(dressId);
  if (!dress || (!ignoreListing && !isRentable(dress))) {
    return { available: false, stock: 0, blocking: [] };
  }

  const stock = Number(dress[size.toLowerCase()] ?? 0);
  if (stock <= 0) return { available: false, stock: 0, blocking: [] };

  const existingBookings = await getBookingAvailabilityByDress(
    dressId,
    excludePaymentIntent,
    excludeBookingId,
  );

  // The dress must be compared explicitly: the DAO query is already scoped to
  // one dress, but alsoConsider carries every line of the caller's request, so
  // without this a sibling line for a *different* dress blocks on size alone.
  const blocking = [...existingBookings, ...(alsoConsider ?? [])].filter(
    (booking: BlockingRow) =>
      booking.dressId === dressId &&
      booking.size === size &&
      (returnDate
        ? isDateBlockedForRange(eventDate, returnDate, deliveryType, booking)
        : isDateBlockedForEvent(eventDate, deliveryType, booking)) &&
      (!outranking || outranksReservation(booking, outranking)),
  );

  return { available: blocking.length < stock, stock, blocking };
}

export async function isBookingAvailable(
  dressId: string,
  size: string,
  eventDate: string,
  deliveryType: DeliveryType,
  excludePaymentIntent?: string,
  outranking?: ReservationRank,
  excludeBookingId?: string,
): Promise<boolean> {
  const { available } = await findBlockingBookings(
    dressId,
    size,
    eventDate,
    deliveryType,
    { excludePaymentIntent, outranking, excludeBookingId },
  );
  return available;
}

export type SaleCheckOptions = Pick<
  AvailabilityOptions,
  "excludePaymentIntent" | "outranking" | "excludeBookingId" | "alsoConsider"
> & {
  // Auckland YYYY-MM-DD the sale's window starts on. Injected for tests.
  today?: string;
  // An admin recording an offline sale may sell a dress not listed for sale.
  // Stock and future rentals still apply.
  ignoreListing?: boolean;
};

// Can one copy of this size be sold now? The rule itself is
// saleAvailability (shared with the product page); this fetches its inputs
// and applies the same exclusions and race ordering as the rental check.
export async function findSaleBlockers(
  dressId: string,
  size: string,
  options: SaleCheckOptions = {},
): Promise<SaleAvailability & { blocking: BlockingRow[] }> {
  const { excludePaymentIntent, outranking, excludeBookingId, alsoConsider } =
    options;
  const today = options.today ?? auckland.now().format("YYYY-MM-DD");

  const dress = await getDressPricing(dressId);
  if (!dress || (!options.ignoreListing && !isSellable(dress))) {
    return { available: false, stock: 0, peak: 0, sold: 0, quota: 0, blocking: [] };
  }
  const stock = Number(dress[size.toLowerCase()] ?? 0);
  // An admin recording a sale that already happened may go past the quantity.
  const quota = options.ignoreListing ? null : saleQuotaFor(dress, size);

  const existing = await getBookingAvailabilityByDress(
    dressId,
    excludePaymentIntent,
    excludeBookingId,
  );
  const blocking = [...existing, ...(alsoConsider ?? [])].filter(
    (row: BlockingRow) =>
      row.dressId === dressId &&
      row.size === size &&
      row.blockedUntil > today &&
      (!outranking || outranksReservation(row, outranking)),
  );

  return { ...saleAvailability(stock, blocking, size, today, quota), blocking };
}

export async function isSaleAvailable(
  dressId: string,
  size: string,
  options: SaleCheckOptions = {},
): Promise<boolean> {
  return (await findSaleBlockers(dressId, size, options)).available;
}
