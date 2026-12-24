import { describe, expect, it, vi } from "vitest";

// checkBookingAvailability imports the Sanity client and the booking DAO at
// module scope. The Sanity client throws on construction without a projectId,
// and the DAO would pull in mongoose — neither is needed to test the ordering,
// so both are stubbed away at the same seam layer 3 uses.
vi.mock("../../../../sanity/sanity.query", () => ({ getDressPricing: vi.fn() }));
vi.mock("../../../../lib/db/booking-dao", () => ({
  getBookingAvailabilityByDress: vi.fn(),
}));

const { outranksReservation, findBlockingBookings, findSaleBlockers } =
  await import("../../../../lib/utils/checkBookingAvailability");
const { getDressPricing } = await import("../../../../sanity/sanity.query");
const { getBookingAvailabilityByDress } = await import(
  "../../../../lib/db/booking-dao"
);
const { DeliveryType } = await import("../../../../common/enums/DeliveryType");
const { SALE_BLOCKED_UNTIL } = await import("../../../../lib/utils/bookingWindow");

const candidate = { reservedAt: "2026-06-01T10:00:00.000Z", paymentIntent: "pi_200" };

describe("outranksReservation", () => {
  it("lets a confirmed booking outrank any reservation", () => {
    expect(
      outranksReservation(
        {
          size: "M",
          blockedFrom: "2026-06-01",
          blockedUntil: "2026-06-05",
          paymentSuccess: true,
          reservedAt: "2026-06-01T23:00:00.000Z",
          paymentIntent: "pi_999",
        },
        candidate,
      ),
    ).toBe(true);
  });

  it("lets a row predating the reservation scheme outrank", () => {
    // No reservedAt means it was written before holds existed; it can't be
    // ordered, so it wins by default rather than being trampled.
    expect(
      outranksReservation(
        { size: "M", blockedFrom: "2026-06-01", blockedUntil: "2026-06-05" },
        candidate,
      ),
    ).toBe(true);
  });

  it("gives precedence to the earlier reservation", () => {
    const earlier = {
      size: "M",
      blockedFrom: "2026-06-01",
      blockedUntil: "2026-06-05",
      reservedAt: "2026-06-01T09:59:59.999Z",
      paymentIntent: "pi_999",
    };

    expect(outranksReservation(earlier, candidate)).toBe(true);
  });

  it("does not give precedence to the later reservation", () => {
    const later = {
      size: "M",
      blockedFrom: "2026-06-01",
      blockedUntil: "2026-06-05",
      reservedAt: "2026-06-01T10:00:00.001Z",
      paymentIntent: "pi_000",
    };

    expect(outranksReservation(later, candidate)).toBe(false);
  });

  it("breaks an exact tie on payment intent", () => {
    const tie = (paymentIntent: string) => ({
      size: "M",
      blockedFrom: "2026-06-01",
      blockedUntil: "2026-06-05",
      reservedAt: candidate.reservedAt,
      paymentIntent,
    });

    expect(outranksReservation(tie("pi_100"), candidate)).toBe(true);
    expect(outranksReservation(tie("pi_300"), candidate)).toBe(false);
  });

  it("does not outrank itself", () => {
    // The reserve re-checks against rows including its own; it must not read
    // its own write as a competitor and back out.
    expect(
      outranksReservation(
        {
          size: "M",
          blockedFrom: "2026-06-01",
          blockedUntil: "2026-06-05",
          reservedAt: candidate.reservedAt,
          paymentIntent: candidate.paymentIntent,
        },
        candidate,
      ),
    ).toBe(false);
  });

  it("is a total order: for any two distinct reservations, exactly one wins", () => {
    // The property the whole design rests on. If both sides could conclude the
    // other outranks them, both back out and neither customer gets the dress;
    // if neither could, both proceed and the dress is sold twice.
    const reservations = [
      { reservedAt: "2026-06-01T10:00:00.000Z", paymentIntent: "pi_100" },
      { reservedAt: "2026-06-01T10:00:00.000Z", paymentIntent: "pi_200" },
      { reservedAt: "2026-06-01T10:00:00.001Z", paymentIntent: "pi_050" },
      { reservedAt: "2026-06-01T09:59:59.999Z", paymentIntent: "pi_900" },
    ];

    for (const a of reservations) {
      for (const b of reservations) {
        if (a.reservedAt === b.reservedAt && a.paymentIntent === b.paymentIntent) {
          continue;
        }

        const row = (r: typeof a) => ({
          size: "M",
          blockedFrom: "2026-06-01",
          blockedUntil: "2026-06-05",
          reservedAt: r.reservedAt,
          paymentIntent: r.paymentIntent,
        });

        expect(
          [outranksReservation(row(a), b), outranksReservation(row(b), a)].filter(
            Boolean,
          ),
        ).toHaveLength(1);
      }
    }
  });
});

describe("listing type gates", () => {
  const pricing = vi.mocked(getDressPricing);
  const rows = vi.mocked(getBookingAvailabilityByDress);

  it("refuses to rent a Sell only dress", async () => {
    pricing.mockResolvedValue({ _id: "d1", salePrice: 100, listingType: "sell", m: 3, saleQuantity: { m: 3 } });
    rows.mockResolvedValue([]);

    const check = await findBlockingBookings("d1", "M", "2027-02-10", DeliveryType.Delivery);
    expect(check.available).toBe(false);
  });

  it("refuses to sell a rental-only dress", async () => {
    pricing.mockResolvedValue({ _id: "d1", price: 50, salePrice: 100, m: 3 });
    rows.mockResolvedValue([]);

    const check = await findSaleBlockers("d1", "M", { today: "2027-01-10" });
    expect(check.available).toBe(false);
  });

  // The rental check needs no special case for sales: an open-ended window
  // overlaps every future date, so the sold copy simply counts.
  it("a sold copy blocks rentals of that size on any later date", async () => {
    pricing.mockResolvedValue({ _id: "d1", price: 50, salePrice: 100, listingType: "rentSell", m: 1, saleQuantity: { m: 1 } });
    rows.mockResolvedValue([
      { dressId: "d1", size: "M", blockedFrom: "2027-01-10", blockedUntil: SALE_BLOCKED_UNTIL, paymentSuccess: true },
    ]);

    const check = await findBlockingBookings("d1", "M", "2030-06-10", DeliveryType.Delivery);
    expect(check.available).toBe(false);
  });
});

describe("findSaleBlockers", () => {
  const pricing = vi.mocked(getDressPricing);
  const rows = vi.mocked(getBookingAvailabilityByDress);
  const sellable = { _id: "d1", price: 50, salePrice: 100, listingType: "rentSell", m: 1, saleQuantity: { m: 1 } };

  it("sells a copy with no future rentals", async () => {
    pricing.mockResolvedValue(sellable);
    rows.mockResolvedValue([
      { dressId: "d1", size: "M", blockedFrom: "2026-12-01", blockedUntil: "2027-01-05", paymentSuccess: true },
    ]);

    expect((await findSaleBlockers("d1", "M", { today: "2027-01-10" })).available).toBe(true);
  });

  it("refuses a copy with a future rental", async () => {
    pricing.mockResolvedValue(sellable);
    rows.mockResolvedValue([
      { dressId: "d1", size: "M", blockedFrom: "2027-03-01", blockedUntil: "2027-03-05", paymentSuccess: true },
    ]);

    const check = await findSaleBlockers("d1", "M", { today: "2027-01-10" });
    expect(check.available).toBe(false);
    expect(check.blocking).toHaveLength(1);
  });

  // The reserve's post-write recheck: a later unpaid reservation for the same
  // copy gives way to us rather than both backing out.
  it("with outranking, ignores a later reservation", async () => {
    pricing.mockResolvedValue(sellable);
    rows.mockResolvedValue([
      {
        dressId: "d1", size: "M", blockedFrom: "2027-01-10", blockedUntil: SALE_BLOCKED_UNTIL,
        reservedAt: "2027-01-10T10:00:00.001Z", paymentIntent: "pi_later",
      },
    ]);

    const check = await findSaleBlockers("d1", "M", {
      today: "2027-01-10",
      outranking: { reservedAt: "2027-01-10T10:00:00.000Z", paymentIntent: "pi_us" },
    });
    expect(check.available).toBe(true);
  });
});
