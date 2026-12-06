import React from "react";
import Button from "@/components/Button";
import { useAdminBooking } from "@/context/AdminBookingContext";
import {
  buildReturnsAgenda,
  buildTodayAgenda,
} from "../../../../lib/utils/todayAgenda";
import { formatBookingDate } from "../../../../lib/utils/formatBookingDate";
import { BookingStatus } from "../../../../common/enums/BookingStatus";
import { DeliveryType } from "../../../../common/enums/DeliveryType";
import { Booking } from "../../../../common/types";
import AgendaTile from "./AgendaTile";

// The sibling bookings tab, so this one can say when it has orders waiting.
export type OtherTab = {
  label: string;
  deliveryType: DeliveryType[];
  show: () => void;
};

type Props = {
  deliveryType: DeliveryType[];
  otherTab?: OtherTab;
  // Clicking an order hands it to the bookings table to scroll to.
  onSelect?: (booking: Booking) => void;
};

// Same membership rule as the bookings table: a tab owns the items whose
// deliveryType it lists.
const forTab = (all: Booking[], deliveryType: DeliveryType[]) =>
  all
    .map((b): Booking => ({
      ...b,
      items: b.items.filter((i) => deliveryType.includes(i.deliveryType)),
    }))
    .filter((b) => b.items.length);

// Today at a glance, above a bookings tab: what goes out (by item.blockedFrom)
// and what should come back (by item.returnDate) — see lib/utils/todayAgenda.ts.
const TodayOverview = ({ deliveryType, otherTab, onSelect }: Props) => {
  const { bookings, thisWeekBookings, pastBookings } = useAdminBooking();

  const all = React.useMemo(
    () => [...thisWeekBookings, ...bookings, ...pastBookings],
    [thisWeekBookings, bookings, pastBookings],
  );
  const mine = React.useMemo(() => forTab(all, deliveryType), [all, deliveryType]);
  const packing = React.useMemo(() => buildTodayAgenda(mine), [mine]);
  const returns = React.useMemo(() => buildReturnsAgenda(mine), [mine]);
  const otherTypes = otherTab?.deliveryType;
  const other = React.useMemo(
    () => (otherTypes ? buildTodayAgenda(forTab(all, otherTypes)) : null),
    [all, otherTypes],
  );
  const otherRemaining = other ? other.progress.total - other.progress.packed : 0;

  return (
    <>
      <AgendaTile
        title="To pack today"
        today={packing.today}
        done={packing.progress.packed}
        total={packing.progress.total}
        doneWord="packed"
        emptyText="Nothing to send today"
        onSelect={onSelect}
        rows={[
          ...packing.overdue.map((entry) => ({
            entry,
            overdueTitle: `Should have gone ${formatBookingDate(entry.items[0].blockedFrom)}`,
          })),
          ...packing.toPack.map((entry) => ({ entry })),
          ...packing.packed.map((entry) => ({ entry, doneLabel: "Packed" })),
        ]}
      >
        {otherTab && other && otherRemaining > 0 && (
          <div className="border-t border-gray-100 px-4 py-2">
            <Button
              variant="ghost"
              type="button"
              onClick={otherTab.show}
              className="inline-flex items-center gap-2 text-xs text-gray-600 [@media(hover:hover)]:hover:text-gray-900"
            >
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${other.overdue.length ? "bg-secondary-pink" : "bg-amber-400"}`}
                aria-hidden="true"
              />
              <span>
                {otherTab.label}: {otherRemaining} {otherRemaining === 1 ? "order" : "orders"} still to pack today
                {other.overdue.length > 0 && ` (${other.overdue.length} overdue)`}
              </span>
              <span aria-hidden="true">→</span>
            </Button>
          </div>
        )}
      </AgendaTile>

      <AgendaTile
        title="To be returned today"
        today={returns.today}
        done={returns.progress.back}
        total={returns.progress.total}
        doneWord="back"
        emptyText="Nothing due back today"
        onSelect={onSelect}
        rows={[
          ...returns.overdue.map((entry) => ({
            entry,
            overdueTitle: `Was due back ${formatBookingDate(entry.items[0].returnDate)}`,
          })),
          ...returns.due.map((entry) => ({ entry })),
          ...returns.back.map((entry) => ({
            entry,
            doneLabel:
              entry.booking.status === BookingStatus.BeingReturned ? "On its way" : "Returned",
          })),
        ]}
      />
    </>
  );
};

export default TodayOverview;
