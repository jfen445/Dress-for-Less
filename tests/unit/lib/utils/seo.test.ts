import { describe, expect, it } from "vitest";
import { buildProductJsonLd } from "../../../../lib/utils/seo";

const dress = {
  name: "Gown",
  description: "",
  images: [],
  brand: "Brand",
  m: 1,
};

const offersOf = (over: Record<string, unknown>) =>
  buildProductJsonLd({ ...dress, ...over } as any, "https://example.com/d").offers.map(
    (offer) => [offer.price, offer.businessFunction.split("#")[1]],
  );

describe("buildProductJsonLd", () => {
  it("offers a rental dress as a lease", () => {
    expect(offersOf({ price: 150 })).toEqual([["150", "LeaseOut"]]);
  });

  // It used to print "price": "undefined", described as a rental.
  it("offers a Sell only dress for sale, with no rental price", () => {
    expect(offersOf({ listingType: "sell", salePrice: 240, saleQuantity: { m: 1 } })).toEqual([["240", "Sell"]]);
  });

  it("offers a Rent & Sell dress both ways", () => {
    expect(offersOf({ listingType: "rentSell", price: 150, salePrice: 240, saleQuantity: { m: 1 } })).toEqual([
      ["150", "LeaseOut"],
      ["240", "Sell"],
    ]);
  });
});
