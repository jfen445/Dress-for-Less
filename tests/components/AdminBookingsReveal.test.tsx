import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DELIVERY_TAB_TYPES } from "../../common/enums/DeliveryType";

// Clicking an order in "To pack today" must find its row in the table even
// when the admin has hidden it — collapsed section, day group or status filter.

const getAllBookings = vi.fn();
vi.mock("@/api/admin", () => ({
  getAllBookings,
  getDressBookingStatuses: vi.fn(),
  getBlockOuts: vi.fn().mockResolvedValue({ data: [] }),
  createLabels: vi.fn(),
  markBookingsDownloaded: vi.fn(),
}));
vi.mock("@/api/booking", () => ({ updateBooking: vi.fn() }));
vi.mock("@/components/Admin/BookingsCalendar", () => ({ default: () => null }));
for (const modal of [
  "UserModal",
  "CreateBookingModal",
  "DeleteBookingModal",
  "EditBookingModal",
  "EmailBookingsModal",
  "DownloadBookingsModal",
  "CreateLabelModal",
  "BookingHistoryModal",
]) {
  vi.doMock(`@/components/Admin/${modal}`, () => ({ default: () => null }));
}

const AdminBookingContextProvider = (await import("@/context/AdminBookingContext")).default;
const AdminBookings = (await import("@/components/Admin/Bookings")).default;

const TODAY = "2026-12-09"; // Wednesday

const booking = (orderNumber: string, dateBooked: string) => ({
  _id: orderNumber,
  orderNumber,
  userId: "u1",
  user: [{ name: "Test Customer", email: "test@example.com" }],
  paymentSuccess: true,
  paymentIntent: "ADMIN_MANUAL",
  status: "N/A",
  totalPrice: 50,
  items: [
    {
      _id: `${orderNumber}-1`,
      dressId: "d1",
      dateBooked,
      returnDate: "2026-12-15",
      blockedFrom: TODAY,
      blockedUntil: "2026-12-17",
      deliveryType: "Delivery",
      size: "m",
      price: 50,
      dress: { _id: "d1", name: "Aria Midi", images: [] },
    },
  ],
});

const scrollIntoView = vi.fn();

async function renderTab(bookings: unknown[]) {
  getAllBookings.mockResolvedValue({ data: bookings });
  render(
    <AdminBookingContextProvider>
      <AdminBookings deliveryType={DELIVERY_TAB_TYPES} />
    </AdminBookingContextProvider>,
  );
  // The tile starts collapsed; open it once the data is in.
  await userEvent.click(await screen.findByRole("button", { name: /to pack today.*0 of 1 packed/i }));
  await screen.findByRole("button", { name: /DFL-0001/ });
}

const tableRow = () => document.getElementById("booking-row-DFL-0001");
const overviewRow = () =>
  within(screen.getByRole("region", { name: /to pack today/i })).getByRole("button", {
    name: /DFL-0001/,
  });

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-09T10:00:00+13:00"));
  Element.prototype.scrollIntoView = scrollIntoView;
});

afterEach(() => {
  vi.useRealTimers();
});

describe("clicking an order in To pack today", () => {
  it("scrolls to its row and highlights it", async () => {
    await renderTab([booking("DFL-0001", "2026-12-14")]);

    await userEvent.click(overviewRow());

    await waitFor(() => expect(scrollIntoView).toHaveBeenCalled());
    expect(scrollIntoView.mock.contexts[0]).toBe(tableRow());
    expect(tableRow()?.className).toMatch(/ring-secondary-pink/);
  });

  it("reopens a collapsed Upcoming section first", async () => {
    await renderTab([booking("DFL-0001", "2026-12-14")]);
    await userEvent.click(screen.getByText("Upcoming bookings"));
    expect(tableRow()).toBeNull();

    await userEvent.click(overviewRow());

    await waitFor(() => expect(tableRow()).not.toBeNull());
    expect(scrollIntoView.mock.contexts[0]).toBe(tableRow());
  });

  it("reopens a collapsed day group first", async () => {
    await renderTab([booking("DFL-0001", "2026-12-11")]);
    await userEvent.click(await screen.findByText(/Friday 11th – Sunday 13th/));
    expect(tableRow()).toBeNull();

    await userEvent.click(overviewRow());

    await waitFor(() => expect(tableRow()).not.toBeNull());
    expect(scrollIntoView.mock.contexts[0]).toBe(tableRow());
  });

  it("turns its status back on when the filter hides it", async () => {
    await renderTab([booking("DFL-0001", "2026-12-14")]);
    await userEvent.click(screen.getByRole("button", { name: "N/A" }));
    expect(tableRow()).toBeNull();

    await userEvent.click(overviewRow());

    await waitFor(() => expect(tableRow()).not.toBeNull());
  });
});
