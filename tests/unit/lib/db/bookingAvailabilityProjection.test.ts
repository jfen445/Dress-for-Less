import { describe, expect, it, vi } from "vitest";

// The route tests run against a fake of this query (tests/fakes/daos.ts) that
// copies the real projection by hand. A field dropped from the real one fails
// nothing there: dropping `kind` silently turned off the "For sale" limit,
// since sales are told apart from rentals by it. This ties the two together.
vi.mock("../../../../lib/db/schema", () => ({
  BookingSchema: { aggregate: vi.fn(async (pipeline: unknown) => pipeline) },
}));

const { getBookingAvailabilityByDress } = await import("../../../../lib/db/booking-dao");
const { bookingDao } = await import("../../../fakes/daos");
const { resetDb, seedBooking } = await import("../../../fakes/db");

const projectedKeys = async () => {
  const pipeline = (await getBookingAvailabilityByDress("d1")) as unknown as Record<string, any>[];
  const project = pipeline.find((stage) => "$project" in stage)!.$project;
  return Object.keys(project).filter((key) => project[key] !== 0);
};

describe("getBookingAvailabilityByDress's projection", () => {
  it("carries each row's kind, so sales count toward the quantity for sale", async () => {
    expect(await projectedKeys()).toContain("kind");
  });

  it("returns every field the route tests' fake returns", async () => {
    resetDb();
    seedBooking({
      kind: "sale",
      items: [{ dressId: "d1", size: "M", dateBooked: "2026-05-01", deliveryType: "Delivery" }],
    } as any);
    const [fakeRow] = await bookingDao.getBookingAvailabilityByDress("d1");

    expect(await projectedKeys()).toEqual(expect.arrayContaining(Object.keys(fakeRow)));
  });
});
