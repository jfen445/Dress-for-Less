import { describe, expect, it } from "vitest";
import {
  buildReturnsAgenda,
  buildTodayAgenda,
  RETURN_LOOKBACK_DAYS,
} from "../../../../lib/utils/todayAgenda";
import { auckland } from "../../../../lib/utils/timezone";
import { Booking, BookingItem } from "../../../../common/types";
import { BookingStatus } from "../../../../common/enums/BookingStatus";

// Wednesday 9th December 2026, mid-morning Auckland.
const NOW = auckland.toZone("2026-12-09T10:00:00");
const TODAY = "2026-12-09";
const YESTERDAY = "2026-12-08";
const TOMORROW = "2026-12-10";

const item = (overrides: Partial<BookingItem> = {}): BookingItem =>
  ({
    dressId: "d1",
    dateBooked: "2026-12-14",
    returnDate: "2026-12-15",
    blockedFrom: TODAY,
    blockedUntil: "2026-12-17",
    deliveryType: "Delivery",
    size: "s",
    price: 50,
    ...overrides,
  }) as BookingItem;

const booking = (
  orderNumber: string,
  items: BookingItem[],
  overrides: Partial<Booking> = {},
): Booking =>
  ({
    _id: orderNumber,
    orderNumber,
    userId: "u1",
    items,
    totalPrice: 50,
    billingAddress: {},
    tracking: "",
    isShipped: false,
    isReturned: false,
    paymentIntent: "ADMIN_MANUAL",
    paymentSuccess: true,
    status: BookingStatus.NA,
    ...overrides,
  }) as Booking;

const orders = (entries: { booking: Booking }[]) =>
  entries.map((e) => e.booking.orderNumber);

describe("buildTodayAgenda", () => {
  it("lists a booking whose dispatch day is today", () => {
    const agenda = buildTodayAgenda([booking("TODAY", [item()])], NOW);

    expect(orders(agenda.toPack)).toEqual(["TODAY"]);
    expect(agenda.progress).toEqual({ packed: 0, total: 1 });
  });

  it("ignores dispatch days after today", () => {
    const agenda = buildTodayAgenda(
      [booking("LATER", [item({ blockedFrom: TOMORROW })])],
      NOW,
    );

    expect(agenda.toPack).toEqual([]);
    expect(agenda.progress.total).toBe(0);
  });

  it("uses the Auckland date first thing in the morning, not UTC's", () => {
    // 7am Wednesday in Auckland is still Tuesday evening in UTC.
    const earlyMorning = auckland.toZone("2026-12-09T07:00:00");
    const agenda = buildTodayAgenda([booking("EARLY", [item()])], earlyMorning);

    expect(agenda.today).toBe(TODAY);
    expect(orders(agenda.toPack)).toEqual(["EARLY"]);
  });

  it("puts a packed booking in the packed list and counts it as done", () => {
    const agenda = buildTodayAgenda(
      [
        booking("DONE", [item()], { status: BookingStatus.Packed }),
        booking("TODO", [item()]),
      ],
      NOW,
    );

    expect(orders(agenda.packed)).toEqual(["DONE"]);
    expect(orders(agenda.toPack)).toEqual(["TODO"]);
    expect(agenda.progress).toEqual({ packed: 1, total: 2 });
  });

  it("flags a missed dispatch as overdue while the event is still ahead", () => {
    const agenda = buildTodayAgenda(
      [
        booking("LATE", [item({ blockedFrom: YESTERDAY, dateBooked: TOMORROW })]),
        // Event is today: collection on the day is still possible.
        booking("EVENT-TODAY", [item({ blockedFrom: YESTERDAY, dateBooked: TODAY })]),
        booking("GONE", [item({ blockedFrom: "2026-12-01", dateBooked: YESTERDAY })]),
      ],
      NOW,
    );

    // Same missed day, so the more urgent event comes first.
    expect(orders(agenda.overdue)).toEqual(["EVENT-TODAY", "LATE"]);
    expect(agenda.toPack).toEqual([]);
  });

  it("keeps a packed overdue booking in the packed list rather than dropping it", () => {
    const agenda = buildTodayAgenda(
      [
        booking("LATE", [item({ blockedFrom: YESTERDAY, dateBooked: TOMORROW })], {
          status: BookingStatus.Packed,
        }),
      ],
      NOW,
    );

    expect(orders(agenda.packed)).toEqual(["LATE"]);
    expect(agenda.overdue).toEqual([]);
    expect(agenda.progress).toEqual({ packed: 1, total: 1 });
  });

  it("leaves out bookings whose dress has already been out and back", () => {
    const agenda = buildTodayAgenda(
      [
        booking("WASHING", [item({ blockedFrom: YESTERDAY, dateBooked: TOMORROW })], {
          status: BookingStatus.Washing,
        }),
      ],
      NOW,
    );

    expect(agenda.progress.total).toBe(0);
  });

  it("still counts Delayed and Repairing bookings as needing packing", () => {
    const agenda = buildTodayAgenda(
      [
        booking("DELAYED", [item()], { status: BookingStatus.Delayed }),
        booking("REPAIR", [item()], { status: BookingStatus.Reparing }),
      ],
      NOW,
    );

    expect(orders(agenda.toPack)).toEqual(["DELAYED", "REPAIR"]);
  });

  it("shows only the dresses of a multi-item order that go today", () => {
    const agenda = buildTodayAgenda(
      [
        booking("MULTI", [
          item({ dressId: "today" }),
          item({ dressId: "later", blockedFrom: "2026-12-20" }),
        ]),
      ],
      NOW,
    );

    expect(agenda.toPack[0].items.map((i) => i.dressId)).toEqual(["today"]);
  });

  it("skips unpaid checkout holds", () => {
    const agenda = buildTodayAgenda(
      [booking("HOLD", [item()], { paymentSuccess: false })],
      NOW,
    );

    expect(agenda.progress.total).toBe(0);
  });

  it("sorts today's orders by event date", () => {
    const agenda = buildTodayAgenda(
      [
        booking("SAT", [item({ dateBooked: "2026-12-12" })]),
        booking("FRI", [item({ dateBooked: "2026-12-11" })]),
      ],
      NOW,
    );

    expect(orders(agenda.toPack)).toEqual(["FRI", "SAT"]);
  });
});

describe("buildReturnsAgenda", () => {
  const back = (orderNumber: string, status: BookingStatus, returnDate = TODAY) =>
    booking(orderNumber, [item({ returnDate })], { status });

  it("lists a booking due back today that isn't back yet", () => {
    const agenda = buildReturnsAgenda(
      [back("DUE", BookingStatus.NA), back("LATER", BookingStatus.NA, TOMORROW)],
      NOW,
    );

    expect(orders(agenda.due)).toEqual(["DUE"]);
    expect(agenda.progress).toEqual({ back: 0, total: 1 });
  });

  it("counts Being Returned, Returned, Washing and Drying as back", () => {
    const agenda = buildReturnsAgenda(
      [
        back("A", BookingStatus.BeingReturned),
        back("B", BookingStatus.Returned),
        back("C", BookingStatus.Washing),
        back("D", BookingStatus.Drying),
        back("E", BookingStatus.Packed),
      ],
      NOW,
    );

    expect(orders(agenda.back)).toEqual(["A", "B", "C", "D"]);
    expect(orders(agenda.due)).toEqual(["E"]);
    expect(agenda.progress).toEqual({ back: 4, total: 5 });
  });

  it("flags late returns within the lookback, oldest first, and drops them once back", () => {
    const daysAgo = (n: number) => auckland.format(NOW.subtract(n, "day"));
    const agenda = buildReturnsAgenda(
      [
        back("ONE-DAY", BookingStatus.NA, YESTERDAY),
        back("EDGE", BookingStatus.NA, daysAgo(RETURN_LOOKBACK_DAYS)),
        back("TOO-OLD", BookingStatus.NA, daysAgo(RETURN_LOOKBACK_DAYS + 1)),
        back("CAME-BACK", BookingStatus.Washing, YESTERDAY),
      ],
      NOW,
    );

    expect(orders(agenda.overdue)).toEqual(["EDGE", "ONE-DAY"]);
    expect(agenda.back).toEqual([]);
    expect(agenda.progress).toEqual({ back: 0, total: 2 });
  });

  it("uses the Auckland date, not UTC", () => {
    // 7am Auckland on the 9th is still the 8th in UTC.
    const early = auckland.toZone("2026-12-09T07:00:00");
    const agenda = buildReturnsAgenda([back("DUE", BookingStatus.NA)], early);

    expect(orders(agenda.due)).toEqual(["DUE"]);
  });

  it("skips unpaid holds and keeps only the items due back", () => {
    const agenda = buildReturnsAgenda(
      [
        booking("HOLD", [item({ returnDate: TODAY })], { paymentSuccess: false }),
        booking("MULTI", [item({ returnDate: TODAY }), item({ returnDate: TOMORROW, dressId: "d2" })]),
      ],
      NOW,
    );

    expect(orders(agenda.due)).toEqual(["MULTI"]);
    expect(agenda.due[0].items.map((i) => i.dressId)).toEqual(["d1"]);
  });
});
