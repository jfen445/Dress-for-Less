import { describe, expect, it } from "vitest";
import { saleQuantitySoldDressIds, soldOutDressIds } from "../../../../lib/utils/soldOut";

const sale = (dressId: string, size: string, paymentSuccess = true) => ({
  paymentSuccess,
  items: [{ dressId, size }],
});

describe("soldOutDressIds", () => {
  it("flags a dress once every stocked size is sold", () => {
    const dresses = [{ _id: "d1", m: 1, l: 2, xs: 0 }];
    const sales = [sale("d1", "M"), sale("d1", "L"), sale("d1", "L")];

    expect(soldOutDressIds(sales, dresses)).toEqual(["d1"]);
  });

  it("does not flag a dress with a copy left", () => {
    const dresses = [{ _id: "d1", m: 1, l: 2 }];

    expect(soldOutDressIds([sale("d1", "M"), sale("d1", "L")], dresses)).toEqual([]);
  });

  // A hold whose card is declined hands the copy back; it isn't sold yet.
  it("ignores unpaid holds", () => {
    expect(soldOutDressIds([sale("d1", "M", false)], [{ _id: "d1", m: 1 }])).toEqual([]);
  });

  it("never flags a dress with no stock at all", () => {
    expect(soldOutDressIds([], [{ _id: "d1" }])).toEqual([]);
  });
});

// Copies remain to rent, but nothing put up for sale is left: the admin should
// take it off the Sale page or put more up.
describe("saleQuantitySoldDressIds", () => {
  const listed = (over: Record<string, unknown> = {}) => ({
    _id: "d1",
    listingType: "rentSell",
    m: 3,
    l: 2,
    saleQuantity: { m: 1, l: 1 },
    ...over,
  });

  it("flags a dress once every for-sale size has sold its quantity", () => {
    expect(saleQuantitySoldDressIds([sale("d1", "M"), sale("d1", "L")], [listed()])).toEqual(["d1"]);
  });

  it("does not flag a dress with some quantity left", () => {
    expect(saleQuantitySoldDressIds([sale("d1", "M")], [listed()])).toEqual([]);
  });

  it("ignores unpaid holds", () => {
    expect(
      saleQuantitySoldDressIds([sale("d1", "M", false), sale("d1", "L", false)], [listed()]),
    ).toEqual([]);
  });

  // It is off the Sale page already.
  it("does not flag a dress set back to Rent", () => {
    expect(
      saleQuantitySoldDressIds([sale("d1", "M"), sale("d1", "L")], [listed({ listingType: "rent" })]),
    ).toEqual([]);
  });

  // Every copy gone is the "retire in Studio" flag; one banner, not two.
  it("leaves a dress with every copy sold to soldOutDressIds", () => {
    const dress = listed({ m: 1, l: 1 });
    const sales = [sale("d1", "M"), sale("d1", "L")];

    expect(soldOutDressIds(sales, [dress])).toEqual(["d1"]);
    expect(saleQuantitySoldDressIds(sales, [dress])).toEqual([]);
  });
});
