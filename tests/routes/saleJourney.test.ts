import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createMocks } from "node-mocks-http";
import type { NextApiRequest, NextApiResponse } from "next";
import { bookingFor, db, resetDb, seedDress, seedUser } from "../fakes/db";
import { resetStripe } from "../fakes/stripe";
import { resetDaoSpies } from "../fakes/daos";

// One copy, one for sale: bought through the real reserve and the real
// confirmation, then tried again by the buyer and by someone else.
vi.mock("../../lib/db/db", () => ({ dbConnect: vi.fn(async () => undefined) }));
vi.mock("../../lib/db/schema", async () => (await import("../fakes/daos")).schemaModule);
vi.mock("../../lib/db/booking-dao", async () => (await import("../fakes/daos")).bookingDao);
vi.mock("../../lib/db/coupon-dao", async () => (await import("../fakes/daos")).couponDao);
vi.mock("../../lib/db/user-dao", async () => (await import("../fakes/daos")).userDao);
vi.mock("../../lib/db/cart-dao", async () => (await import("../fakes/daos")).cartDao);
vi.mock("../../lib/db/blockout-dao", async () => (await import("../fakes/daos")).blockoutDao);
vi.mock("../../lib/utils/orderNumber", async () => (await import("../fakes/daos")).orderNumberModule);
vi.mock("../../sanity/sanity.query", async () => (await import("../fakes/daos")).sanityQuery);
vi.mock("../../lib/nzpost/client", async () => (await import("../fakes/daos")).nzpostClient);
vi.mock("resend", async () => (await import("../fakes/daos")).resendModule);
vi.mock("stripe", async () => (await import("../fakes/stripe")).stripeModule);
vi.mock("../../pages/api/auth/[...nextauth]", () => ({ authOptions: {} }));
vi.mock("@/components/Emails/OrderReceipt", () => ({ default: () => null }));

const getServerSession = vi.fn();
vi.mock("next-auth/next", () => ({ getServerSession }));

const handler = (await import("../../pages/api/booking")).default;
const { confirmReservation } = await import("../../pages/api/payment/paymentConfirm");

const BUYER = "buyer@example.com";
const OTHER = "other@example.com";
const SALE_PRICE = 200;
const SALE_TOTAL_CENTS = SALE_PRICE * 100; // postage is free
let dressId: string;

const address = { address: "1 Queen St", nzPostDpid: "dpid-1" };
const billingAddress = { address: "1 Queen St", suburb: "CBD", city: "Auckland", country: "NZ", postCode: "1010" };

// A checkout's reserve step, as `email`, on their own intent.
async function checkout(email: string, paymentIntent: string, kind: "sale" | "rental" = "sale") {
  getServerSession.mockResolvedValue({ user: { email } });
  resetStripe(kind === "sale" ? SALE_TOTAL_CENTS : (150 + 15) * 100, { email, kind });
  const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
    method: "POST",
    body: {
      paymentIntent,
      couponIds: [],
      booking: {
        ...(kind === "sale" ? { kind } : {}),
        items: [{ dressId, size: "M", dateBooked: "2026-07-10", deliveryType: "Delivery", price: "1", address, instructions: "" }],
        billingAddress,
        tracking: "",
        isShipped: false,
        isReturned: false,
        status: "In Progress",
      },
    },
  });
  await handler(req, res);
  return res._getStatusCode();
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-05-31T21:00:00.000Z"));
  resetDb();
  resetDaoSpies();
  seedUser({ email: BUYER });
  seedUser({ email: OTHER });
  dressId = seedDress({
    price: "150",
    salePrice: SALE_PRICE,
    listingType: "rentSell",
    m: 1,
    saleQuantity: { m: 1 },
  } as any)._id;
});

afterEach(() => vi.useRealTimers());

describe("once a dress is bought", () => {
  beforeEach(async () => {
    expect(await checkout(BUYER, "pi_first")).toBe(200);
    await confirmReservation("pi_first");
    expect(bookingFor("pi_first")!.paymentSuccess).toBe(true);
  });

  it("another customer can't buy it", async () => {
    expect(await checkout(OTHER, "pi_other")).toBe(409);
    expect(bookingFor("pi_other")).toBeUndefined();
  });

  it("the buyer can't buy it again", async () => {
    expect(await checkout(BUYER, "pi_again")).toBe(409);
    expect(bookingFor("pi_again")).toBeUndefined();
    // And the first purchase is untouched.
    expect(bookingFor("pi_first")!.paymentSuccess).toBe(true);
  });

  it("nobody can rent it either", async () => {
    expect(await checkout(OTHER, "pi_rent", "rental")).toBe(409);
    expect(bookingFor("pi_rent")).toBeUndefined();
  });
});

// Between reserving and paying, the unpaid row already holds the copy.
it("while the buyer is still paying, another customer can't buy it", async () => {
  expect(await checkout(BUYER, "pi_first")).toBe(200);

  expect(await checkout(OTHER, "pi_other")).toBe(409);
  expect(bookingFor("pi_other")).toBeUndefined();
  expect(db.bookings).toHaveLength(1);
});
