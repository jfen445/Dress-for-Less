import { describe, expect, it } from "vitest";
import {
  isRentable,
  isSaleRow,
  isSellable,
  listingTypeOf,
} from "../../../../lib/dresses/listingType";
import { ListingType } from "../../../../common/enums/ListingType";

describe("listingTypeOf", () => {
  // Every dress predating sales has no listingType; it must stay rentable.
  it("treats an unset or unknown value as Rent", () => {
    expect(listingTypeOf({})).toBe(ListingType.Rent);
    expect(listingTypeOf({ listingType: null })).toBe(ListingType.Rent);
    expect(listingTypeOf({ listingType: "bogus" })).toBe(ListingType.Rent);
  });
});

describe("isRentable / isSellable", () => {
  it("Rent is rentable, not sellable even with a sale price", () => {
    const dress = { listingType: "rent", price: 50, salePrice: 100 };
    expect(isRentable(dress)).toBe(true);
    expect(isSellable(dress)).toBe(false);
  });

  it("Rent & Sell is both", () => {
    const dress = { listingType: "rentSell", price: 50, salePrice: 100, saleQuantity: { m: 1 } };
    expect(isRentable(dress)).toBe(true);
    expect(isSellable(dress)).toBe(true);
  });

  // Sell only leaves the rental price blank; switched back to Rent & Sell
  // without one, the dress would rent for the shipping alone.
  it("a rentable listing without a rental price is not rentable", () => {
    expect(isRentable({ listingType: "rentSell", price: null, salePrice: 100 })).toBe(false);
    expect(isRentable({ listingType: "rent" })).toBe(false);
    expect(isRentable({ listingType: "rent", price: 0 })).toBe(false);
  });

  it("Sell only is sellable, not rentable", () => {
    const dress = { listingType: "sell", salePrice: 100, saleQuantity: { m: 1 } };
    expect(isRentable(dress)).toBe(false);
    expect(isSellable(dress)).toBe(true);
  });

  // A dress with nothing to charge can't be sold, whatever Studio says.
  it("a sellable listing without a positive sale price is not sellable", () => {
    expect(isSellable({ listingType: "sell" })).toBe(false);
    expect(isSellable({ listingType: "rentSell", salePrice: 0 })).toBe(false);
  });

  // Nothing set in Studio's "For sale", or only zeros: no size can be bought.
  it("a listing with no size for sale is not sellable", () => {
    expect(isSellable({ listingType: "rentSell", salePrice: 100 })).toBe(false);
    expect(isSellable({ listingType: "sell", salePrice: 100, saleQuantity: { m: 0, s: null } })).toBe(false);
  });
});

describe("isSaleRow", () => {
  // Rows written before sales existed carry no kind and are rentals.
  it("only an explicit sale kind is a sale", () => {
    expect(isSaleRow({})).toBe(false);
    expect(isSaleRow({ kind: "rental" })).toBe(false);
    expect(isSaleRow({ kind: "sale" })).toBe(true);
  });
});
