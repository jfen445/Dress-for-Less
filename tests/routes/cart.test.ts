import { beforeEach, describe, expect, it, vi } from "vitest";
import { createMocks } from "node-mocks-http";
import type { NextApiRequest, NextApiResponse } from "next";
import { resetDb, seedUser } from "../fakes/db";

vi.mock("../../lib/db/db", () => ({ dbConnect: vi.fn(async () => undefined) }));
vi.mock("../../lib/db/user-dao", async () => (await import("../fakes/daos")).userDao);
vi.mock("../../pages/api/auth/[...nextauth]", () => ({ authOptions: {} }));

// The cart DAO is faked here rather than in fakes/daos: what's under test is
// what the route decides to store and what it asks the DAO to match on.
const stored: Record<string, unknown>[] = [];
const addToCart = vi.fn(async (line: Record<string, unknown>) => {
  stored.push(line);
  return line;
});
const getCartItem = vi.fn(async (_line: Record<string, unknown>) => null as unknown);
vi.mock("../../lib/db/cart-dao", () => ({
  addToCart,
  getCartItem,
  getCart: vi.fn(async () => stored),
  removeItemFromCartForUser: vi.fn(async () => null),
}));

const getServerSession = vi.fn();
vi.mock("next-auth/next", () => ({ getServerSession }));

const handler = (await import("../../pages/api/cart")).default;

let userId: string;

async function post(cartItem: Record<string, unknown>) {
  const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
    method: "POST",
    body: { cartItem: { userId, dressId: "d1", size: "M", ...cartItem } },
  });
  await handler(req, res);
  return { status: res._getStatusCode(), body: res._getJSONData() as any };
}

beforeEach(() => {
  resetDb();
  stored.length = 0;
  addToCart.mockClear();
  getCartItem.mockClear();
  getCartItem.mockResolvedValue(null);
  const user = seedUser({ email: "customer@example.com" });
  userId = user._id;
  getServerSession.mockResolvedValue({ user: { email: user.email } });
});

describe("POST /api/cart", () => {
  it("adds a rental line as a rental", async () => {
    const { status } = await post({ dateBooked: "2027-02-10", deliveryType: "Delivery" });

    expect(status).toBe(200);
    expect(stored[0]).toMatchObject({ kind: "rental", dateBooked: "2027-02-10" });
  });

  // A purchase has no event, so the date a rental requires isn't asked for.
  it("adds a purchase line with no date", async () => {
    const { status } = await post({ kind: "sale", deliveryType: "Delivery" });

    expect(status).toBe(200);
    expect(stored[0]).toMatchObject({ kind: "sale", dressId: "d1", size: "M" });
  });

  it("refuses a purchase for pickup", async () => {
    const { status, body } = await post({ kind: "sale", deliveryType: "Pickup" });

    expect(status).toBe(404);
    expect(body.message).toBe("Purchases are delivery only");
    expect(addToCart).not.toHaveBeenCalled();
  });

  it("still refuses a rental with no date", async () => {
    const { status } = await post({ deliveryType: "Delivery" });

    expect(status).toBe(404);
    expect(addToCart).not.toHaveBeenCalled();
  });

  it("refuses a line already in the cart", async () => {
    getCartItem.mockResolvedValue({ _id: "existing" });

    const { status } = await post({ kind: "sale", deliveryType: "Delivery" });

    expect(status).toBe(404);
    expect(getCartItem).toHaveBeenCalledWith(expect.objectContaining({ kind: "sale" }));
    expect(addToCart).not.toHaveBeenCalled();
  });
});

// A guest's cart reaches their account on sign-in. A purchase line arrives
// from localStorage with an empty date, which a rental-only check would refuse,
// stranding the guest's purchase in the browser.
describe("POST /api/syncCart", () => {
  const sync = async (cart: Record<string, unknown>[]) => {
    const syncHandler = (await import("../../pages/api/syncCart")).default;
    const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
      method: "POST",
      body: { cart: cart.map((line) => ({ userId, dressId: "d1", size: "M", ...line })) },
    });
    await syncHandler(req, res);
    return res._getStatusCode();
  };

  it("brings a guest's purchase line across", async () => {
    const status = await sync([{ kind: "sale", dateBooked: "", deliveryType: "Delivery" }]);

    expect(status).toBe(200);
    expect(stored).toEqual([expect.objectContaining({ kind: "sale", dressId: "d1", size: "M" })]);
  });

  it("keeps a purchase and a rental of the same dress apart", async () => {
    await sync([
      { kind: "sale", dateBooked: "", deliveryType: "Delivery" },
      { dateBooked: "2027-02-10", deliveryType: "Pickup" },
    ]);

    expect(getCartItem).toHaveBeenCalledWith(expect.objectContaining({ kind: "sale" }));
    expect(stored).toHaveLength(2);
  });
});
