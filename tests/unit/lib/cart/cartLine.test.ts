import { describe, expect, it } from "vitest";
import {
  cartLineError,
  cartLineKey,
  lineHref,
  linePrice,
  orderKindOfLines,
} from "../../../../lib/cart/cartLine";
import { OrderKind } from "../../../../common/enums/OrderKind";

const rental = { dressId: "d1", size: "M", dateBooked: "2027-02-10", deliveryType: "Delivery" };
const sale = { kind: "sale", dressId: "d1", size: "M", deliveryType: "Delivery" };

describe("cartLineError", () => {
  it("accepts a rental with a date and a delivery method", () => {
    expect(cartLineError(rental)).toBeNull();
    expect(cartLineError({ ...rental, deliveryType: "Pickup" })).toBeNull();
  });

  it("refuses a rental with no event date", () => {
    expect(cartLineError({ ...rental, dateBooked: "" })).not.toBeNull();
  });

  // A purchase has no event, so the date a rental needs is not asked for.
  it("accepts a purchase with no date", () => {
    expect(cartLineError(sale)).toBeNull();
  });

  it("refuses a purchase for pickup", () => {
    expect(cartLineError({ ...sale, deliveryType: "Pickup" })).toBe(
      "Purchases are delivery only",
    );
  });

  it("refuses a line with no dress or size", () => {
    expect(cartLineError({ ...sale, size: "" })).not.toBeNull();
    expect(cartLineError({ ...rental, dressId: "" })).not.toBeNull();
  });
});

describe("cartLineKey", () => {
  // The guest cart has no ids; removing one line must not remove the other.
  it("keeps a purchase and a rental of the same dress and size apart", () => {
    expect(cartLineKey(sale)).not.toBe(cartLineKey(rental));
  });

  it("ignores any date on a purchase", () => {
    expect(cartLineKey({ ...sale, dateBooked: "2027-01-01" })).toBe(cartLineKey(sale));
  });
});

describe("orderKindOfLines", () => {
  it("names the kind all lines share", () => {
    expect(orderKindOfLines([rental, rental])).toBe(OrderKind.Rental);
    expect(orderKindOfLines([sale])).toBe(OrderKind.Sale);
  });

  // Rentals and purchases never check out together.
  it("is null for a mix, so checkout refuses it", () => {
    expect(orderKindOfLines([rental, sale])).toBeNull();
  });

  it("is null for nothing", () => {
    expect(orderKindOfLines([])).toBeNull();
  });
});

describe("linePrice", () => {
  const dress = { price: 50, salePrice: 200, listingType: "rentSell", saleQuantity: { m: 1 } };

  it("prices a purchase at the sale price and a rental at the rental price", () => {
    expect(linePrice(sale, dress)).toBe(200);
    expect(linePrice(rental, dress)).toBe(50);
  });

  // Studio changed the listing while the line sat in a cart. Without this the
  // cart and checkout showed $NaN.
  it("has no price for a way the dress is no longer offered", () => {
    expect(linePrice(rental, { ...dress, listingType: "sell", price: null })).toBeNull();
    expect(linePrice(sale, { ...dress, listingType: "rent" })).toBeNull();
    expect(linePrice(sale, { ...dress, salePrice: null })).toBeNull();
  });
});

describe("lineHref", () => {
  it("opens a purchase on the Buy tab", () => {
    expect(lineHref(sale, "d1")).toBe("/dresses/products/d1?mode=buy");
    expect(lineHref(rental, "d1")).toBe("/dresses/products/d1");
  });
});
