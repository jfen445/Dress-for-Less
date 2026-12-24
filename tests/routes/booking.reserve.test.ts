import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMocks } from "node-mocks-http";
import type { NextApiRequest, NextApiResponse } from "next";
import {
  bookingFor,
  db,
  resetDb,
  seedBooking,
  seedCoupon,
  seedDress,
  seedUser,
  type FakeBooking,
} from "../fakes/db";
import { paymentIntents, resetStripe } from "../fakes/stripe";
import { SALE_BLOCKED_UNTIL } from "../../lib/utils/bookingWindow";
import {
  claimCoupon,
  getBookingCutoffs,
  releaseCouponClaims,
  resetDaoSpies,
  resolveRuralDeliveryStatus,
} from "../fakes/daos";

// Everything that leaves the process is faked; everything that decides is real.
// couponRules, deliveryRules, bookingWindow, reservation and
// checkBookingAvailability (including outranksReservation) all run for real —
// they are what these tests are about.
vi.mock("../../lib/db/db", () => ({ dbConnect: vi.fn(async () => undefined) }));
vi.mock("../../lib/db/schema", async () => (await import("../fakes/daos")).schemaModule);
vi.mock("../../lib/db/booking-dao", async () => (await import("../fakes/daos")).bookingDao);
vi.mock("../../lib/db/coupon-dao", async () => (await import("../fakes/daos")).couponDao);
vi.mock("../../lib/db/user-dao", async () => (await import("../fakes/daos")).userDao);
vi.mock("../../lib/db/blockout-dao", async () => (await import("../fakes/daos")).blockoutDao);
vi.mock("../../sanity/sanity.query", async () => (await import("../fakes/daos")).sanityQuery);
vi.mock("../../lib/nzpost/client", async () => (await import("../fakes/daos")).nzpostClient);
vi.mock("stripe", async () => (await import("../fakes/stripe")).stripeModule);
vi.mock("../../pages/api/auth/[...nextauth]", () => ({ authOptions: {} }));

// Reconcile is stubbed here so a test can say what Stripe concluded about a
// blocking hold; its own behaviour is covered in reconcileReservation.test.ts.
const reconcileReservation = vi.fn(async (_paymentIntent: string) => "cancelled");
vi.mock("../../lib/booking/reconcileReservation", () => ({ reconcileReservation }));

const getServerSession = vi.fn();
vi.mock("next-auth/next", () => ({ getServerSession }));

const handler = (await import("../../pages/api/booking")).default;

// 9am Auckland on Mon 1 June 2026 (UTC+12), comfortably inside the cutoff for
// the event date below.
const NOW_ISO = "2026-05-31T21:00:00.000Z";
const NOW_NZ = "2026-06-01T09:00:00+12:00";
// Friday. Delivery blocks 2026-07-08 → 2026-07-15; cutoff is 2026-07-07 20:00.
const EVENT_DATE = "2026-07-10";
const DRESS_PRICE = 150;
const SHIPPING = 15;
const TOTAL_CENTS = (DRESS_PRICE + SHIPPING) * 100;

const PAYMENT_INTENT = "pi_reserve_under_test";

let dressId: string;
let userId: string;

const item = (over: Record<string, unknown> = {}) => ({
  dressId,
  size: "M",
  dateBooked: EVENT_DATE,
  deliveryType: "Delivery",
  // Deliberately a lie: the server must price from Sanity, never from this.
  price: "1",
  address: { address: "1 Queen St", nzPostDpid: "dpid-1" },
  instructions: "",
  ...over,
});

async function reserve(
  over: {
    items?: Record<string, unknown>[];
    paymentIntent?: string;
    couponIds?: string[];
    kind?: string;
  } = {},
) {
  const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
    method: "POST",
    body: {
      paymentIntent: over.paymentIntent ?? PAYMENT_INTENT,
      couponIds: over.couponIds ?? [],
      booking: {
        ...(over.kind ? { kind: over.kind } : {}),
        userId: "client-supplied-and-ignored",
        items: over.items ?? [item()],
        billingAddress: {
          address: "1 Queen St",
          suburb: "CBD",
          city: "Auckland",
          country: "NZ",
          postCode: "1010",
        },
        tracking: "",
        isShipped: false,
        isReturned: false,
        status: "In Progress",
      },
    },
  });

  await handler(req, res);

  return { status: res._getStatusCode(), body: res._getJSONData() as any };
}

// A rival reservation for the same dress/size/date, ranked relative to ours by
// reservedAt. Used to drive the post-write re-check.
const rival = (reservedAt: string): Partial<FakeBooking> => ({
  userId: "rival-customer",
  paymentIntent: "pi_rival",
  paymentSuccess: false,
  reservedAt,
  items: [
    {
      dressId,
      size: "M",
      dateBooked: EVENT_DATE,
      deliveryType: "Delivery",
      blockedFrom: "2026-07-08",
      blockedUntil: "2026-07-15",
      price: DRESS_PRICE,
    },
  ],
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(NOW_ISO));

  resetDb();
  resetDaoSpies();
  resetStripe(TOTAL_CENTS);
  reconcileReservation.mockClear();
  reconcileReservation.mockImplementation(async () => "cancelled");

  const user = seedUser({ email: "customer@example.com" });
  userId = user._id;
  dressId = seedDress({ price: String(DRESS_PRICE), m: 1 })._id;

  getServerSession.mockResolvedValue({ user: { email: user.email } });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("POST /api/booking — the reserve", () => {
  it("writes the row as an unpaid hold before anything is charged", async () => {
    const { status } = await reserve();
    expect(status).toBe(200);

    const row = bookingFor(PAYMENT_INTENT)!;
    expect(row).toBeDefined();
    // paymentSuccess false + reservedAt set is what makes this row a hold: it
    // blocks the date while the customer pays, and lapses on its own.
    expect(row.paymentSuccess).toBe(false);
    expect(row.reservedAt).toBe(NOW_ISO);
    expect(row.orderNumber).toBeUndefined();
  });

  it("takes the booking's owner from the session, not the payload", async () => {
    await reserve();

    expect(bookingFor(PAYMENT_INTENT)!.userId).toBe(userId);
  });

  it("prices from Sanity and ignores the price in the payload", async () => {
    await reserve();

    const row = bookingFor(PAYMENT_INTENT)!;
    expect(row.items[0].price).toBe(DRESS_PRICE);
    expect(row.totalPrice).toBe(DRESS_PRICE + SHIPPING);
  });

  it("derives the return date and ignores one in the payload", async () => {
    // Extended rentals are admin-only. There is no per-day price, so honouring
    // a client-supplied return date would sell a month at the one-day rate and
    // hold the dress out of sale for the whole of it.
    //
    // 2026-07-10 is a Friday, so the parcel cannot be lodged until the Monday.
    await reserve({ items: [item({ returnDate: "2026-08-10" })] });

    const row = bookingFor(PAYMENT_INTENT)!;
    expect(row.items[0].returnDate).toBe("2026-07-13");
    expect(row.items[0].blockedUntil).toBe("2026-07-15");
  });

  it("refuses an unauthenticated caller", async () => {
    getServerSession.mockResolvedValue(null);

    expect((await reserve()).status).toBe(401);
    expect(db.bookings).toHaveLength(0);
  });

  it("requires a payment intent", async () => {
    expect((await reserve({ paymentIntent: "" })).status).toBe(400);
  });
});

describe("the notice-from-today gate", () => {
  // 2026-06-02 is a Tuesday: Delivery dispatch is 5 days earlier (2026-05-28),
  // so the cutoff was 8pm on 2026-05-27 — already past at the frozen instant.
  const tooLate = () => item({ dateBooked: "2026-06-02" });

  it("rejects a date past its cutoff with its own 409", async () => {
    const { status, body } = await reserve({ items: [tooLate()] });

    expect(status).toBe(409);
    expect(body.message).toMatch(/too late to book/i);
    expect(body.body).toEqual([dressId]);
  });

  it("rejects before taking a coupon slot or writing anything", async () => {
    // The gate sits ahead of every side effect precisely so its failure needs
    // no unwinding.
    const coupon = seedCoupon({ userId, discountAmount: 20 });

    await reserve({ items: [tooLate()], couponIds: [coupon._id] });

    expect(claimCoupon).not.toHaveBeenCalled();
    expect(db.bookings).toHaveLength(0);
  });

  it("applies to Pickup items too, not just Delivery", async () => {
    // Pickup dispatches the day before, so its cutoff is later than Delivery's
    // — but it is still a cutoff, which is what once made Pickup bookable past
    // the point of no return.
    const { status } = await reserve({
      items: [item({ dateBooked: "2026-06-02", deliveryType: "Pickup" })],
    });

    expect(status).toBe(409);
  });

  it("judges every item against one instant", async () => {
    const { body } = await reserve({
      items: [item(), tooLate()],
    });

    expect(body.body).toEqual([dressId]);
    expect(db.bookings).toHaveLength(0);
  });

  it("reads admin overrides uncached, so a just-published one applies", async () => {
    await reserve();

    expect(getBookingCutoffs).toHaveBeenCalledWith({ fresh: true });
  });

  it("refuses a date an admin override has closed early", async () => {
    getBookingCutoffs.mockResolvedValue([
      { startDate: EVENT_DATE, deliveryCutoff: { date: "2026-05-30", time: "20:00" } },
    ]);

    const { status, body } = await reserve();

    expect(status).toBe(409);
    expect(body.message).toMatch(/too late to book/i);
    expect(db.bookings).toHaveLength(0);
  });

  it("reserves a date an admin override has kept open past the computed cutoff", async () => {
    getBookingCutoffs.mockResolvedValue([
      { startDate: "2026-06-02", deliveryCutoff: { date: "2026-06-01", time: "12:00" } },
    ]);

    const { status } = await reserve({ items: [tooLate()] });

    expect(status).toBe(200);
    expect(db.bookings).toHaveLength(1);
  });

  it("fails closed when the overrides can't be read, before any side effect", async () => {
    // Falling back to the computed rule would be wrong both ways: an override
    // can open a date as well as close it.
    getBookingCutoffs.mockRejectedValue(new Error("sanity down"));
    const coupon = seedCoupon({ userId, discountAmount: 20 });

    const { status, body } = await reserve({ couponIds: [coupon._id] });

    expect(status).toBe(503);
    expect(body.message).toMatch(/not been charged/i);
    expect(claimCoupon).not.toHaveBeenCalled();
    expect(db.bookings).toHaveLength(0);
  });
});

describe("coupon slots", () => {
  it("stops the checkout when a slot can't be claimed, with nothing written", async () => {
    // A one-use code already spent by someone else. The customer must be
    // stopped here, with their card untouched — this is the original bug.
    const coupon = seedCoupon({ userId, isRedeemed: true });

    const { status, body } = await reserve({ couponIds: [coupon._id] });

    expect(status).toBe(409);
    expect(body.message).toMatch(/no longer available/i);
    expect(body.message).toMatch(/not been charged/i);
    expect(db.bookings).toHaveLength(0);
  });

  it("hands back a partial claim when a later coupon in the same order fails", async () => {
    const good = seedCoupon({ userId, discountAmount: 10 });
    const spent = seedCoupon({ userId, isRedeemed: true });

    await reserve({ couponIds: [good._id, spent._id] });

    expect(releaseCouponClaims).toHaveBeenCalledWith(PAYMENT_INTENT);
    expect(good.pendingClaims ?? []).toHaveLength(0);
  });

  it("holds the claim for the length of the reservation", async () => {
    const coupon = seedCoupon({ userId, discountAmount: 10 });

    await reserve({ couponIds: [coupon._id] });

    // Claim and hold lapse together — reservationExpiry is one TTL from now.
    expect(coupon.pendingClaims).toEqual([
      {
        userId,
        paymentIntent: PAYMENT_INTENT,
        expiresAt: "2026-05-31T21:15:00.000Z",
      },
    ]);
  });

  it("records the discount against the reservation", async () => {
    const coupon = seedCoupon({ userId, discountAmount: 40, discountType: "flat" });

    await reserve({ couponIds: [coupon._id] });

    const row = bookingFor(PAYMENT_INTENT)!;
    expect(row.discountAmount).toBe(40);
    expect(row.totalPrice).toBe(DRESS_PRICE + SHIPPING - 40);
  });

  it("never persists a negative total, however large the coupon", async () => {
    // A cart-scoped flat coupon is not capped at the cart it is spent on, so
    // the total has to be floored where it is written — otherwise the row
    // carries a negative figure into every admin total that sums the column.
    const coupon = seedCoupon({
      userId,
      discountAmount: 500,
      discountType: "flat",
    });

    const freeIntent = "FREE_COUPON_over-generous";
    const { status } = await reserve({
      paymentIntent: freeIntent,
      couponIds: [coupon._id],
    });

    expect(status).toBe(200);
    expect(bookingFor(freeIntent)!.totalPrice).toBe(0);
  });

  it("refuses a free checkout whose coupons don't cover the total", async () => {
    const coupon = seedCoupon({ userId, discountAmount: 10 });

    const { status, body } = await reserve({
      paymentIntent: "FREE_COUPON_not-enough",
      couponIds: [coupon._id],
    });

    expect(status).toBe(400);
    expect(body.message).toMatch(/do not cover/i);
    expect(db.bookings).toHaveLength(0);
  });
});

describe("availability", () => {
  it("refuses when the date is already taken and nothing frees it", async () => {
    seedBooking({ ...rival("2026-05-31T20:00:00.000Z"), paymentSuccess: true });

    const { status, body } = await reserve();

    expect(status).toBe(409);
    expect(body.body).toEqual([dressId]);
    expect(db.bookings).toHaveLength(1);
  });

  it("never reaches the coupon step when the date is already gone", async () => {
    seedBooking({ ...rival("2026-05-31T20:00:00.000Z"), paymentSuccess: true });
    const coupon = seedCoupon({ userId, discountAmount: 10 });

    await reserve({ couponIds: [coupon._id] });

    expect(claimCoupon).not.toHaveBeenCalled();
  });

  it("refuses a date that is blocked out", async () => {
    db.blockouts.push({ dressId, size: "M", date: EVENT_DATE });

    expect((await reserve()).status).toBe(409);
  });

  it("reconciles the customer's own stale hold rather than blocking them", async () => {
    // Their card was declined, they are trying again, and their own ghost hold
    // is the only thing in the way.
    const own = seedBooking({
      ...rival("2026-05-31T20:00:00.000Z"),
      userId,
      paymentIntent: "pi_their_previous_attempt",
    });
    reconcileReservation.mockImplementation(async (intent: string) => {
      db.bookings = db.bookings.filter((b) => b.paymentIntent !== intent);
      return "cancelled";
    });

    const { status } = await reserve();

    expect(reconcileReservation).toHaveBeenCalledWith(own.paymentIntent);
    expect(status).toBe(200);
  });

  it("reconciles a lapsed hold that blocks it, then looks again", async () => {
    // A slot only needs freeing at the moment somebody wants it, which is
    // exactly when the reserve looks — so a stalled sweep delays cleanup
    // rather than taking dates out of sale.
    seedBooking(rival("2026-05-31T20:00:00.000Z")); // lapsed: >15 min old
    reconcileReservation.mockImplementation(async (intent: string) => {
      db.bookings = db.bookings.filter((b) => b.paymentIntent !== intent);
      return "cancelled";
    });

    const { status } = await reserve();

    expect(reconcileReservation).toHaveBeenCalledWith("pi_rival");
    expect(status).toBe(200);
  });

  it("stays blocked when a lapsed hold can't be resolved", async () => {
    // Blocking a date we could have sold is recoverable; selling one twice is
    // not. An unresolved reconcile must leave the row holding.
    seedBooking(rival("2026-05-31T20:00:00.000Z"));
    reconcileReservation.mockImplementation(async () => "unresolved");

    expect((await reserve()).status).toBe(409);
    expect(bookingFor("pi_rival")).toBeDefined();
  });

  it("leaves an unlapsed rival hold alone", async () => {
    // Inside its window the rival is still legitimately paying. Reconciling it
    // here would cancel a live payment out from under that customer.
    seedBooking(rival("2026-05-31T20:59:00.000Z"));

    expect((await reserve()).status).toBe(409);
    expect(reconcileReservation).not.toHaveBeenCalled();
  });
});

describe("the post-write re-check", () => {
  // The pre-write check and the write are not one atomic operation, so a rival
  // can land in between. These tests drop one in during the rural lookup, which
  // runs after availability has passed and before the row is written.
  const rivalLandsMidReserve = (reservedAt: string) => {
    resolveRuralDeliveryStatus.mockImplementationOnce(async () => {
      seedBooking(rival(reservedAt));
      return { isRural: false, verified: true };
    });
  };

  it("undoes its own reservation when it loses the race", async () => {
    rivalLandsMidReserve("2026-05-31T20:59:59.000Z"); // earlier: outranks us

    const { status, body } = await reserve();

    expect(status).toBe(409);
    expect(body.body).toEqual([dressId]);
    // Undoing is free precisely because nothing has been charged yet.
    expect(bookingFor(PAYMENT_INTENT)).toBeUndefined();
  });

  it("hands the coupon slot back when it undoes itself", async () => {
    const coupon = seedCoupon({ userId, discountAmount: 10 });
    rivalLandsMidReserve("2026-05-31T20:59:59.000Z");

    await reserve({ couponIds: [coupon._id] });

    expect(coupon.pendingClaims ?? []).toHaveLength(0);
  });

  it("stands its ground against a rival that does not outrank it", async () => {
    // Exactly one side of the race backs out. If both did, neither customer
    // gets the dress and the ordering would be pointless.
    rivalLandsMidReserve("2026-05-31T21:00:01.000Z"); // later: we outrank it

    const { status } = await reserve();

    expect(status).toBe(200);
    expect(bookingFor(PAYMENT_INTENT)).toBeDefined();
  });

  it("leaves the payment intent alive so the customer can retry", async () => {
    rivalLandsMidReserve("2026-05-31T20:59:59.000Z");

    await reserve();

    expect(paymentIntents.cancel).not.toHaveBeenCalled();
  });
});

describe("the Stripe amount", () => {
  it("refuses to charge more than the customer was quoted", async () => {
    resetStripe(TOTAL_CENTS - 5_000);

    const { status, body } = await reserve();

    expect(status).toBe(409);
    expect(body.message).toMatch(/total for this order has changed/i);
    expect(db.bookings).toHaveLength(0);
    expect(paymentIntents.update).not.toHaveBeenCalled();
  });

  it("lowers the amount to the server's figure without asking", async () => {
    resetStripe(TOTAL_CENTS + 5_000);

    const { status } = await reserve();

    expect(status).toBe(200);
    expect(paymentIntents.update).toHaveBeenCalledWith(PAYMENT_INTENT, {
      amount: TOTAL_CENTS,
    });
  });

  it("never touches Stripe for a free-coupon checkout", async () => {
    const coupon = seedCoupon({ userId, discountAmount: 500 });

    await reserve({
      paymentIntent: "FREE_COUPON_no-stripe",
      couponIds: [coupon._id],
    });

    expect(paymentIntents.retrieve).not.toHaveBeenCalled();
    expect(paymentIntents.update).not.toHaveBeenCalled();
  });
});

describe("rural delivery", () => {
  it("prices from NZ Post's answer, not the client's flag", async () => {
    resolveRuralDeliveryStatus.mockResolvedValue({
      isRural: true,
      verified: true,
    });
    resetStripe((DRESS_PRICE + SHIPPING + 5) * 100);

    const { status } = await reserve({
      items: [item({ address: { address: "1 Rural Rd", nzPostDpid: "dpid-1", isRuralDelivery: false } })],
    });

    expect(status).toBe(200);
    expect(bookingFor(PAYMENT_INTENT)!.totalPrice).toBe(DRESS_PRICE + SHIPPING + 5);
  });

  it("charges no shipping at all for a Pickup order", async () => {
    resetStripe(DRESS_PRICE * 100);

    const { status } = await reserve({
      items: [item({ deliveryType: "Pickup", address: null })],
    });

    expect(status).toBe(200);
    expect(bookingFor(PAYMENT_INTENT)!.totalPrice).toBe(DRESS_PRICE);
  });
});

describe("purchases", () => {
  const SALE_PRICE = 200;
  // Purchases post free.
  const SALE_SHIPPING = 0;
  const SALE_TOTAL_CENTS = (SALE_PRICE + SALE_SHIPPING) * 100;
  // Mon 1 June 2026 in Auckland: the day the sale's window opens.
  const TODAY = "2026-06-01";
  let saleDressId: string;

  // The client's event date is deliberately bogus: a purchase has none, and
  // the server must stamp today rather than believe one.
  const saleItem = (over: Record<string, unknown> = {}) =>
    item({ dressId: saleDressId, dateBooked: "2030-01-01", ...over });

  const buy = (over: Parameters<typeof reserve>[0] = {}) =>
    reserve({ kind: "sale", items: [saleItem()], ...over });

  beforeEach(() => {
    saleDressId = seedDress({
      price: String(DRESS_PRICE),
      salePrice: SALE_PRICE,
      listingType: "rentSell",
      m: 1,
      saleQuantity: { m: 1 },
    } as any)._id;
    resetStripe(SALE_TOTAL_CENTS, { email: "customer@example.com", kind: "sale" });
  });

  const paidRental = (blockedFrom: string, blockedUntil: string) =>
    seedBooking({
      paymentSuccess: true,
      reservedAt: "2026-05-01T00:00:00.000Z",
      items: [
        {
          dressId: saleDressId,
          size: "M",
          dateBooked: blockedFrom,
          deliveryType: "Delivery",
          blockedFrom,
          blockedUntil,
          price: DRESS_PRICE,
        },
      ],
    });

  it("writes an unpaid sale hold that blocks its copy for ever", async () => {
    const { status } = await buy();
    expect(status).toBe(200);

    const row = bookingFor(PAYMENT_INTENT)!;
    expect(row.kind).toBe("sale");
    expect(row.paymentSuccess).toBe(false);
    expect(row.items[0]).toMatchObject({
      dateBooked: TODAY,
      blockedFrom: TODAY,
      blockedUntil: SALE_BLOCKED_UNTIL,
      returnDate: SALE_BLOCKED_UNTIL,
    });
  });

  it("prices from the sale price, plus shipping", async () => {
    await buy();

    const row = bookingFor(PAYMENT_INTENT)!;
    expect(row.items[0].price).toBe(SALE_PRICE);
    expect(row.totalPrice).toBe(SALE_PRICE + SALE_SHIPPING);
  });

  // Quoted at the sale price alone, so a $5 surcharge would be refused as a raise.
  it("waives the rural surcharge on a purchase", async () => {
    resolveRuralDeliveryStatus.mockResolvedValueOnce({ isRural: true, verified: true });

    expect((await buy()).status).toBe(200);
    expect(resolveRuralDeliveryStatus).toHaveBeenCalled();
    expect(bookingFor(PAYMENT_INTENT)!.totalPrice).toBe(SALE_PRICE);
  });

  it("refuses coupons before taking a slot or writing anything", async () => {
    const coupon = seedCoupon({ userId, discountAmount: 10 });

    expect((await buy({ couponIds: [coupon._id] })).status).toBe(400);
    expect(claimCoupon).not.toHaveBeenCalled();
    expect(db.bookings).toHaveLength(0);
  });

  it("refuses Pickup", async () => {
    const { status } = await buy({
      items: [saleItem({ deliveryType: "Pickup", address: null })],
    });

    expect(status).toBe(400);
    expect(db.bookings).toHaveLength(0);
  });

  // Each line is checked alone, so two lines for the last copy would both pass.
  it("refuses two lines for the same dress and size", async () => {
    expect((await buy({ items: [saleItem(), saleItem()] })).status).toBe(400);
  });

  it("refuses to sell a rental-only dress", async () => {
    const { status } = await buy({ items: [saleItem({ dressId })] });

    expect(status).toBe(409);
    expect(db.bookings).toHaveLength(0);
  });

  it("refuses to rent a Sell only dress", async () => {
    const sellOnly = seedDress({ price: undefined as unknown as string, salePrice: SALE_PRICE, listingType: "sell", m: 1, saleQuantity: { m: 1 } })._id;
    resetStripe(SALE_TOTAL_CENTS); // a rental intent, so only the listing can refuse it

    const { status } = await reserve({ items: [item({ dressId: sellOnly })] });

    expect(status).toBe(409);
    expect(db.bookings).toHaveLength(0);
  });

  // Studio's "For sale" quantity. Three copies, so only the quantity can refuse.
  describe("the sale quantity", () => {
    const forSale = (m: number) =>
      db.dresses.set(saleDressId, {
        ...db.dresses.get(saleDressId)!,
        m: 3,
        saleQuantity: { m },
      } as any);

    const sale = (paymentIntent: string, reservedAt: string, paymentSuccess = true) =>
      seedBooking({
        kind: "sale",
        paymentIntent,
        paymentSuccess,
        reservedAt,
        items: [
          {
            dressId: saleDressId,
            size: "M",
            dateBooked: "2026-05-01",
            deliveryType: "Delivery",
            blockedFrom: "2026-05-01",
            blockedUntil: SALE_BLOCKED_UNTIL,
            price: SALE_PRICE,
          },
        ],
      });

    it("stops selling a size once its quantity has sold", async () => {
      forSale(1);
      sale("pi_sold", "2026-05-01T00:00:00.000Z");

      const { status, body } = await buy();

      expect(status).toBe(409);
      expect(body.body).toEqual([saleDressId]);
      expect(bookingFor(PAYMENT_INTENT)).toBeUndefined();
    });

    it("sells while some of the quantity is left", async () => {
      forSale(2);
      sale("pi_sold", "2026-05-01T00:00:00.000Z");

      expect((await buy()).status).toBe(200);
    });

    // Two buyers for the last one: whoever reserved first keeps it, and the
    // other backs out before being charged.
    const rivalBuyerLandsMidReserve = (reservedAt: string) =>
      resolveRuralDeliveryStatus.mockImplementationOnce(async () => {
        sale("pi_rival_buyer", reservedAt, false);
        return { isRural: false, verified: true };
      });

    it("backs out when an earlier buyer takes the last one mid-reserve", async () => {
      forSale(1);
      rivalBuyerLandsMidReserve("2026-05-31T20:59:59.000Z");

      expect((await buy()).status).toBe(409);
      expect(bookingFor(PAYMENT_INTENT)).toBeUndefined();
      expect(bookingFor("pi_rival_buyer")).toBeDefined();
    });

    it("keeps the last one against a later buyer", async () => {
      forSale(1);
      rivalBuyerLandsMidReserve("2026-05-31T21:00:01.000Z");

      expect((await buy()).status).toBe(200);
      expect(bookingFor(PAYMENT_INTENT)).toBeDefined();
      // The race really happened: the later buyer's hold was written.
      expect(bookingFor("pi_rival_buyer")).toBeDefined();
    });
  });

  // Switched back from Sell only with the rental price still blank: Number(null)
  // is 0, so it would rent for the shipping alone.
  it("refuses to rent a dress with no rental price", async () => {
    const noPrice = seedDress({ price: null as unknown as string, salePrice: SALE_PRICE, listingType: "rentSell", m: 1, saleQuantity: { m: 1 } } as any)._id;
    resetStripe(SALE_TOTAL_CENTS);

    const { status } = await reserve({ items: [item({ dressId: noPrice })] });

    expect(status).toBe(409);
    expect(db.bookings).toHaveLength(0);
  });

  it("is not subject to the notice-from-today gate", async () => {
    getBookingCutoffs.mockRejectedValue(new Error("sanity is down"));

    expect((await buy()).status).toBe(200);
    expect(getBookingCutoffs).not.toHaveBeenCalled();
  });

  // Q3: a copy with a future rental is not for sale.
  it("refuses when the only copy has a future rental", async () => {
    paidRental("2026-07-08", "2026-07-15");

    const { status, body } = await buy();

    expect(status).toBe(409);
    expect(body.body).toEqual([saleDressId]);
  });

  it("sells once the only copy's rentals are all in the past", async () => {
    paidRental("2026-05-01", "2026-05-08");

    expect((await buy()).status).toBe(200);
  });

  it("refuses once the copy has already been sold", async () => {
    seedBooking({
      kind: "sale",
      paymentSuccess: true,
      reservedAt: "2026-05-01T00:00:00.000Z",
      items: [
        {
          dressId: saleDressId, size: "M", dateBooked: "2026-05-01", deliveryType: "Delivery",
          blockedFrom: "2026-05-01", blockedUntil: SALE_BLOCKED_UNTIL, price: SALE_PRICE,
        },
      ],
    });

    expect((await buy()).status).toBe(409);
  });

  it("refuses when the copy is blocked out on a future date", async () => {
    db.blockouts.push({ dressId: saleDressId, size: "M", date: "2026-09-01" });

    expect((await buy()).status).toBe(409);
  });

  it("undoes itself when an earlier sale reservation lands mid-reserve", async () => {
    resolveRuralDeliveryStatus.mockImplementationOnce(async () => {
      seedBooking({
        kind: "sale",
        userId: "rival-customer",
        paymentIntent: "pi_rival",
        paymentSuccess: false,
        reservedAt: "2026-05-31T20:59:59.000Z",
        items: [
          {
            dressId: saleDressId, size: "M", dateBooked: TODAY, deliveryType: "Delivery",
            blockedFrom: TODAY, blockedUntil: SALE_BLOCKED_UNTIL, price: SALE_PRICE,
          },
        ],
      });
      return { isRural: false, verified: true };
    });

    const { status } = await buy();

    expect(status).toBe(409);
    expect(bookingFor(PAYMENT_INTENT)).toBeUndefined();
  });

  // Stored rows are upper-case and matched exactly: "m" would be judged
  // against no rows at all and then block nothing.
  it("judges a lower-case size as the upper-case one it means", async () => {
    paidRental("2026-07-08", "2026-07-15");

    const { status } = await buy({ items: [saleItem({ size: "m" })] });

    expect(status).toBe(409);
    expect(bookingFor(PAYMENT_INTENT)).toBeUndefined();
  });

  it("refuses a size that doesn't exist", async () => {
    const { status } = await buy({ items: [saleItem({ size: "XXL" })] });

    expect(status).toBe(400);
    expect(db.bookings).toHaveLength(0);
  });

  // After a declined card the customer resubmits on the same intent. Their
  // first attempt's hold is excluded by intent, so it can't block them.
  it("lets a purchase be retried on the same intent", async () => {
    expect((await buy()).status).toBe(200);

    const { status } = await buy();

    expect(status).toBe(200);
    expect(db.bookings).toHaveLength(1);
  });

  it("refuses another customer's payment intent", async () => {
    resetStripe(SALE_TOTAL_CENTS, { email: "someone-else@example.com", kind: "sale" });

    const { status } = await buy();

    expect(status).toBe(409);
    expect(db.bookings).toHaveLength(0);
    expect(paymentIntents.update).not.toHaveBeenCalled();
  });

  // The webhook routes on the intent's kind; a sale on a rental intent would
  // be confirmed down the wrong path.
  it("refuses an intent made for a rental", async () => {
    resetStripe(SALE_TOTAL_CENTS);

    const { status } = await buy();

    expect(status).toBe(400);
    expect(db.bookings).toHaveLength(0);
  });

  // A purchase's dateBooked is the day it was reserved, so matching on it
  // misses yesterday's hold on a retry after midnight.
  it("reconciles the customer's own hold from before midnight", async () => {
    // 00:02 on 2 June in Auckland; their declined attempt was at 23:58, still
    // fresh, so only the own-hold lookup can clear it.
    vi.setSystemTime(new Date("2026-06-01T12:02:00.000Z"));
    const own = seedBooking({
      userId,
      kind: "sale",
      paymentIntent: "pi_yesterdays_attempt",
      paymentSuccess: false,
      reservedAt: "2026-06-01T11:58:00.000Z",
      items: [
        {
          dressId: saleDressId,
          size: "M",
          dateBooked: TODAY,
          deliveryType: "Delivery",
          blockedFrom: TODAY,
          blockedUntil: SALE_BLOCKED_UNTIL,
          price: SALE_PRICE,
        },
      ],
    });
    reconcileReservation.mockImplementation(async (intent: string) => {
      db.bookings = db.bookings.filter((b) => b.paymentIntent !== intent);
      return "cancelled";
    });

    const { status } = await buy();

    expect(reconcileReservation).toHaveBeenCalledWith(own.paymentIntent);
    expect(status).toBe(200);
  });
});

// The rental side of the intent checks. Only the purchase side was tested, so
// narrowing the kind check to purchases would have passed every test.
describe("the reserve's intent checks, for rentals", () => {
  it("refuses a rental on an intent made for a purchase", async () => {
    resetStripe(TOTAL_CENTS, { email: "customer@example.com", kind: "sale" });

    const { status } = await reserve();

    expect(status).toBe(400);
    expect(db.bookings).toHaveLength(0);
  });

  it("refuses a rental on an intent made for a try-on", async () => {
    resetStripe(TOTAL_CENTS, { email: "customer@example.com", kind: "tryOn" });

    expect((await reserve()).status).toBe(400);
    expect(db.bookings).toHaveLength(0);
  });

  it("accepts an intent marked as a rental", async () => {
    resetStripe(TOTAL_CENTS, { email: "customer@example.com", kind: "rental" });

    expect((await reserve()).status).toBe(200);
  });

  // An intent with an empty metadata email falls back to its receipt email.
  it("knows the owner by receipt email when the metadata has none", async () => {
    paymentIntents.retrieve.mockImplementation(async (id: string) => ({
      id,
      status: "requires_payment_method",
      amount: TOTAL_CENTS,
      metadata: { email: "" },
      receipt_email: "customer@example.com",
    }));

    expect((await reserve()).status).toBe(200);
  });

  // The client turns any 401/403 into a redirect to /login, which would leave
  // the customer with no explanation; a 409 carries a message.
  it("answers an unknown intent with a message, not a server error", async () => {
    paymentIntents.retrieve.mockRejectedValue(new Error("No such payment_intent"));

    const { status, body } = await reserve();

    expect(status).toBe(409);
    expect(body.message).toMatch(/check out again/i);
    expect(db.bookings).toHaveLength(0);
  });

  it("refuses a request with no booking in it", async () => {
    const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
      method: "POST",
      body: { paymentIntent: PAYMENT_INTENT },
    });
    await handler(req, res);

    expect(res._getStatusCode()).toBe(400);
  });
});
