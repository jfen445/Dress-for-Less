import { describe, expect, it } from "vitest";
import { buildBooking } from "../../../../src/components/Checkout/buildBookingList";
import type { CartItemType } from "../../../../common/types";

const line = (over: Partial<CartItemType>) =>
  ({
    _id: "d1",
    size: "M",
    price: 200,
    dateBooked: "",
    deliveryType: "Delivery",
    ...over,
  }) as CartItemType;

describe("buildBooking", () => {
  // The reserve branches on kind; a purchase sent as a rental would be refused
  // (or, worse, priced at the rental rate).
  it("marks an order of purchase lines as a sale", () => {
    const booking = buildBooking([line({ kind: "sale" as never })], "u1", null, null, "", "pi_1");
    expect(booking.kind).toBe("sale");
  });

  it("marks an order of rental lines as a rental", () => {
    const booking = buildBooking([line({ dateBooked: "2027-02-10" })], "u1", null, null, "", "pi_1");
    expect(booking.kind).toBe("rental");
  });
});
