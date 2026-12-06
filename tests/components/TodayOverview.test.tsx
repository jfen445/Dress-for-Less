import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  DELIVERY_TAB_TYPES,
  PICKUP_TAB_TYPES,
} from "../../common/enums/DeliveryType";

const getAllBookings = vi.fn();
vi.mock("@/api/admin", () => ({
  getAllBookings,
  getDressBookingStatuses: vi.fn(),
}));

const AdminBookingContextProvider = (await import("@/context/AdminBookingContext")).default;
const { default: TodayOverview } = await import("@/components/Admin/TodayOverview");

// Wednesday 9th December 2026, mid-morning Auckland.
const TODAY = "2026-12-09";

const booking = (
  orderNumber: string,
  status: string,
  dressName: string,
  deliveryType = "Delivery",
) => ({
  _id: orderNumber,
  orderNumber,
  userId: "u1",
  paymentSuccess: true,
  paymentIntent: "ADMIN_MANUAL",
  status,
  totalPrice: 50,
  items: [
    {
      _id: `${orderNumber}-1`,
      dressId: "d1",
      dateBooked: "2026-12-14",
      returnDate: "2026-12-15",
      blockedFrom: TODAY,
      blockedUntil: "2026-12-17",
      deliveryType,
      size: "m",
      price: 50,
      dress: { _id: "d1", name: dressName, images: [] },
    },
  ],
});

// Each order row is a button named by its order number.
const orderRows = () => screen.queryAllByRole("button", { name: /DFL-/ });
const orderNumbersInList = () =>
  orderRows().map((el) => el.textContent?.match(/DFL-\d+/)?.[0]);

const showPickupTab = vi.fn();
const onSelect = vi.fn();

const tileHeaders = () =>
  screen.getAllByRole("button", { name: /^(to pack today|to be returned today)/i });

// Tiles start collapsed: wait for the data, then open every tile that has any.
async function expandTiles() {
  await waitFor(() =>
    expect(tileHeaders().some((h) => !(h as HTMLButtonElement).disabled)).toBe(true),
  );
  for (const header of tileHeaders()) {
    if (header.getAttribute("aria-expanded") === "false") await userEvent.click(header);
  }
}

// Rendered as the Delivery tab, with Pickup as its sibling.
async function renderOverview(bookings: unknown[], { expand = true } = {}) {
  getAllBookings.mockResolvedValue({ data: bookings });
  render(
    <AdminBookingContextProvider>
      <TodayOverview
        deliveryType={DELIVERY_TAB_TYPES}
        otherTab={{ label: "Pickup", deliveryType: PICKUP_TAB_TYPES, show: showPickupTab }}
        onSelect={onSelect}
      />
    </AdminBookingContextProvider>,
  );
  await waitFor(() => expect(getAllBookings).toHaveBeenCalled());
  if (expand) await expandTiles();
}

beforeEach(() => {
  vi.clearAllMocks();
  // Only Date: real timers keep userEvent and the settle delay working.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-09T10:00:00+13:00"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("TodayOverview", () => {
  it("lists this tab's orders for today with their dresses and progress", async () => {
    await renderOverview([
      booking("DFL-0001", "N/A", "Aria Midi"),
      booking("DFL-0002", "Packed", "Rosa Maxi"),
      booking("DFL-0003", "N/A", "Lila Wrap", "Pickup"),
    ]);

    expect(await screen.findByText("Aria Midi")).toBeInTheDocument();
    expect(screen.getByText("Rosa Maxi")).toBeInTheDocument();
    // A pickup order belongs on the Pickup tab, not this one.
    expect(screen.queryByText("Lila Wrap")).toBeNull();
    expect(screen.getByText(/of/).textContent).toMatch(/1 of 2 packed/);
  });

  it("shows a thumbnail per dress, and a placeholder when there is no image", async () => {
    const withImage = booking("DFL-0001", "N/A", "Aria Midi");
    withImage.items[0].dress.images = ["https://cdn.sanity.io/images/p/d/aria-600x800.jpg"] as never[];
    const { container } = await (async () => {
      getAllBookings.mockResolvedValue({ data: [withImage, booking("DFL-0002", "N/A", "Rosa Maxi")] });
      const r = render(
        <AdminBookingContextProvider>
          <TodayOverview deliveryType={DELIVERY_TAB_TYPES} />
        </AdminBookingContextProvider>,
      );
      await expandTiles();
      await screen.findByText("Aria Midi");
      return r;
    })();

    const imgs = container.querySelectorAll("img");
    expect(imgs).toHaveLength(1);
    expect(imgs[0].getAttribute("src")).toMatch(/aria-600x800\.jpg\?w=80/);
  });

  it("hands the clicked order to the table, and has no tick boxes", async () => {
    await renderOverview([
      booking("DFL-0001", "N/A", "Aria Midi"),
      booking("DFL-0002", "N/A", "Rosa Maxi"),
    ]);

    await userEvent.click(await screen.findByRole("button", { name: /DFL-0002/ }));

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect.mock.calls[0][0]).toMatchObject({ _id: "DFL-0002" });
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("lists packed orders after the ones still to do", async () => {
    await renderOverview([
      booking("DFL-0001", "Packed", "Aria Midi"),
      booking("DFL-0002", "N/A", "Rosa Maxi"),
    ]);

    await screen.findByText("Aria Midi");
    expect(orderNumbersInList()).toEqual(["DFL-0002", "DFL-0001"]);
  });

  it("starts collapsed, and expands on demand", async () => {
    await renderOverview(
      [booking("DFL-0001", "N/A", "Aria Midi"), booking("DFL-0002", "N/A", "Rosa Maxi")],
      { expand: false },
    );

    const header = await screen.findByRole("button", { name: /to pack today/i });
    await waitFor(() => expect(header).toHaveTextContent(/0 of 2 packed/));
    expect(header).toHaveAttribute("aria-expanded", "false");
    expect(orderRows()).toHaveLength(0);

    await userEvent.click(header);

    expect(header).toHaveAttribute("aria-expanded", "true");
    expect(orderRows()).toHaveLength(2);
  });
});

describe("the other tab's pending orders", () => {
  const latePickup = (orderNumber: string) => {
    const b = booking(orderNumber, "N/A", "Late Wrap", "Pickup");
    b.items[0].blockedFrom = "2026-12-08";
    b.items[0].dateBooked = TODAY;
    return b;
  };

  it("says how many are waiting there, and links to it", async () => {
    await renderOverview([
      booking("DFL-0001", "N/A", "Aria Midi"),
      booking("DFL-0002", "N/A", "Lila Wrap", "Pickup"),
      latePickup("DFL-0003"),
    ]);

    const link = await screen.findByRole("button", {
      name: /pickup: 2 orders still to pack today \(1 overdue\)/i,
    });
    // Their dresses are not listed on this tab.
    expect(screen.queryByText("Lila Wrap")).toBeNull();

    await userEvent.click(link);
    expect(showPickupTab).toHaveBeenCalled();
  });

  it("shows even when this tab has nothing of its own", async () => {
    await renderOverview([booking("DFL-0002", "N/A", "Lila Wrap", "Pickup")], { expand: false });

    expect(
      await screen.findByRole("button", { name: /pickup: 1 order still to pack today/i }),
    ).toBeInTheDocument();
    expect(screen.getByText("Nothing to send today")).toBeInTheDocument();
  });

  it("stays hidden once everything there is packed", async () => {
    await renderOverview([
      booking("DFL-0001", "N/A", "Aria Midi"),
      booking("DFL-0002", "Packed", "Lila Wrap", "Pickup"),
    ]);

    await screen.findByText("Aria Midi");
    expect(screen.queryByRole("button", { name: /^pickup:/i })).toBeNull();
  });
});

describe("the To be returned today tile", () => {
  const dueBack = (orderNumber: string, status: string, dressName: string, returnDate = TODAY) => {
    const b = booking(orderNumber, status, dressName);
    b.items[0].blockedFrom = "2026-12-04";
    b.items[0].dateBooked = "2026-12-07";
    b.items[0].returnDate = returnDate;
    return b;
  };
  const tile = () => screen.getByRole("region", { name: /to be returned today/i });

  it("lists what is due back, late ones first, and what is back last", async () => {
    await renderOverview([
      dueBack("DFL-0001", "Returned by customer", "Rosa Maxi"),
      dueBack("DFL-0002", "N/A", "Aria Midi"),
      dueBack("DFL-0003", "N/A", "Late Wrap", "2026-12-08"),
      booking("DFL-0004", "N/A", "Going Out"),
    ]);

    await screen.findByText("Rosa Maxi");
    const rows = within(tile()).getAllByRole("button", { name: /DFL-/ });
    expect(rows.map((r) => r.textContent?.match(/DFL-\d+/)?.[0])).toEqual([
      "DFL-0003",
      "DFL-0002",
      "DFL-0001",
    ]);
    expect(rows[0]).toHaveTextContent(/overdue/i);
    expect(rows[2]).toHaveTextContent("Returned");
    expect(within(tile()).getByText(/of/).textContent).toMatch(/1 of 3 back/);
    // Today's dispatch belongs to the packing tile only.
    expect(within(tile()).queryByText("Going Out")).toBeNull();
  });

  it("hands the clicked order to the table", async () => {
    await renderOverview([dueBack("DFL-0002", "N/A", "Aria Midi")]);

    await userEvent.click(await within(tile()).findByRole("button", { name: /DFL-0002/ }));

    expect(onSelect.mock.calls[0][0]).toMatchObject({ _id: "DFL-0002" });
  });

  it("says when nothing is due back", async () => {
    await renderOverview([booking("DFL-0001", "N/A", "Aria Midi")]);

    await screen.findByText("Aria Midi");
    expect(within(tile()).getByText("Nothing due back today")).toBeInTheDocument();
  });
});
