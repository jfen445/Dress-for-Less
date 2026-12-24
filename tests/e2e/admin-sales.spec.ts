import { data, expect, signedIn, test } from "./fixtures/app";
import { SESSION_COOKIE, sessionToken } from "./fixtures/auth";

// The Sales tab, and the split that keeps purchases out of the rental tabs.
// A sale's window runs to 9999-12-31, so a sale leaking into the rental lists
// would show as a booking that never comes back. The routes behind the
// buttons are proven in tests/routes/adminSales.test.ts.

const today = data.dayOffset(0);
const rentalDate = data.bookableDate();

const saleBooking = {
  _id: "sale-booking-1",
  userId: "user-e2e-1",
  kind: "sale",
  orderNumber: "DFL-2001",
  paymentIntent: "pi_sale_1",
  paymentSuccess: true,
  isShipped: false,
  tracking: "",
  totalPrice: 255,
  user: [{ name: "Grace Hopper", email: "grace@example.com" }],
  items: [
    {
      _id: "sale-item-1",
      dressId: data.DRESS_ID,
      dress: data.dress({ name: "Sold Gown" }),
      size: "M",
      price: 240,
      dateBooked: today,
      returnDate: "9999-12-31",
      blockedFrom: today,
      blockedUntil: "9999-12-31",
      deliveryType: "Delivery",
      address: { address: "12 Queen Street", city: "Auckland", postCode: "1010" },
    },
  ],
};

const rentalBooking = {
  _id: "rental-booking-1",
  userId: "user-e2e-1",
  orderNumber: "DFL-2002",
  paymentIntent: "pi_rental_1",
  paymentSuccess: true,
  status: "N/A",
  totalPrice: 165,
  user: [{ name: "Ada Lovelace", email: "customer@example.com" }],
  items: [
    {
      _id: "rental-item-1",
      dressId: data.DRESS_ID,
      dress: data.dress({ name: "Rented Gown" }),
      size: "S",
      price: 150,
      dateBooked: rentalDate,
      returnDate: data.dayOffset(32),
      blockedFrom: data.dayOffset(27),
      blockedUntil: data.dayOffset(35),
      deliveryType: "Delivery",
      address: { address: "1 Rental Road" },
    },
  ],
};

test.beforeEach(async ({ page, api }) => {
  // middleware.ts reads the real session cookie for /admin.
  await page.context().addCookies([
    { name: SESSION_COOKIE, value: await sessionToken(), url: "http://127.0.0.1:3100" },
  ]);
  signedIn(api, { role: "admin" });
  api
    .set("GET /api/admin/bookings", [saleBooking, rentalBooking])
    .set("GET /api/admin/dressStatus", [])
    .set("GET /api/admin/blockouts", [])
    .set("PATCH /api/admin/sales", { message: "Sale updated" })
    .set("DELETE /api/admin/sales", { message: "Sale cancelled" });
});

test("a sale is listed under Sales and nowhere in the rental tabs", async ({ page }) => {
  await page.goto("/admin");
  await expect(page.getByText("Rented Gown").first()).toBeVisible();
  await expect(page.getByText("Sold Gown")).toHaveCount(0);

  await page.getByRole("navigation", { name: "Tabs" }).getByText("Sales", { exact: true }).click();
  await expect(page.getByText("DFL-2001")).toBeVisible();
  await expect(page.getByText(/Sold Gown · M · \$240/)).toBeVisible();
  await expect(page.getByText("Rented Gown")).toHaveCount(0);
});

test("marking a sale shipped sends only the shipped flag", async ({ page, api }) => {
  await page.goto("/admin");
  await page.getByRole("navigation", { name: "Tabs" }).getByText("Sales", { exact: true }).click();
  await page.getByRole("button", { name: "Mark shipped" }).click();

  await expect
    .poll(() => api.calls.find((c) => c.method === "PATCH" && c.path === "/api/admin/sales"))
    .toBeTruthy();
  const patch = api.calls.find((c) => c.method === "PATCH")!;
  expect(patch.url.searchParams.get("bookingId")).toBe("sale-booking-1");
  expect(patch.body).toEqual({ isShipped: true });
});

test("cancelling warns that the refund is manual before deleting", async ({ page, api }) => {
  await page.goto("/admin");
  await page.getByRole("navigation", { name: "Tabs" }).getByText("Sales", { exact: true }).click();
  await page.getByRole("button", { name: "Cancel sale" }).click();

  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("refund them in the Stripe dashboard");
  await expect(dialog).toContainText("pi_sale_1");
  expect(api.calls.some((c) => c.method === "DELETE")).toBe(false);

  await dialog.getByRole("button", { name: "Cancel sale" }).click();
  await expect
    .poll(() => api.calls.find((c) => c.method === "DELETE")?.url.searchParams.get("bookingId"))
    .toBe("sale-booking-1");
});

// Handed over in person: there is nothing to post and no address to label.
test("an in-person sale offers no shipping or label", async ({ page, api }) => {
  api.set("GET /api/admin/bookings", [
    {
      ...saleBooking,
      _id: "offline-sale-1",
      orderNumber: "DFL-2003",
      paymentIntent: "ADMIN_MANUAL",
      isShipped: false,
      user: [{ name: "Admin Person", email: "admin@example.com" }],
      items: [{ ...saleBooking.items[0], address: {}, notes: "Buyer: Ana" }],
    },
  ]);

  await page.goto("/admin");
  await page.getByRole("navigation", { name: "Tabs" }).getByText("Sales", { exact: true }).click();

  await expect(page.getByText("DFL-2003")).toBeVisible();
  await expect(page.getByText("In person, recorded by Admin Person")).toBeVisible();
  await expect(page.getByRole("button", { name: "Mark shipped" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Create labels" })).toBeDisabled();
});

test("a double-clicked cancel sends one request", async ({ page, api }) => {
  // Held open, so the second click lands while the first is in flight.
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  api.set("DELETE /api/admin/sales", async () => {
    await held;
    return { message: "Sale cancelled" };
  });

  await page.goto("/admin");
  await page.getByRole("navigation", { name: "Tabs" }).getByText("Sales", { exact: true }).click();
  await page.getByRole("button", { name: "Cancel sale" }).click();

  const confirm = page.getByRole("dialog").getByRole("button", { name: "Cancel sale" });
  await confirm.click();
  await confirm.click({ force: true }).catch(() => undefined);
  release();

  // Settled once the success toast shows: any second DELETE would have been
  // sent before the first could answer.
  await expect(page.getByText("Sale cancelled. The dress is back in rental stock.")).toBeVisible();
  expect(api.calls.filter((c) => c.method === "DELETE")).toHaveLength(1);
});

// Three M owned, one put up for sale, and it has sold: copies remain to rent,
// but the Sale page has nothing left to sell.
test("flags a dress whose sale quantity has sold, and notes going past it", async ({ page, api }) => {
  api.set("GET /api/sanity/catalogue", [
    data.dress({ _id: data.DRESS_ID, name: "Sold Gown", listingType: "rentSell", salePrice: 240, m: 3, l: 0, saleQuantity: { m: 1 } }),
  ]);

  await page.goto("/admin");
  await page.getByRole("navigation", { name: "Tabs" }).getByText("Sales", { exact: true }).click();

  await expect(page.getByText("Sale quantity sold")).toBeVisible();
  await expect(page.getByText(/raise the\s+quantity in Studio: Sold Gown/)).toBeVisible();
  await expect(page.getByText("All copies sold - retire in Studio")).toHaveCount(0);

  await page.getByRole("button", { name: "Record offline sale" }).click();
  await expect(page.getByText("1 of the 1 for sale already sold or being paid for.")).toBeVisible();
  // A note, not a block: the sale happened in person.
  await expect(page.getByRole("button", { name: "Record sale" })).toBeEnabled();
});

// Set back to Rent, a dress keeps its old "For sale" numbers, hidden in Studio.
// They no longer apply, so the note mustn't quote them.
test("ignores the old sale quantity of a dress set back to Rent", async ({ page, api }) => {
  api.set("GET /api/sanity/catalogue", [
    data.dress({ _id: data.DRESS_ID, name: "Sold Gown", listingType: "rent", salePrice: 240, m: 3, l: 0, saleQuantity: { m: 2 } }),
  ]);

  await page.goto("/admin");
  await page.getByRole("navigation", { name: "Tabs" }).getByText("Sales", { exact: true }).click();
  await page.getByRole("button", { name: "Record offline sale" }).click();

  await expect(page.getByText("This size isn't set for sale in Studio.")).toBeVisible();
  await expect(page.getByText(/for sale already sold/)).toHaveCount(0);
});
