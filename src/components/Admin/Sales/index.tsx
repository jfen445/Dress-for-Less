import React from "react";
import { DialogTitle } from "@headlessui/react";
import { ExclamationTriangleIcon } from "@heroicons/react/24/outline";
import { useAdminBooking } from "@/context/AdminBookingContext";
import useAllDresses from "@/hooks/useAllDresses";
import { cancelSale, createLabels, updateSale } from "@/api/admin";
import Button from "@/components/Button";
import Input from "@/components/Input";
import Modal from "@/components/Modal";
import Spinner from "@/components/Spinner";
import Toast, { ToastType, ToastVariant } from "@/components/Toast";
import CreateLabelModal from "../CreateLabelModal";
import RecordSaleModal from "./RecordSaleModal";
import { Booking, BookingLineItem } from "../../../../common/types";
import {
  saleQuantitySoldDressIds,
  soldOutDressIds,
} from "../../../../lib/utils/soldOut";
import { formatBookingDate } from "../../../../lib/utils/formatBookingDate";

// Purchases, online and offline. Sales are Booking rows (kind "sale"), held
// apart from the rental tabs by AdminBookingContext.
const AdminSales = () => {
  const { sales, getBookings, isLoading } = useAdminBooking();
  const { allDresses } = useAllDresses();
  const [toast, setToast] = React.useState<ToastType>({
    message: "",
    variant: ToastVariant.SUCCESS,
    show: false,
  });
  const [recordOpen, setRecordOpen] = React.useState(false);
  const [labelOpen, setLabelOpen] = React.useState(false);
  const [toCancel, setToCancel] = React.useState<Booking | null>(null);
  const [tracking, setTracking] = React.useState<Record<string, string>>({});
  // One request per sale at a time, so a double click can't send two. Per
  // sale, so working on one row never swallows a click on another. A ref as
  // well as state: two clicks in one frame both read the same stale state.
  const [busy, setBusy] = React.useState<ReadonlySet<string>>(new Set());
  const inFlight = React.useRef(new Set<string>());
  const once = async (saleId: string, action: () => Promise<unknown>) => {
    if (inFlight.current.has(saleId)) return;
    inFlight.current.add(saleId);
    setBusy(new Set(inFlight.current));
    try {
      await action();
    } finally {
      inFlight.current.delete(saleId);
      setBusy(new Set(inFlight.current));
    }
  };

  const customerOf = (sale: Booking) => sale.user?.[0];
  const isOnline = (sale: Booking) => sale.paymentIntent !== "ADMIN_MANUAL";

  const notify = (message: string, variant = ToastVariant.SUCCESS) =>
    setToast({ message, variant, show: true });
  const failure = (err: any, fallback: string) =>
    notify(err?.response?.data?.message ?? fallback, ToastVariant.ERROR);

  // Newest first: the sale date is the item's dateBooked.
  const sorted = React.useMemo(
    () =>
      [...sales].sort((a, b) =>
        (b.items[0]?.dateBooked ?? "").localeCompare(a.items[0]?.dateBooked ?? ""),
      ),
    [sales],
  );

  const soldOut = React.useMemo(() => {
    const ids = new Set(soldOutDressIds(sales, allDresses ?? []));
    return (allDresses ?? []).filter((dress) => ids.has(dress._id));
  }, [sales, allDresses]);

  const quantitySold = React.useMemo(() => {
    const ids = new Set(saleQuantitySoldDressIds(sales, allDresses ?? []));
    return (allDresses ?? []).filter((dress) => ids.has(dress._id));
  }, [sales, allDresses]);

  // Paid online, not yet sent and without a label: what a label run is for.
  // An in-person sale has no address to post to.
  const toLabel: BookingLineItem[] = sorted
    .filter((s) => s.paymentSuccess && isOnline(s) && !s.isShipped && !s.tracking)
    .flatMap((booking) => booking.items.map((item) => ({ booking, item })));

  const setShipped = (sale: Booking, isShipped: boolean) =>
    once(sale._id!, () =>
      updateSale(sale._id!, { isShipped })
        .then(() => getBookings())
        .catch((err) => failure(err, "Couldn't update the sale")),
    );

  const saveTracking = (sale: Booking) =>
    once(sale._id!, () =>
      updateSale(sale._id!, { tracking: tracking[sale._id!] ?? "" })
        .then(() => {
          notify("Tracking saved");
          getBookings();
        })
        .catch((err) => failure(err, "Couldn't save tracking")),
    );

  const confirmCancel = () => {
    if (!toCancel) return;
    const sale = toCancel;
    return once(sale._id!, async () => {
      try {
        await cancelSale(sale._id!);
        notify("Sale cancelled. The dress is back in rental stock.");
        getBookings();
      } catch (err) {
        failure(err, "Couldn't cancel the sale");
      } finally {
        setToCancel(null);
      }
    });
  };

  const handleCreateLabels = async (lineItems: BookingLineItem[]) => {
    const ids = [...new Set(lineItems.map((li) => li.booking._id as string))];
    try {
      const { data } = await createLabels(ids);
      const results = data.results as { success: boolean; message?: string }[];
      const failed = results.filter((r) => !r.success);
      notify(
        failed.length === 0
          ? `${results.length} label${results.length === 1 ? "" : "s"} created`
          : `${results.length - failed.length} of ${results.length} labels created`,
        failed.length === 0 ? ToastVariant.SUCCESS : ToastVariant.WARNING,
      );
      getBookings();
    } catch (err) {
      failure(err, "An error occurred while creating labels");
    }
  };


  return (
    <>
      <Toast toast={toast} setToast={setToast} />
      <div className="p-4 sm:px-6 lg:px-8">
        <div className="sm:flex sm:items-center pb-4">
          <div className="sm:flex-auto">
            <h1 className="text-base font-semibold leading-6 text-gray-900">
              Sales
            </h1>
            <p className="mt-2 text-sm text-gray-700">
              Dresses bought online or recorded here. A sold copy can no longer
              be rented.
            </p>
          </div>
          <div className="mt-4 flex gap-3 sm:mt-0">
            <Button
              type="button"
              variant="tertiary"
              disabled={toLabel.length === 0}
              onClick={() => setLabelOpen(true)}
            >
              Create labels
            </Button>
            <Button type="button" onClick={() => setRecordOpen(true)}>
              Record offline sale
            </Button>
          </div>
        </div>

        {soldOut.length > 0 && (
          <div className="mb-6 rounded-md bg-amber-50 p-4 text-sm text-amber-800">
            <p className="font-medium">All copies sold - retire in Studio</p>
            <p className="mt-1">
              These are still listed on the site. Unpublish them, or set the
              listing back to Rent if you restock:{" "}
              {soldOut.map((dress) => dress.name).join(", ")}
            </p>
          </div>
        )}

        {quantitySold.length > 0 && (
          <div className="mb-6 rounded-md bg-amber-50 p-4 text-sm text-amber-800">
            <p className="font-medium">Sale quantity sold</p>
            <p className="mt-1">
              Everything you put up for sale has sold, but these are still on
              the Sale page. Set the listing back to Rent, or raise the
              quantity in Studio:{" "}
              {quantitySold.map((dress) => dress.name).join(", ")}
            </p>
          </div>
        )}

        {isLoading ? (
          <div className="flex justify-center py-10">
            <Spinner />
          </div>
        ) : sorted.length === 0 ? (
          <p className="py-10 text-center text-sm text-gray-500">No sales yet.</p>
        ) : (
          <div className="overflow-x-auto">
            {/* A floor width so phones scroll the table rather than crush its columns. */}
            <table className="w-full min-w-[60rem] divide-y divide-gray-300 text-sm">
              <thead>
                <tr className="text-left font-semibold text-gray-900">
                  <th className="py-3 pr-3">Order</th>
                  <th className="px-3 py-3">Dress</th>
                  <th className="px-3 py-3">Customer</th>
                  <th className="px-3 py-3">Address</th>
                  <th className="px-3 py-3">Sold</th>
                  <th className="px-3 py-3">Shipping</th>
                  <th className="py-3 pl-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {sorted.map((sale) => {
                  const item = sale.items[0];
                  const customer = customerOf(sale);
                  const address = item?.address;
                  return (
                    <tr key={sale._id} className="align-top">
                      <td className="py-3 pr-3 whitespace-nowrap">
                        <div className="font-medium text-gray-900">
                          {sale.orderNumber ?? "-"}
                        </div>
                        <div className="text-gray-500">
                          {!sale.paymentSuccess
                            ? "Awaiting payment"
                            : isOnline(sale)
                              ? "Online"
                              : "Offline"}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        {sale.items.map((line, index) => (
                          <div key={line._id ?? index} className="whitespace-nowrap">
                            {line.dress?.name ?? line.dressId} · {String(line.size)}{" "}
                            · ${line.price}
                          </div>
                        ))}
                        {item?.notes && (
                          <div className="mt-1 max-w-[14rem] text-gray-500">{item.notes}</div>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        {isOnline(sale) ? (
                          <>
                            <div>{customer?.name}</div>
                            <div className="text-gray-500">{customer?.email}</div>
                          </>
                        ) : (
                          // Recorded against the admin; the buyer is in the notes.
                          <div className="text-gray-500">
                            In person, recorded by {customer?.name}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-gray-700">
                        {address?.address ? (
                          <>
                            <div>
                              {address.apartment
                                ? `${address.apartment}/${address.address}`
                                : address.address}
                            </div>
                            <div className="text-gray-500">
                              {[address.suburb, address.city, address.postCode]
                                .filter(Boolean)
                                .join(", ")}
                              {address.isRuralDelivery && " (rural)"}
                            </div>
                          </>
                        ) : (
                          <span className="text-gray-400">-</span>
                        )}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        {item?.dateBooked && formatBookingDate(item.dateBooked)}
                      </td>
                      <td className="px-3 py-3">
                        {sale.paymentSuccess && (
                          <div className="space-y-2">
                            <div className="flex items-center gap-2 whitespace-nowrap">
                              <span
                                className={
                                  sale.isShipped ? "text-green-700" : "text-gray-500"
                                }
                              >
                                {sale.isShipped ? "Shipped" : "Not shipped"}
                              </span>
                              {/* Handed over in person: nothing to post. */}
                              {isOnline(sale) && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  className="text-secondary-pink"
                                  disabled={busy.has(sale._id!)}
                                  onClick={() => setShipped(sale, !sale.isShipped)}
                                >
                                  {sale.isShipped ? "Undo" : "Mark shipped"}
                                </Button>
                              )}
                            </div>
                            {isOnline(sale) && (
                              <div className="flex w-56 gap-2">
                                <Input
                                  type="text"
                                  id={`tracking-${sale._id}`}
                                  name={`tracking-${sale._id}`}
                                  aria-label="Tracking number"
                                  placeholder="Tracking"
                                  value={tracking[sale._id!] ?? sale.tracking ?? ""}
                                  onChange={(e) =>
                                    setTracking((prev) => ({
                                      ...prev,
                                      [sale._id!]: e.target.value,
                                    }))
                                  }
                                />
                                <Button
                                  type="button"
                                  variant="tertiary"
                                  disabled={
                                    busy.has(sale._id!) ||
                                    (tracking[sale._id!] ?? sale.tracking ?? "") ===
                                      (sale.tracking ?? "")
                                  }
                                  onClick={() => saveTracking(sale)}
                                >
                                  Save
                                </Button>
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3 pl-3 text-right whitespace-nowrap">
                        {sale.paymentSuccess && (
                          <Button
                            type="button"
                            variant="ghost"
                            className="text-red-600"
                            onClick={() => setToCancel(sale)}
                          >
                            Cancel sale
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <RecordSaleModal
        isOpen={recordOpen}
        setOpen={setRecordOpen}
        sales={sales}
        onRecorded={() => {
          notify("Sale recorded");
          getBookings();
        }}
      />

      <CreateLabelModal
        isOpen={labelOpen}
        setOpen={setLabelOpen}
        lineItems={toLabel}
        onCreateLabels={handleCreateLabels}
      />

      <Modal isOpen={toCancel !== null} setOpen={() => setToCancel(null)}>
        <div className="sm:flex sm:items-start">
          <div className="mx-auto flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-full bg-red-100 sm:mx-0 sm:h-10 sm:w-10">
            <ExclamationTriangleIcon className="h-6 w-6 text-red-600" aria-hidden="true" />
          </div>
          <div className="mt-3 text-center sm:ml-4 sm:mt-0 sm:text-left">
            <DialogTitle as="h3" className="text-base font-semibold text-gray-900">
              Cancel sale {toCancel?.orderNumber}?
            </DialogTitle>
            <p className="mt-2 text-sm text-gray-500">
              The dress goes back into rental stock. This does not refund the
              customer.
              {toCancel && isOnline(toCancel) && (
                <>
                  {" "}
                  If they paid online, refund them in the Stripe dashboard (
                  {toCancel.paymentIntent}).
                </>
              )}
            </p>
          </div>
        </div>
        <div className="mt-5 flex justify-end gap-3">
          <Button type="button" variant="tertiary" onClick={() => setToCancel(null)}>
            Keep sale
          </Button>
          <Button
            type="button"
            className="bg-red-600"
            disabled={toCancel !== null && busy.has(toCancel._id!)}
            onClick={confirmCancel}
          >
            Cancel sale
          </Button>
        </div>
      </Modal>
    </>
  );
};

export default AdminSales;
