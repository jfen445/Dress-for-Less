import { data, expect, signedIn, test } from "./fixtures/app";
import { pickCalendarDay } from "./fixtures/calendar";
import {
  acceptTerms,
  requestedAmount,
  selectDeliveryAddress,
  summaryLine,
} from "./fixtures/checkout";

// Buying a dress, from /sale to the payment step. The money rules are proven
// at the route level (tests/routes/booking.reserve.test.ts); these prove the
// browser sends a purchase down the purchase path and nowhere else.

// "sale-" ids are for sale in the Node-level Sanity stub (sanity-intercept.cjs);
// the browser's /api/sanity/dress stub is told the same below.
const SALE_ID = "sale-dress-1";
const SALE_PRICE = 240;
// Purchases post free.
const SHIPPING = 0;
const productPage = `/dresses/products/${SALE_ID}`;

const sellable = (over: Record<string, unknown> = {}) =>
  data.dress({ _id: SALE_ID, listingType: "rentSell", salePrice: SALE_PRICE, saleQuantity: { m: 1, l: 1 }, ...over });

const localCart = (page: any) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("localCart") ?? "null"));

const listingCalls = (api: any) =>
  api.calls.filter((c: any) => c.path === "/api/sanity/listing");

test("/sale asks the listing for dresses to buy", async ({ page, api }) => {
  await page.goto("/sale");
  await expect(page.getByRole("heading", { name: "Shop Our Ex-Rental Wardrobe" })).toBeVisible();

  await page.getByRole("button", { name: "2", exact: true }).click();
  // Only the client's own read of the URL sets this; waiting on the
  // server-rendered cards would race hydration.
  await expect(
    page.getByRole("button", { name: "2", exact: true }),
  ).toHaveAttribute("aria-current", "page");

  await expect.poll(() => listingCalls(api).length).toBe(1);
  expect(listingCalls(api)[0].url.searchParams.get("kind")).toBe("sale");
  await expect(page).toHaveURL(/\/sale\?page=2/);
});

test("a guest buys a dress into the local cart, with no date", async ({
  page,
  api,
}) => {
  await page.goto(`${productPage}?mode=buy`);

  await expect(page.getByRole("button", { name: `Buy $${SALE_PRICE}` })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByLabel("Select a size").selectOption("M");
  await page.getByRole("button", { name: "Add to cart" }).click();

  await expect
    .poll(async () => (await localCart(page)) ?? [])
    .toEqual([
      {
        kind: "sale",
        dressId: SALE_ID,
        dateBooked: "",
        size: "M",
        deliveryType: "Delivery",
      },
    ]);
  expect(api.called("GET", "/api/user")).toHaveLength(0);
});

test("buying offers no calendar; renting still does", async ({ page }) => {
  await page.goto(`${productPage}?mode=buy`);
  await expect(page.getByRole("button", { name: "Pick Up (Auckland)" })).toHaveCount(0);

  await expect(page.getByText("Free postage anywhere in New Zealand, rural addresses included.")).toBeVisible();

  await page.getByRole("button", { name: "Rent $150" }).click();
  await expect(page.getByRole("button", { name: "Pick Up (Auckland)" })).toBeVisible();
});

test("a size whose only copy is booked ahead can't be bought", async ({
  page,
  api,
}) => {
  api.set("GET /api/booking", [
    data.bookingAvailability({ dressId: SALE_ID, size: "M" }),
  ]);

  await page.goto(`${productPage}?mode=buy`);

  const sizeM = page.getByRole("option", { name: "M - not available to buy" });
  await expect(sizeM).toBeDisabled();
  // L has a copy and no bookings, so it's the one offered.
  await expect(page.getByLabel("Select a size")).toHaveValue("L");
});

test("a purchase checks out on its own, without coupons, at the sale price", async ({
  page,
  api,
}) => {
  signedIn(api);
  api.setPrefix("GET /api/sanity/dress/", sellable());
  api.set("GET /api/cart", [
    data.cartItem({ _id: "cart-sale-1", kind: "sale", dressId: SALE_ID, dateBooked: undefined }),
  ]);

  await page.goto("/cart");
  await expect(page.getByText("Purchases", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Checkout" }).first().click();
  await expect(page.getByRole("heading", { name: "Order summary" })).toBeVisible();

  await expect(page.getByRole("heading", { name: "Coupons" })).toHaveCount(0);
  await expect(summaryLine(page, "Subtotal")).toHaveText(`$${SALE_PRICE}.00`);
  await expect(summaryLine(page, "Shipping")).toHaveText("Free");
  await expect(summaryLine(page, "Total")).toHaveText(`$${(SALE_PRICE + SHIPPING).toFixed(2)}`);

  // Rural, and still free: no notice, no surcharge line, nothing added.
  await selectDeliveryAddress(page, api, { isRuralDelivery: true });
  await expect(page.getByText(/surcharge/i)).toHaveCount(0);
  await expect(summaryLine(page, "Total")).toHaveText(`$${SALE_PRICE}.00`);
  await expect(page.getByRole("link", { name: "Dress for Less sale terms and conditions" })).toHaveAttribute("href", /\/policies\/sale$/);
  await acceptTerms(page, "Dress for Less Sale Terms & Conditions");
  await page.getByRole("button", { name: "Continue to payment" }).click();
  await expect(page.getByRole("heading", { name: "Payment details" })).toBeVisible();

  expect(requestedAmount(api)).toBe(SALE_PRICE * 100);
  const [intent] = api.called("POST", "/api/payment/intent");
  expect(intent.url.searchParams.get("kind")).toBe("sale");
});

// The product page is reused across a soft navigation unless keyed by dress,
// which kept the last dress's Buy mode on a dress that can only be rented.
test("moving to another dress forgets the last one's Buy mode", async ({ page }) => {
  await page.goto(`${productPage}?mode=buy`);
  await expect(page.getByRole("button", { name: `Buy $${SALE_PRICE}` })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await page.evaluate(
    (path) => (window as any).next.router.push(path),
    `/dresses/products/${data.DRESS_ID}`,
  );

  await expect(page).toHaveURL(new RegExp(`/dresses/products/${data.DRESS_ID}$`));
  // Only the rent panel offers a delivery method.
  await expect(page.getByRole("button", { name: "Pick Up (Auckland)" })).toBeVisible();
});

// Studio stopped selling the dress while the line sat in the cart. The total
// used to read $NaN; the line now says why it can't be checked out.
test("a purchase line for a dress no longer for sale blocks checkout", async ({
  page,
  api,
}) => {
  signedIn(api);
  api.setPrefix("GET /api/sanity/dress/", data.dress({ _id: SALE_ID }));
  api.set("GET /api/cart", [
    data.cartItem({ _id: "cart-sale-1", kind: "sale", dressId: SALE_ID, dateBooked: undefined }),
  ]);

  await page.goto("/cart");

  await expect(page.getByText(/No longer for sale/)).toBeVisible();
  await expect(page.getByText(/NaN/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Checkout" }).first()).toBeDisabled();
});

// A purchase is dated the day it was bought, so it used to land straight in
// "Previous" while still waiting to be posted.
test("an unshipped purchase is an upcoming order", async ({ page, api }) => {
  signedIn(api);
  api.setPrefix("GET /api/sanity/dress/", sellable());
  api.set("GET /api/history", [
    {
      _id: "order-sale-1",
      kind: "sale",
      orderNumber: "DFL-3001",
      paymentSuccess: true,
      isShipped: false,
      totalPrice: SALE_PRICE + SHIPPING,
      items: [
        {
          dressId: SALE_ID,
          size: "M",
          price: SALE_PRICE,
          dateBooked: data.dayOffset(-2),
          deliveryType: "Delivery",
        },
      ],
    },
  ]);

  await page.goto("/order-history");

  await expect(page.getByText(/Bought:/)).toBeVisible();
});

// The cart blocks a line no longer offered, but an old /checkout?id= link
// skips the cart. It used to show at $0, or even as a free order.
test("checkout from an old link refuses a line no longer for sale", async ({ page, api }) => {
  signedIn(api);
  api.setPrefix("GET /api/sanity/dress/", data.dress({ _id: SALE_ID }));
  api.set("GET /api/cart", [
    data.cartItem({ _id: "cart-sale-1", kind: "sale", dressId: SALE_ID, dateBooked: undefined }),
  ]);

  await page.goto("/checkout?id=cart-sale-1");

  await expect(page.getByText(/no longer available this way/i)).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue to payment" })).toHaveCount(0);
});

// "unlisted-" ids are Sell only with no sale price (sanity-intercept.cjs): a
// dress offered neither way, which Studio should never let through.
test("a dress offered neither way says so instead of hanging", async ({ page }) => {
  await page.goto("/dresses/products/unlisted-dress-1");

  await expect(page.getByText("Not currently available")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add to cart" })).toBeDisabled();
  await expect(page.getByText(/Checking availability/)).toHaveCount(0);
});

// The receipt says which kind of order it was, so nobody who bought a dress
// thinks they owe a return, or the other way round.
for (const [kind, type, wording] of [
  ["sale", "Purchase", /yours to keep/],
  [undefined, "Rental booking", /goes back to us/],
] as const) {
  test(`the receipt names a ${type.toLowerCase()}`, async ({ page, api }) => {
    signedIn(api);
    api.setPrefix("GET /api/sanity/dress/", sellable());
    api.set("GET /api/cart", []);
    api.set("POST /api/payment/paymentConfirm", {
      booking: {
        _id: "b1",
        ...(kind ? { kind } : {}),
        orderNumber: "DFL-4001",
        paymentSuccess: true,
        totalPrice: SALE_PRICE + SHIPPING,
        billingAddress: { address: "12 Queen Street", suburb: "Auckland Central", city: "Auckland", postCode: "1010", country: "New Zealand" },
        items: [
          {
            dressId: SALE_ID,
            size: "M",
            price: SALE_PRICE,
            dateBooked: data.dayOffset(10),
            deliveryType: "Delivery",
            address: { address: "12 Queen Street", suburb: "Auckland Central", city: "Auckland", postCode: "1010" },
          },
        ],
      },
    });

    await page.goto("/order-success?paymentIntent=pi_receipt_1");

    await expect(page.getByText("#DFL-4001")).toBeVisible();
    const orderType = page.locator("dt", { hasText: "Order type" }).locator("+ dd");
    await expect(orderType).toHaveText(type);
    await expect(page.getByText(wording)).toBeVisible();
  });
}

// RRP is optional in Studio. A blank one must leave nothing behind: no "RRP:",
// and no "$null" or "$undefined" beside the price.
test("a dress with no RRP shows just its price, renting or buying", async ({ page }) => {
  await page.goto("/dresses/products/norrp-dress-1");
  await expect(page.getByText("$150", { exact: true })).toBeVisible();
  await expect(page.getByText(/RRP|\$(null|undefined)/)).toHaveCount(0);

  await page.getByRole("button", { name: "Buy $240" }).click();
  await expect(page.getByText("$240", { exact: true })).toBeVisible();
  await expect(page.getByText(/RRP|\$(null|undefined)/)).toHaveCount(0);
});

test("a dress with an RRP still shows it", async ({ page }) => {
  await page.goto(`/dresses/products/${SALE_ID}?mode=buy`);

  await expect(page.getByText("RRP:")).toBeVisible();
});

test("listing cards never print an empty price", async ({ page }) => {
  for (const path of ["/dresses", "/sale"]) {
    await page.goto(path);
    await expect(page.locator("[aria-current=page]").first()).toBeVisible();
    await expect(page.getByText(/\$(null|undefined)|RRP/)).toHaveCount(0);
  }
});

// Studio's "For sale" quantity: this dress has two M and one L, but only one M
// is for sale.
const QTY_ID = "qty-dress-1";

test("Buy offers only the sizes put up for sale", async ({ page }) => {
  await page.goto(`/dresses/products/${QTY_ID}?mode=buy`);
  // The Rent dropdown shares the "Select a size" label; wait for Buy mode.
  await expect(page.getByRole("button", { name: "Buy $240" })).toHaveAttribute("aria-pressed", "true");

  const buySize = page.locator("#buy-size");
  await expect(buySize.locator("option")).toHaveText(["M"]);
  await expect(buySize).toHaveValue("M");
});

// A copy of M is still free, so only the quantity can refuse it.
test("a size whose sale quantity has sold can't be bought", async ({ page, api }) => {
  api.set("GET /api/booking", [
    data.bookingAvailability({
      dressId: QTY_ID,
      size: "M",
      kind: "sale",
      dateBooked: data.dayOffset(-5),
      blockedFrom: data.dayOffset(-5),
      blockedUntil: "9999-12-31",
    }),
  ]);

  await page.goto(`/dresses/products/${QTY_ID}?mode=buy`);

  await expect(page.getByRole("option", { name: "M - not available to buy" })).toBeDisabled();
  await expect(page.getByText("No sizes of this dress are available to buy right now.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add to cart" })).toBeDisabled();
});

// The Calendar comes back blank after a trip to Buy; a date kept behind it
// would go into the cart unseen, possibly for a size Buy mode changed.
test("switching to Buy and back starts the rental date over", async ({ page }) => {
  await page.goto(productPage);
  await pickCalendarDay(page, data.bookableDate());
  await expect(page.getByRole("button", { name: "Add to cart" })).toBeEnabled();

  await page.getByRole("button", { name: "Buy $240" }).click();
  await expect(page.getByRole("button", { name: "Buy $240" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Rent $150" }).click();

  await expect(page.getByRole("button", { name: "Add to cart" })).toBeDisabled();
});

// The receipt shows what was charged, in cents. A sale posts free, rural too.
test("a rural purchase's receipt shows free postage and no surcharge, in cents", async ({ page, api }) => {
  signedIn(api);
  api.setPrefix("GET /api/sanity/dress/", sellable());
  api.set("GET /api/cart", []);
  const address = { address: "1 Farm Road", suburb: "Rd 2", city: "Te Kuiti", postCode: "3982", isRuralDelivery: true };
  api.set("POST /api/payment/paymentConfirm", {
    booking: {
      _id: "b1",
      kind: "sale",
      orderNumber: "DFL-4002",
      paymentSuccess: true,
      totalPrice: SALE_PRICE,
      billingAddress: { ...address, country: "New Zealand" },
      items: [{ dressId: SALE_ID, size: "M", price: SALE_PRICE, dateBooked: data.dayOffset(0), deliveryType: "Delivery", address }],
    },
  });

  await page.goto("/order-success?paymentIntent=pi_receipt_2");

  const line = (label: string) => page.locator("dt", { hasText: new RegExp(`^${label}$`) }).locator("+ dd");
  await expect(line("Shipping")).toHaveText("Free");
  await expect(page.locator("dt", { hasText: /^Rural delivery$/ })).toHaveCount(0);
  await expect(line("Total")).toHaveText("$240.00");
});
