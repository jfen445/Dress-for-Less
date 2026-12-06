import React from "react";
import { ChevronDownIcon } from "@heroicons/react/20/solid";
import Button from "@/components/Button";
import { AgendaEntry } from "../../../../lib/utils/todayAgenda";
import { formatBookingDate } from "../../../../lib/utils/formatBookingDate";
import { Booking } from "../../../../common/types";
import { sizedImageUrl } from "../../../../sanity/lib/image";

export type TileRow = {
  entry: AgendaEntry;
  // Shown as a pink "Overdue" badge, with `overdueTitle` as its tooltip.
  overdueTitle?: string;
  // Done rows are greyed and carry this label on the right.
  doneLabel?: string;
};

type Props = {
  title: string;
  today: string;
  done: number;
  total: number;
  doneWord: string;
  emptyText: string;
  rows: TileRow[];
  onSelect?: (booking: Booking) => void;
  // Slot between the header and the list (the other-tab indicator).
  children?: React.ReactNode;
};

// One collapsible "today" tile: header with progress, then one clickable row
// per order. Rows are listed in the order given. Starts collapsed; the header
// alone says how much is left.
const AgendaTile = ({ title, today, done, total, doneWord, emptyText, rows, onSelect, children }: Props) => {
  const [open, setOpen] = React.useState(false);
  const listId = React.useId();

  return (
    <section aria-label={title} className="mx-4 mt-4 rounded-lg border border-gray-200 sm:mx-6 lg:mx-8">
      <Button
        variant="ghost"
        type="button"
        aria-expanded={total ? open : undefined}
        aria-controls={listId}
        disabled={!total}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-3 px-4 py-3 text-left !opacity-100"
      >
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-gray-900">{title}</p>
          <p className="text-xs text-gray-500">{formatBookingDate(today)}</p>
        </div>
        {total ? (
          <div className="w-28 shrink-0 sm:w-40">
            <p className="mb-1 text-right text-xs text-gray-600">
              <span className="font-semibold tabular-nums text-gray-900">{done}</span> of{" "}
              <span className="tabular-nums">{total}</span> {doneWord}
            </p>
            <div className="h-1.5 overflow-hidden rounded-full bg-gray-100" aria-hidden="true">
              <div
                className="h-full w-full origin-left rounded-full bg-secondary-pink transition-transform duration-300 ease-out motion-reduce:transition-none"
                style={{ transform: `scaleX(${done / total})` }}
              />
            </div>
          </div>
        ) : (
          <p className="text-xs text-gray-500">{emptyText}</p>
        )}
        {total > 0 && (
          <ChevronDownIcon
            className={`h-5 w-5 shrink-0 text-gray-400 transition-transform duration-150 ease-out ${open ? "rotate-180" : ""}`}
            aria-hidden="true"
          />
        )}
      </Button>

      {children}

      {total > 0 && open && (
        <ul id={listId} className="divide-y divide-gray-100 border-t border-gray-100">
          {rows.map(({ entry, overdueTitle, doneLabel }) => {
            const id = entry.booking._id as string;
            const isDone = doneLabel !== undefined;
            return (
              <li key={id}>
                <Button
                  variant="ghost"
                  type="button"
                  onClick={() => onSelect?.(entry.booking)}
                  className="flex w-full items-center gap-3 px-4 py-2 text-left transition-colors duration-150 ease-out [@media(hover:hover)]:hover:bg-gray-50"
                >
                  <span className={`w-20 shrink-0 text-sm font-medium tabular-nums ${isDone ? "text-gray-400" : "text-gray-900"}`}>
                    {entry.booking.orderNumber ?? "—"}
                  </span>
                  <span className={`flex min-w-0 flex-1 flex-wrap gap-x-4 gap-y-1.5 text-sm ${isDone ? "text-gray-400" : "text-gray-700"}`}>
                    {entry.items.map((item, i) => {
                      const image = item.dress?.images?.[0];
                      return (
                        <span key={item._id ?? i} className="flex min-w-0 items-center gap-2">
                          {image ? (
                            <img
                              src={sizedImageUrl(image, { width: 80 })}
                              alt=""
                              loading="lazy"
                              className={`h-10 w-10 shrink-0 rounded-md bg-gray-100 object-cover ${isDone ? "opacity-50" : ""}`}
                            />
                          ) : (
                            <span className="h-10 w-10 shrink-0 rounded-md bg-gray-100" aria-hidden="true" />
                          )}
                          <span className="truncate">
                            {item.dress?.name ?? "Unknown dress"}{" "}
                            <span className="font-semibold uppercase">{String(item.size)}</span>
                          </span>
                        </span>
                      );
                    })}
                  </span>
                  {isDone && <span className="shrink-0 text-xs text-gray-400">{doneLabel}</span>}
                  {overdueTitle && (
                    <span
                      title={overdueTitle}
                      className="shrink-0 rounded bg-rose-50 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-secondary-pink"
                    >
                      Overdue
                    </span>
                  )}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};

export default AgendaTile;
