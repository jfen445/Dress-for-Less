import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMocks } from "node-mocks-http";
import type { NextApiRequest, NextApiResponse } from "next";
import { db, resetDb, seedBooking, seedDress, seedUser } from "../fakes/db";
import { BookingSchema, getNextOrderNumber, resetDaoSpies } from "../fakes/daos";
import { SALE_BLOCKED_UNTIL } from "../../lib/utils/bookingWindow";

vi.mock("../../lib/db/db", () => ({ dbConnect: vi.fn(async () => undefined) }));
vi.mock("../../lib/db/schema", async () => (await import("../fakes/daos")).schemaModule);
vi.mock("../../lib/db/booking-dao", async () => (await import("../fakes/daos")).bookingDao);
vi.mock("../../lib/db/user-dao", async () => (await import("../fakes/daos")).userDao);
vi.mock("../../lib/db/blockout-dao", async () => (await import("../fakes/daos")).blockoutDao);
vi.mock("../../sanity/sanity.query", async () => (await import("../fakes/daos")).sanityQuery);
vi.mock("../../lib/utils/orderNumber", async () => (await import("../fakes/daos")).orderNumberModule);
vi.mock("../../pages/api/auth/[...nextauth]", () => ({ authOptions: {} }));

const getServerSession = vi.fn();
vi.mock("next-auth/next", () => ({ getServerSession }));

const handler = (await import("../../pages/api/admin/sales")).default;

// 2026-06-01 in Auckland.
const NOW_ISO = "2026-05-31T21:00:00.000Z";
const TODAY = "2026-06-01";

let dressId: string;
let adminId: string;

async function call(method: string, body: Record<string, unknown> = {}, query: Record<string, string> = {}) {
  const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
    method: method as any,
    body,
    query,
  });
  await handler(req, res);
  const raw = res._getData();
  return { status: res._getStatusCode(), body: (raw ? res._getJSONData() : undefined) as any };
}

const rentalOn = (blockedFrom: string, blockedUntil: string) =>
  seedBooking({
    paymentSuccess: true,
    paymentIntent: "ADMIN_MANUAL",
    orderNumber: 1042,
    items: [{ dressId, size: "M", dateBooked: blockedFrom, deliveryType: "Delivery", blockedFrom, blockedUntil, price: 150 }],
  });

const saleRow = (over: Record<string, unknown> = {}) =>
  seedBooking({
    kind: "sale",
    paymentSuccess: true,
    paymentIntent: "pi_sale",
    items: [{ dressId, size: "M", dateBooked: TODAY, deliveryType: "Delivery", blockedFrom: TODAY, blockedUntil: SALE_BLOCKED_UNTIL, price: 240 }],
    ...over,
  });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(NOW_ISO));
  resetDb();
  resetDaoSpies();

  adminId = seedUser({ email: "admin@example.com", role: "admin" })._id;
  seedUser({ email: "customer@example.com" });
  dressId = seedDress({ price: "150", salePrice: 240, listingType: "rentSell", m: 1 } as any)._id;
  getServerSession.mockResolvedValue({ user: { email: "admin@example.com" } });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("POST /api/admin/sales — record an offline sale", () => {
  it("writes a paid sale row that blocks the copy for ever", async () => {
    const { status } = await call("POST", { dressId, size: "M", buyerName: "Ana" });

    expect(status).toBe(201);
    const [row] = db.bookings;
    expect(row).toMatchObject({
      kind: "sale",
      paymentIntent: "ADMIN_MANUAL",
      paymentSuccess: true,
      userId: adminId,
      totalPrice: 240,
    });
    expect(row.items[0]).toMatchObject({
      dateBooked: TODAY,
      blockedFrom: TODAY,
      blockedUntil: SALE_BLOCKED_UNTIL,
      returnDate: SALE_BLOCKED_UNTIL,
      notes: "Buyer: Ana",
    });
    expect(row.orderNumber).toBeDefined();
  });

  it("uses the admin's price over the sale price", async () => {
    await call("POST", { dressId, size: "M", price: 180 });

    expect(db.bookings[0].totalPrice).toBe(180);
  });

  it("refuses a copy that has a future rental", async () => {
    rentalOn("2026-09-28", "2026-10-07");

    const { status } = await call("POST", { dressId, size: "M" });

    expect(status).toBe(409);
    expect(db.bookings).toHaveLength(1);
  });

  // The sale already happened in person, so the "For sale" quantity is no bar;
  // the copy still has to exist.
  it("records a sale past the quantity for sale", async () => {
    db.dresses.set(dressId, { ...db.dresses.get(dressId)!, m: 3, saleQuantity: { m: 1 } } as any);
    saleRow();

    const { status } = await call("POST", { dressId, size: "M" });

    expect(status).toBe(201);
  });

  it("refuses a copy that is already sold", async () => {
    saleRow();

    const { status } = await call("POST", { dressId, size: "M" });

    expect(status).toBe(409);
  });

  // In person, a rent-only dress can still change hands.
  it("sells a dress not listed for sale when a price is given", async () => {
    const rentOnly = seedDress({ price: "150", m: 1 })._id;

    const { status } = await call("POST", { dressId: rentOnly, size: "M", price: 120 });

    expect(status).toBe(201);
  });

  it("asks for a price when the dress has none", async () => {
    const rentOnly = seedDress({ price: "150", m: 1 })._id;

    const { status } = await call("POST", { dressId: rentOnly, size: "M" });

    expect(status).toBe(400);
    expect(db.bookings).toHaveLength(0);
  });

  // Sanity projects a missing field as null, and Number(null) is 0.
  it("asks for a price when the sale price is null", async () => {
    const rentOnly = seedDress({ price: "150", m: 1, salePrice: null } as any)._id;

    const { status } = await call("POST", { dressId: rentOnly, size: "M" });

    expect(status).toBe(400);
    expect(db.bookings).toHaveLength(0);
  });

  it("judges a lower-case size as the upper-case one it means", async () => {
    rentalOn("2026-09-28", "2026-10-07");

    const { status } = await call("POST", { dressId, size: "m" });

    expect(status).toBe(409);
    expect(db.bookings).toHaveLength(1);
  });

  it("refuses a size that doesn't exist", async () => {
    expect((await call("POST", { dressId, size: "XXL" })).status).toBe(400);
  });

  // The check and the save aren't atomic. A customer hold written in between
  // has already passed its own re-check without seeing this row.
  it("backs out if a customer took the copy while it was saving", async () => {
    const save = BookingSchema.prototype.save;
    const spy = vi
      .spyOn(BookingSchema.prototype, "save")
      .mockImplementationOnce(async function (this: any) {
        seedBooking({
          kind: "sale",
          paymentIntent: "pi_customer",
          paymentSuccess: false,
          reservedAt: new Date(NOW_ISO) as any,
          items: [{ dressId, size: "M", dateBooked: TODAY, deliveryType: "Delivery", blockedFrom: TODAY, blockedUntil: SALE_BLOCKED_UNTIL, price: 240 }],
        });
        return save.call(this);
      });

    const { status } = await call("POST", { dressId, size: "M" });
    spy.mockRestore();

    expect(status).toBe(409);
    expect(db.bookings.map((b) => b.paymentIntent)).toEqual(["pi_customer"]);
  });

  it("is for admins only", async () => {
    getServerSession.mockResolvedValue({ user: { email: "customer@example.com" } });

    const { status } = await call("POST", { dressId, size: "M" });

    expect(status).toBe(403);
    expect(db.bookings).toHaveLength(0);
  });
});

describe("PATCH /api/admin/sales — ship", () => {
  it("marks a sale shipped with tracking", async () => {
    const sale = saleRow({ isShipped: false, tracking: "" });

    const { status } = await call("PATCH", { isShipped: true, tracking: " NZ123 " }, { bookingId: sale._id });

    expect(status).toBe(200);
    expect(db.bookings[0]).toMatchObject({ isShipped: true, tracking: "NZ123" });
  });

  // A repeated query param arrives as an array, which Mongoose reads as $in.
  it("refuses more than one bookingId", async () => {
    const sale = saleRow({ isShipped: false });
    const rental = rentalOn("2026-09-28", "2026-10-07");

    const { status } = await call("PATCH", { isShipped: true }, { bookingId: [sale._id, rental._id] } as any);

    expect(status).toBe(400);
  });

  it("will not touch a rental", async () => {
    const rental = rentalOn("2026-09-28", "2026-10-07");

    const { status } = await call("PATCH", { isShipped: true }, { bookingId: rental._id });

    expect(status).toBe(404);
    expect((db.bookings[0] as any).isShipped).toBeUndefined();
  });
});

describe("DELETE /api/admin/sales — cancel", () => {
  it("deletes a paid sale, returning the copy to stock", async () => {
    const sale = saleRow();

    const { status } = await call("DELETE", {}, { bookingId: sale._id });

    expect(status).toBe(200);
    expect(db.bookings).toHaveLength(0);
  });

  // Only reconcileReservation may destroy a hold whose card can still be charged.
  it("refuses an unpaid hold", async () => {
    const hold = saleRow({ paymentSuccess: false, reservedAt: new Date(NOW_ISO) });

    const { status } = await call("DELETE", {}, { bookingId: hold._id });

    expect(status).toBe(409);
    expect(db.bookings).toHaveLength(1);
  });

  it("will not delete a rental", async () => {
    const rental = rentalOn("2026-09-28", "2026-10-07");

    const { status } = await call("DELETE", {}, { bookingId: rental._id });

    expect(status).toBe(404);
    expect(db.bookings).toHaveLength(1);
  });
});

describe("POST /api/admin/sales — when the recheck can't stand behind it", () => {
  // Arranges for whatever runs after the save to see a different world.
  const afterSave = (then: () => void) => {
    const save = BookingSchema.prototype.save;
    return vi
      .spyOn(BookingSchema.prototype, "save")
      .mockImplementationOnce(async function (this: any) {
        const saved = await save.call(this);
        then();
        return saved;
      });
  };

  it("burns no order number on a sale it backs out of", async () => {
    const spy = afterSave(() =>
      seedBooking({
        kind: "sale",
        paymentIntent: "pi_customer",
        paymentSuccess: false,
        reservedAt: new Date(NOW_ISO) as any,
        items: [{ dressId, size: "M", dateBooked: TODAY, deliveryType: "Delivery", blockedFrom: TODAY, blockedUntil: SALE_BLOCKED_UNTIL, price: 240 }],
      }),
    );

    const { status } = await call("POST", { dressId, size: "M" });
    spy.mockRestore();

    expect(status).toBe(409);
    expect(getNextOrderNumber).not.toHaveBeenCalled();
  });

  // Left in place, a "failed" sale the admin then retries is recorded twice.
  it("undoes the sale if the recheck itself fails", async () => {
    const get = db.dresses.get;
    const spy = afterSave(() => {
      db.dresses.get = () => {
        throw new Error("Sanity is down");
      };
    });

    const { status } = await call("POST", { dressId, size: "M" });
    spy.mockRestore();
    db.dresses.get = get;

    expect(status).toBe(503);
    expect(db.bookings).toHaveLength(0);
  });

  // The row is always the admin's: a body userId once let a customer's order
  // history lose the sale and the Sales tab misname who recorded it.
  it("ignores a userId in the body", async () => {
    await call("POST", { dressId, size: "M", userId: "some-customer" });

    expect(db.bookings[0].userId).toBe(adminId);
  });
});

describe("PATCH /api/admin/sales — unpaid holds", () => {
  it("won't mark a sale shipped before it is paid for", async () => {
    const hold = saleRow({ paymentSuccess: false, reservedAt: new Date(NOW_ISO), isShipped: false });

    const { status } = await call("PATCH", { isShipped: true }, { bookingId: hold._id });

    expect(status).toBe(409);
    expect((db.bookings[0] as any).isShipped).toBe(false);
  });
});
