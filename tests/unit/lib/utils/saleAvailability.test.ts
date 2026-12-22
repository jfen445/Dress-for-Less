import { describe, expect, it } from "vitest";
import {
  peakConcurrentFrom,
  saleAvailability,
  saleWindow,
  buyableSizes,
} from "../../../../lib/utils/saleAvailability";
import { SALE_BLOCKED_UNTIL } from "../../../../lib/utils/bookingWindow";

const TODAY = "2027-01-10";
const row = (size: string, blockedFrom: string, blockedUntil: string) => ({
  size,
  blockedFrom,
  blockedUntil,
});

describe("peakConcurrentFrom", () => {
  // The reason a plain overlap count can't be used: both of these overlap an
  // open-ended sale window, but they are one copy used twice.
  it("counts back-to-back rentals as one copy", () => {
    const rows = [
      row("M", "2027-01-12", "2027-01-15"),
      row("M", "2027-01-15", "2027-01-18"),
    ];
    expect(peakConcurrentFrom(rows, TODAY)).toBe(1);
  });

  it("counts genuinely overlapping rentals as two", () => {
    const rows = [
      row("M", "2027-01-12", "2027-01-16"),
      row("M", "2027-01-15", "2027-01-18"),
    ];
    expect(peakConcurrentFrom(rows, TODAY)).toBe(2);
  });

  it("ignores rows that ended before the sale starts", () => {
    expect(peakConcurrentFrom([row("M", "2027-01-01", TODAY)], TODAY)).toBe(0);
  });

  // A dress out with a customer today still has to come back before it can be
  // handed to a buyer — so it counts.
  it("counts a rental already in progress", () => {
    expect(
      peakConcurrentFrom([row("M", "2027-01-08", "2027-01-12")], TODAY),
    ).toBe(1);
  });

  it("counts an earlier sale for ever", () => {
    expect(peakConcurrentFrom([row("M", "2026-12-01", SALE_BLOCKED_UNTIL)], TODAY)).toBe(1);
  });
});

describe("saleAvailability", () => {
  it("sells the second copy when only one is ever rented at a time", () => {
    const rows = [
      row("M", "2027-01-12", "2027-01-15"),
      row("M", "2027-01-15", "2027-01-18"),
    ];
    expect(saleAvailability(2, rows, "M", TODAY, null).available).toBe(true);
  });

  // Q3: a copy with a future rental booked against it is not for sale.
  it("refuses when every copy has a future rental", () => {
    const rows = [row("M", "2027-03-01", "2027-03-05")];
    expect(saleAvailability(1, rows, "M", TODAY, null).available).toBe(false);
  });

  it("refuses once every copy has been sold", () => {
    const rows = [row("M", "2026-12-01", SALE_BLOCKED_UNTIL)];
    expect(saleAvailability(1, rows, "M", TODAY, null).available).toBe(false);
  });

  it("only counts rows for the size being bought", () => {
    const rows = [row("S", "2027-01-12", "2027-01-15")];
    expect(saleAvailability(1, rows, "M", TODAY, null).available).toBe(true);
  });

  it("refuses a size with no stock", () => {
    expect(saleAvailability(0, [], "M", TODAY, null).available).toBe(false);
  });
});

describe("saleWindow", () => {
  it("runs from the sale date for ever", () => {
    expect(saleWindow(TODAY)).toEqual({
      blockedFrom: TODAY,
      blockedUntil: SALE_BLOCKED_UNTIL,
    });
  });
});

describe("buyableSizes", () => {
  it("greys out a size whose only copy has a future rental", () => {
    const rows = [row("M", "2027-03-01", "2027-03-05")];
    expect(buyableSizes({ s: 1, m: 1 }, { s: 1, m: 1 }, rows, [], TODAY)).toEqual({ S: true, M: false });
  });

  // Mirrors the reserve's block-out check from today for ever.
  it("greys out a size with a block-out still to come", () => {
    const blockOuts = [{ size: "S", endDate: "2027-02-01" }];
    expect(buyableSizes({ s: 1 }, { s: 1 }, [], blockOuts, TODAY)).toEqual({ S: false });
  });

  it("ignores a block-out that has ended", () => {
    const blockOuts = [{ size: "S", endDate: "2027-01-01" }];
    expect(buyableSizes({ s: 1 }, { s: 1 }, [], blockOuts, TODAY)).toEqual({ S: true });
  });
});

// Bookings from before windows existed have none. The server's
// findSaleBlockers skips them; the product page must too, or it greys out a
// size the server would sell.
describe("peakConcurrentFrom with a booking that has no window", () => {
  it("leaves it out, as the server does", () => {
    expect(
      peakConcurrentFrom([{ blockedFrom: undefined, blockedUntil: undefined } as any], "2026-06-01"),
    ).toBe(0);
  });
});

// Studio's "For sale" quantity caps how many of a size are ever sold. Plenty
// of copies here (stock 3), so only the quantity can refuse.
describe("the sale quantity", () => {
  const sold = (size: string) => ({ ...row(size, "2026-12-01", SALE_BLOCKED_UNTIL), kind: "sale" });

  it("stops selling a size once its quantity has sold", () => {
    expect(saleAvailability(3, [sold("M")], "M", TODAY, 1)).toMatchObject({
      available: false,
      sold: 1,
      quota: 1,
    });
  });

  it("keeps selling while some of the quantity is left", () => {
    expect(saleAvailability(3, [sold("M")], "M", TODAY, 2).available).toBe(true);
  });

  // An unpaid hold is a sale in progress; not counting it would let two
  // customers both reserve the last one.
  it("counts a sale that is still being paid for", () => {
    const hold = { ...sold("M"), paymentSuccess: false, reservedAt: "2026-12-20T00:00:00Z" };
    expect(saleAvailability(3, [hold], "M", TODAY, 1).available).toBe(false);
  });

  it("doesn't count rentals toward it", () => {
    const rental = row("M", "2027-03-01", "2027-03-05");
    expect(saleAvailability(3, [rental], "M", TODAY, 1).available).toBe(true);
  });

  it("only counts sales of the size being bought", () => {
    expect(saleAvailability(3, [sold("S")], "M", TODAY, 1).available).toBe(true);
  });

  it("sells nothing of a size with no quantity", () => {
    expect(saleAvailability(3, [], "M", TODAY, 0).available).toBe(false);
  });

  // The admin recording a sale that already happened in person.
  it("has no cap when there is no quantity to apply", () => {
    expect(saleAvailability(3, [sold("M"), sold("M")], "M", TODAY, null).available).toBe(true);
  });
});

describe("buyableSizes and the sale quantity", () => {
  it("leaves out a size that isn't for sale", () => {
    expect(buyableSizes({ s: 1, m: 1 }, { s: 0, m: 1 }, [], [], TODAY)).toEqual({ M: true });
  });

  it("greys out a size whose quantity has sold", () => {
    const rows = [{ ...row("M", "2026-12-01", SALE_BLOCKED_UNTIL), kind: "sale" }];
    expect(buyableSizes({ m: 3 }, { m: 1 }, rows, [], TODAY)).toEqual({ M: false });
  });
});
