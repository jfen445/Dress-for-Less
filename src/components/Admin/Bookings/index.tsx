import {
  getAllBookings,
  createLabels,
  markBookingsDownloaded,
  getBlockOuts,
} from "@/api/admin";
import dayjs from "dayjs";
import React, { Fragment } from "react";
import {
  BlockOut,
  Booking,
  BookingLineItem,
  UserType,
} from "../../../../common/types";
import Button from "@/components/Button";
import Spinner from "@/components/Spinner";
import UserModal from "../UserModal";
import CreateBookingModal from "../CreateBookingModal";
import DeleteBookingModal from "../DeleteBookingModal";
import EditBookingModal from "../EditBookingModal";
import EmailBookingsModal from "../EmailBookingsModal";
import DownloadBookingsModal from "../DownloadBookingsModal";
import CreateLabelModal from "../CreateLabelModal";
import BookingHistoryModal from "../BookingHistoryModal";
import { auckland } from "../../../../lib/utils/timezone";
import { formatBookingDate } from "../../../../lib/utils/formatBookingDate";
import {
  DELIVERY_TAB_DAY_GROUPS,
  PICKUP_TAB_DAY_GROUPS,
  partitionThisWeek,
} from "../../../../lib/utils/bookingDayGroups";
import {
  MagnifyingGlassIcon,
  PencilSquareIcon,
  TrashIcon,
} from "@heroicons/react/24/outline";
import { updateBooking } from "@/api/booking";
import { BookingStatus } from "../../../../common/enums/BookingStatus";
import { sizedImageUrl } from "../../../../sanity/lib/image";
import { getStatusColour } from "../../../../lib/utils/bookingStatusColors";
import Toast, { ToastType, ToastVariant } from "@/components/Toast";
import { useAdminBooking } from "@/context/AdminBookingContext";
import { DeliveryType } from "../../../../common/enums/DeliveryType";
import AdminBookingsCalendar from "@/components/Admin/BookingsCalendar";
import TodayOverview, { OtherTab } from "@/components/Admin/TodayOverview";

const bookingRowId = (id: string) => `booking-row-${id}`;

type AdminBookingsProps = {
  deliveryType: DeliveryType[];
  otherTab?: OtherTab;
};

const AdminBookings = ({ deliveryType, otherTab }: AdminBookingsProps) => {
  const {
    bookings,
    thisWeekBookings,
    pastBookings,
    isLoading,
    getBookings,
    updateBookingStatus,
    removeBooking,
  } = useAdminBooking();
  const [isError, setIsError] = React.useState<boolean>(false);
  const [toast, setToast] = React.useState<ToastType>({
    message: "",
    variant: ToastVariant.WARNING,
    show: false,
  });
  const [selectedUser, setSelectedUser] = React.useState<UserType | null>(null);
  const [userModalOpen, setUserModalOpen] = React.useState<boolean>(false);
  const [createModalOpen, setCreateModalOpen] = React.useState<boolean>(false);
  const [emailModalOpen, setEmailModalOpen] = React.useState<boolean>(false);
  const [downloadModalOpen, setDownloadModalOpen] =
    React.useState<boolean>(false);
  const [createLabelModalOpen, setCreateLabelModalOpen] =
    React.useState<boolean>(false);
  const [deleteModalOpen, setDeleteModalOpen] = React.useState<boolean>(false);
  const [bookingToDelete, setBookingToDelete] = React.useState<Booking | null>(
    null,
  );
  const [editModalOpen, setEditModalOpen] = React.useState<boolean>(false);
  const [bookingToEdit, setBookingToEdit] = React.useState<Booking | null>(
    null,
  );

  const [searchQuery, setSearchQuery] = React.useState<string>("");
  const [isSearchOpen, setIsSearchOpen] = React.useState<boolean>(false);
  const searchContainerRef = React.useRef<HTMLDivElement>(null);
  const [historyModalOpen, setHistoryModalOpen] =
    React.useState<boolean>(false);
  const [historyTarget, setHistoryTarget] = React.useState<{
    title: string;
    subtitle?: string;
    image?: string;
    lineItems: BookingLineItem[];
    hideDressColumn?: boolean;
    blockOuts?: BlockOut[];
  } | null>(null);
  const [blockOuts, setBlockOuts] = React.useState<BlockOut[]>([]);

  React.useEffect(() => {
    getBlockOuts()
      .then((res) => setBlockOuts(res.data as BlockOut[]))
      .catch(() => {});
  }, []);

  const [collapsedDayGroups, setCollapsedDayGroups] = React.useState<
    Set<string>
  >(new Set());
  const [showPrevious, setShowPrevious] = React.useState<boolean>(true);
  const [showUpcoming, setShowUpcoming] = React.useState<boolean>(true);

  const [expandedBookingId, setExpandedBookingId] = React.useState<
    string | null
  >(null);
  const [selectedStatuses, setSelectedStatuses] = React.useState<
    BookingStatus[]
  >(Object.values(BookingStatus).filter((s) => s !== BookingStatus.Returned));

  const [enlargedImage, setEnlargedImage] = React.useState<{
    src: string;
    alt: string;
  } | null>(null);
  const [isEnlargedImageVisible, setIsEnlargedImageVisible] =
    React.useState<boolean>(false);

  const openEnlargedImage = (src?: string, alt?: string) => {
    if (!src) return;
    setEnlargedImage({ src, alt: alt ?? "" });
  };

  const closeEnlargedImage = () => {
    setIsEnlargedImageVisible(false);
    setTimeout(() => setEnlargedImage(null), 200);
  };

  React.useEffect(() => {
    if (!enlargedImage) return;
    const frame = requestAnimationFrame(() => setIsEnlargedImageVisible(true));
    return () => cancelAnimationFrame(frame);
  }, [enlargedImage]);

  React.useEffect(() => {
    if (!enlargedImage) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeEnlargedImage();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [enlargedImage]);

  const toggleRow = (id: string) => {
    setExpandedBookingId(expandedBookingId === id ? null : id);
  };

  const toggleDayGroup = (id: string) => {
    setCollapsedDayGroups((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleStatus = (status: BookingStatus) => {
    setSelectedStatuses((prev) =>
      prev.includes(status)
        ? prev.filter((s) => s !== status)
        : [...prev, status],
    );
  };

  const closeSearch = React.useCallback(() => {
    setIsSearchOpen(false);
    setSearchQuery("");
  }, []);

  React.useEffect(() => {
    if (!isSearchOpen) return;
    const handler = (e: MouseEvent) => {
      if (!searchContainerRef.current?.contains(e.target as Node)) {
        closeSearch();
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [isSearchOpen, closeSearch]);

  const allBookingsHistory = React.useMemo(
    () => [...thisWeekBookings, ...bookings, ...pastBookings],
    [thisWeekBookings, bookings, pastBookings],
  );

  const dressSearchResults = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const seen = new Set<string>();
    const results: {
      dressId: string;
      name: string;
      brand: string;
      image?: string;
    }[] = [];
    for (const booking of allBookingsHistory) {
      for (const item of booking.items) {
        const dress = item.dress;
        if (!dress || seen.has(item.dressId)) continue;
        if (
          dress.name?.toLowerCase().includes(q) ||
          dress.brand?.toLowerCase().includes(q)
        ) {
          seen.add(item.dressId);
          results.push({
            dressId: item.dressId,
            name: dress.name,
            brand: dress.brand,
            image: dress.images?.[0],
          });
        }
      }
    }
    return results.slice(0, 8);
  }, [allBookingsHistory, searchQuery]);

  const userSearchResults = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const seen = new Set<string>();
    const results: { userId: string; name?: string; email?: string }[] = [];
    for (const booking of allBookingsHistory) {
      const user = (booking as any).user?.[0];
      const userId = booking.userId;
      if (!user || seen.has(userId)) continue;
      if (
        user.name?.toLowerCase().includes(q) ||
        user.email?.toLowerCase().includes(q)
      ) {
        seen.add(userId);
        results.push({ userId, name: user.name, email: user.email });
      }
    }
    return results
      .sort((a, b) => (a.name ?? "").localeCompare(b.name ?? ""))
      .slice(0, 8);
  }, [allBookingsHistory, searchQuery]);

  const orderSearchResults = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return allBookingsHistory
      .filter((booking) => booking.orderNumber?.toLowerCase().includes(q))
      .slice(0, 8);
  }, [allBookingsHistory, searchQuery]);

  const openDressHistory = (
    dressId: string,
    name: string,
    brand?: string,
    image?: string,
  ) => {
    const lineItems: BookingLineItem[] = [];
    for (const booking of allBookingsHistory) {
      for (const item of booking.items) {
        if (item.dressId === dressId) lineItems.push({ booking, item });
      }
    }
    setHistoryTarget({
      title: name,
      subtitle: brand,
      image,
      lineItems,
      hideDressColumn: true,
      blockOuts: blockOuts.filter((b) => b.dressId === dressId),
    });
    setHistoryModalOpen(true);
    closeSearch();
  };

  const openUserHistory = (userId: string, name?: string, email?: string) => {
    const lineItems: BookingLineItem[] = [];
    for (const booking of allBookingsHistory) {
      if (booking.userId !== userId) continue;
      for (const item of booking.items) lineItems.push({ booking, item });
    }
    setHistoryTarget({
      title: name || email || "User",
      subtitle: name ? email : undefined,
      lineItems,
    });
    setHistoryModalOpen(true);
    closeSearch();
  };

  // Set by the "To pack today" overview: undo whatever is hiding the row, then
  // the effect below scrolls to it once rendered. A fresh object per click, so
  // clicking the same order again scrolls again.
  const [revealed, setRevealed] = React.useState<{ id: string } | null>(null);
  const revealedId = revealed?.id;

  const revealBooking = (booking: Booking) => {
    const id = booking._id as string;
    setShowUpcoming(true);
    setShowPrevious(true);
    setCollapsedDayGroups((prev) => {
      const group = dayGroups.find((g) => g.bookings.some((b) => b._id === id));
      if (!group || !prev.has(group.id)) return prev;
      const next = new Set(prev);
      next.delete(group.id);
      return next;
    });
    const status = booking.status as BookingStatus;
    setSelectedStatuses((prev) =>
      prev.length && !prev.includes(status) ? [...prev, status] : prev,
    );
    setExpandedBookingId(id);
    setRevealed({ id });
  };

  React.useEffect(() => {
    if (!revealed) return;
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    document
      .getElementById(bookingRowId(revealed.id))
      ?.scrollIntoView?.({ behavior: reduceMotion ? "auto" : "smooth", block: "center" });
    const timer = setTimeout(() => setRevealed(null), 2000);
    return () => clearTimeout(timer);
  }, [revealed]);

  const openOrder = (booking: Booking) => {
    setBookingToEdit(booking);
    setEditModalOpen(true);
    closeSearch();
  };

  const filteredBookings = React.useMemo(() => {
    let result = bookings;
    if (deliveryType?.length)
      result = result.filter((b) =>
        b.items.some((item) =>
          deliveryType.includes(item.deliveryType as DeliveryType),
        ),
      );
    if (selectedStatuses.length)
      result = result.filter((b) =>
        selectedStatuses.includes(b.status as BookingStatus),
      );
    return result;
  }, [bookings, deliveryType, selectedStatuses]);

  const filteredThisWeekBookings = React.useMemo(() => {
    let result = thisWeekBookings;
    if (deliveryType?.length)
      result = result.filter((b) =>
        b.items.some((item) =>
          deliveryType.includes(item.deliveryType as DeliveryType),
        ),
      );
    if (selectedStatuses.length)
      result = result.filter((b) =>
        selectedStatuses.includes(b.status as BookingStatus),
      );
    return result;
  }, [thisWeekBookings, deliveryType, selectedStatuses]);

  const filteredPastBookings = React.useMemo(() => {
    let result = pastBookings;
    if (deliveryType?.length)
      result = result.filter((b) =>
        b.items.some((item) =>
          deliveryType.includes(item.deliveryType as DeliveryType),
        ),
      );
    if (selectedStatuses.length)
      result = result.filter((b) =>
        selectedStatuses.includes(b.status as BookingStatus),
      );
    return result;
  }, [pastBookings, deliveryType, selectedStatuses]);

  const dayGroupDefs = deliveryType?.includes(DeliveryType.Delivery)
    ? DELIVERY_TAB_DAY_GROUPS
    : PICKUP_TAB_DAY_GROUPS;

  const thisWeekPartition = React.useMemo(
    () => partitionThisWeek(filteredThisWeekBookings, dayGroupDefs),
    [filteredThisWeekBookings, dayGroupDefs],
  );

  const { dayGroups, demotedToPrevious } = thisWeekPartition;

  const displayedPastBookings = React.useMemo(
    () => [...demotedToPrevious].reverse().concat(filteredPastBookings),
    [demotedToPrevious, filteredPastBookings],
  );

  const thisWeekLineItems = React.useMemo(
    () =>
      filteredThisWeekBookings.flatMap((booking) =>
        booking.items.map((item) => ({ booking, item })),
      ),
    [filteredThisWeekBookings],
  );

  // "bookings" (from context) is everything after this Sunday, unbounded —
  // narrow it to just next week's Monday-Sunday window for the label picker.
  const nextWeekLineItems = React.useMemo(() => {
    const now = auckland.now();
    const currentSunday = (
      now.day() === 0 ? now : now.add(7 - now.day(), "day")
    ).endOf("day");
    const nextSunday = currentSunday.add(7, "day");

    let result = bookings.filter((b) => {
      const date = auckland.toZone(b.items[0]?.dateBooked);
      return date.isAfter(currentSunday) && date.isBefore(nextSunday);
    });

    if (deliveryType?.length)
      result = result.filter((b) =>
        b.items.some((item) =>
          deliveryType.includes(item.deliveryType as DeliveryType),
        ),
      );
    if (selectedStatuses.length)
      result = result.filter((b) =>
        selectedStatuses.includes(b.status as BookingStatus),
      );

    return result.flatMap((booking) =>
      booking.items.map((item) => ({ booking, item })),
    );
  }, [bookings, deliveryType, selectedStatuses]);

  const twoWeekLineItems = React.useMemo(
    () => [...thisWeekLineItems, ...nextWeekLineItems],
    [thisWeekLineItems, nextWeekLineItems],
  );

  const handleCreateLabels = async (lineItemsToLabel: BookingLineItem[]) => {
    const bookingIds = [
      ...new Set(lineItemsToLabel.map((li) => li.booking._id as string)),
    ];

    try {
      const { data } = await createLabels(bookingIds);
      const results = data.results as {
        bookingId: string;
        success: boolean;
        consignmentId?: string;
        message?: string;
      }[];
      const successCount = results.filter((r) => r.success).length;
      const failures = results.filter((r) => !r.success);

      if (failures.length === 0) {
        setToast({
          message: `${successCount} label${successCount === 1 ? "" : "s"} created successfully`,
          variant: ToastVariant.SUCCESS,
          show: true,
        });
      } else {
        setToast({
          message: `${successCount} of ${results.length} labels created. Failed: ${failures
            .map((f) => f.message ?? f.bookingId)
            .join(", ")}`,
          variant: ToastVariant.WARNING,
          show: true,
        });
      }

      getBookings();
    } catch (err) {
      setToast({
        message: "An error occurred while creating labels",
        variant: ToastVariant.WARNING,
        show: true,
      });
    }
  };

  const handleDownloadBookings = async (
    lineItemsToExport: BookingLineItem[],
  ) => {
    downloadCSV(
      convertToCSV(extractObj(lineItemsToExport) ?? []),
      "bookings.csv",
    );

    const bookingIds = [
      ...new Set(lineItemsToExport.map((li) => li.booking._id as string)),
    ];

    try {
      await markBookingsDownloaded(bookingIds);
      getBookings();
    } catch {
      // Best-effort — the CSV has already downloaded, so just skip refreshing
      // the "already downloaded" indicator rather than surfacing an error.
    }
  };

  const updateCurrentBooking = async (
    bookingId: string,
    bookingStatus: BookingStatus,
  ) => {
    await updateBooking(bookingId, { status: bookingStatus })
      .then(() => updateBookingStatus(bookingId, bookingStatus))
      .catch(() =>
        setToast({
          message: "An error occurred while updating booking status",
          variant: ToastVariant.WARNING,
          show: true,
        }),
      );
  };

  type ObjectArray = Record<string, any>[];

  const convertToCSV = (objArray: ObjectArray): string => {
    const array =
      typeof objArray !== "object" ? JSON.parse(objArray) : objArray;

    // Helper function to flatten the object
    function flattenObject(ob: Record<string, any>): Record<string, any> {
      const toReturn: Record<string, any> = {};

      for (const i in ob) {
        if (!ob.hasOwnProperty(i)) continue;

        if (typeof ob[i] === "object" && ob[i] !== null) {
          const flatObject = flattenObject(ob[i]);
          for (const x in flatObject) {
            if (!flatObject.hasOwnProperty(x)) continue;
            toReturn[`${i}.${x}`] = flatObject[x];
          }
        } else {
          toReturn[i] = ob[i];
        }
      }
      return toReturn;
    }

    // Every value is wrapped in quotes, so a quote inside one has to be doubled
    // (RFC 4180) or it terminates the field early — customer instructions like
    // `put "Amy Emery" as the name` used to break NZ Post's importer. Newlines
    // are legal inside a quoted field but not every importer accepts them, so
    // collapse them to spaces.
    const escapeField = (value: unknown): string =>
      `"${String(value ?? "")
        .replace(/"/g, '""')
        .replace(/\r?\n/g, " ")}"`;

    // Extract keys (headers) and rows (values)
    const headers = Object.keys(flattenObject(array[0]));
    const csv = [
      headers.join(","), // Header row
      ...array.map((item: Record<string, any>) => {
        const flatItem = flattenObject(item);
        return headers.map((header) => escapeField(flatItem[header])).join(",");
      }),
    ].join("\r\n");

    return csv;
  };

  const downloadCSV = (csv: string, filename: string): void => {
    const csvFile = new Blob([csv], { type: "text/csv" });
    const downloadLink = document.createElement("a");

    downloadLink.download = filename;
    downloadLink.href = window.URL.createObjectURL(csvFile);
    downloadLink.style.display = "none";
    document.body.appendChild(downloadLink);
    downloadLink.click();
    document.body.removeChild(downloadLink);
  };

  const getCarrierProductCode = (city?: string): string =>
    city?.trim().toLowerCase() === "auckland" ? "CPOLP" : "CPOLTPA4";

  // One row per booking, not per dress: a three-dress order ships as one parcel
  // and needs one label. This mirrors the "Create label" button, which already
  // posts one consignment per booking (pages/api/admin/labels.ts).
  //
  // Address and instructions live on the item, so a booking's items can in
  // principle disagree. We take the address from the first item that has one —
  // skipping Pickup items, which carry none — and join every distinct
  // instruction so nothing a customer wrote is dropped on the floor.
  const extractObj = (lineItems: BookingLineItem[]) => {
    const byBooking = new Map<string, BookingLineItem[]>();
    lineItems?.forEach((li) => {
      const id = String(li.booking._id);
      byBooking.set(id, [...(byBooking.get(id) ?? []), li]);
    });

    return [...byBooking.values()].map((items) => {
      const booking = items[0].booking;
      const address = items.find((li) => li.item.address)?.item.address;
      const instructions = [
        ...new Set(
          items
            .map((li) => li.item.instructions?.trim())
            .filter((text): text is string => Boolean(text)),
        ),
      ].join("; ");

      return {
        OrderNumber: booking.orderNumber ?? "",
        Name: booking.user ? booking.user[0].name : "",
        Email: booking.user ? booking.user[0].email : "",
        Company: address?.company ?? "",
        Building: address?.apartment ?? "",
        Street: address?.address ?? "",
        Suburb: address?.suburb ?? "",
        City: address?.city ?? "",
        Postcode: address?.postCode ?? "",
        Country: address?.country ?? "",
        Instructions: instructions,
        CarrierProductCode: getCarrierProductCode(address?.city),
      };
    });
  };

  const Dropdown = ({
    bookingId,
    initialStatus,
  }: {
    bookingId: string;
    initialStatus: BookingStatus;
  }) => {
    const [status, setStatus] = React.useState<BookingStatus>(
      initialStatus ?? BookingStatus.NA,
    );

    const handleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
      const newStatus = e.target.value as BookingStatus;
      setStatus(newStatus);
      updateCurrentBooking(bookingId, newStatus);
    };
    return (
      <div>
        {/* <label
          htmlFor="location"
          className="block text-sm font-medium leading-6 text-gray-900 mt-4"
        >
          Select a status
        </label> */}
        <select
          id="status"
          name="status"
          value={status}
          onChange={handleChange}
          onClick={(e) => e.stopPropagation()}
          className={`mt-2 block w-full rounded-md border-0 py-1.5 pl-3 pr-10 text-gray-900 ring-1 ring-inset ring-gray-300 sm:text-sm sm:leading-6 ${getStatusColour(status)}`}
        >
          {Object.values(BookingStatus).map((status) => (
            <option
              key={status}
              value={status}
              style={getStatusOptionStyle(status)}
            >
              {status}
            </option>
          ))}
        </select>
      </div>
    );
  };

  const getStatusOptionStyle = (status: BookingStatus): React.CSSProperties => {
    switch (status) {
      case BookingStatus.BeingReturned:
        return { backgroundColor: "#e9d5ff", color: "#581c87" };
      case BookingStatus.Washing:
        return { backgroundColor: "#bfdbfe", color: "#1e3a8a" };
      case BookingStatus.Drying:
        return { backgroundColor: "#d9f99d", color: "#365314" };
      case BookingStatus.Packed:
        return { backgroundColor: "#86efac", color: "#052e16" };
      case BookingStatus.Delayed:
        return { backgroundColor: "#fecaca", color: "#7f1d1d" };
      case BookingStatus.Reparing:
        return { backgroundColor: "#e7e5e4", color: "#1c1917" };
      case BookingStatus.Returned:
        return { backgroundColor: "#99f6e4", color: "#134e4a" };
      case BookingStatus.NA:
      default:
        return { backgroundColor: "#e5e7eb", color: "#111827" };
    }
  };

  const getStatusBgColour = (status: BookingStatus) => {
    switch (status) {
      case BookingStatus.BeingReturned:
        return "bg-purple-100";
      case BookingStatus.Washing:
        return "bg-blue-100";
      case BookingStatus.Drying:
        return "bg-lime-100";
      case BookingStatus.Packed:
        return "bg-green-200";
      case BookingStatus.Delayed:
        return "bg-red-100";
      case BookingStatus.Reparing:
        return "bg-stone-100";
      case BookingStatus.Returned:
        return "bg-teal-100";
      case BookingStatus.NA:
      default:
        return "bg-gray-100";
    }
  };

  // stopPropagation: the row's own click toggles the expanded detail.
  const renderDressNameLink = (item: any) => {
    if (!item?.dress) return null;
    return (
      <Button
        type="button"
        variant="ghost"
        title="View dress history"
        onClick={(e) => {
          e.stopPropagation();
          openDressHistory(
            item.dressId,
            item.dress.name,
            item.dress.brand,
            item.dress.images?.[0],
          );
        }}
        className="text-left hover:text-secondary-pink hover:underline"
      >
        {item.dress.name}
      </Button>
    );
  };

  const renderBookingRow = (bookingList: Booking[], isUpcoming: boolean) => {
    return (
      <>
        {bookingList?.map((currentBooking: any) => {
          const primaryItem = currentBooking.items[0];
          const additionalItems = currentBooking.items.slice(1);

          return (
            <Fragment key={currentBooking._id}>
              {/* Main row */}
              <tr
                id={bookingRowId(currentBooking._id)}
                className={`cursor-pointer ${getStatusBgColour(currentBooking.status)} ${
                  revealedId === currentBooking._id ? "ring-2 ring-inset ring-secondary-pink" : ""
                }`}
                onClick={() => toggleRow(currentBooking._id)}
              >
                <td className="whitespace-nowrap py-5 pl-4 pr-3 text-sm text-gray-500 sm:pl-0">
                  {currentBooking.orderNumber}
                </td>

                <td className="px-3 py-5 text-sm">
                  <div className="flex items-center">
                    <img
                      src={sizedImageUrl(primaryItem?.dress?.images[0], {
                        width: 88,
                      })}
                      alt={primaryItem?.dress?.name ?? ""}
                      className="h-11 w-11 rounded-full cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        setUserModalOpen(true);
                        setSelectedUser(currentBooking.user?.[0]);
                      }}
                    />
                    <div className="ml-4">
                      {renderDressNameLink(primaryItem)}
                      <div className="text-gray-500">
                        {primaryItem?.dress?.brand}
                      </div>
                    </div>
                  </div>

                  {additionalItems.length > 0 && (
                    <div className="mt-3 space-y-2 border-t border-gray-100 pt-3">
                      {additionalItems.map((item: any) => (
                        <div key={item._id} className="flex items-center">
                          <img
                            src={sizedImageUrl(item.dress?.images?.[0], {
                              width: 88,
                            })}
                            alt={item.dress?.name ?? ""}
                            className="h-11 w-11 rounded-full cursor-pointer"
                          />
                          <div className="ml-4">
                            {renderDressNameLink(item)}
                            <div className="text-gray-500">
                              {item.dress?.brand}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </td>

                <td className="px-3 py-5 text-sm text-gray-500">
                  <div>{primaryItem?.size}</div>
                  {additionalItems.length > 0 && (
                    <div className="mt-3 space-y-2 border-t border-gray-100 pt-3">
                      {additionalItems.map((item: any) => (
                        <div key={item._id}>{item.size}</div>
                      ))}
                    </div>
                  )}
                </td>

                <td className="px-3 py-5 text-sm">
                  <div className="font-medium">
                    {currentBooking.user[0]?.name}
                  </div>
                  <div className="text-gray-500">
                    {currentBooking.user[0]?.email}
                  </div>
                </td>

                <td className="px-3 py-5 text-sm text-gray-500">
                  {formatBookingDate(primaryItem?.dateBooked)}
                </td>

                <td className="px-3 py-5 text-sm">
                  <Dropdown
                    bookingId={currentBooking._id}
                    initialStatus={currentBooking.status}
                  />
                </td>

                <td
                  className="px-3 py-5 text-sm text-gray-700"
                  onClick={(e) => e.stopPropagation()}
                >
                  {isUpcoming ? (
                    <label className="flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={currentBooking.status === BookingStatus.Packed}
                        onChange={(e) => {
                          if (e.target.checked) {
                            updateCurrentBooking(
                              currentBooking._id,
                              BookingStatus.Packed,
                            );
                          }
                        }}
                        className="rounded border-gray-300 text-pink-600"
                      />
                      Packed
                    </label>
                  ) : (
                    <label className="flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={
                          currentBooking.status === BookingStatus.Returned
                        }
                        onChange={(e) => {
                          if (e.target.checked) {
                            updateCurrentBooking(
                              currentBooking._id,
                              BookingStatus.Returned,
                            );
                          }
                        }}
                        className="rounded border-gray-300 text-pink-600"
                      />
                      Returned
                    </label>
                  )}
                </td>
              </tr>

              {/* EXPANDED CONTENT ROW — full detail for every item in this order */}
              {expandedBookingId === currentBooking._id && (
                <tr>
                  <td colSpan={8} className="bg-gray-50 p-6">
                    <div className="mb-6 flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        title="Edit booking"
                        onClick={(e) => {
                          e.stopPropagation();
                          setBookingToEdit(currentBooking);
                          setEditModalOpen(true);
                        }}
                        className="rounded-md p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-700"
                      >
                        <PencilSquareIcon className="h-5 w-5" />
                        <span className="sr-only">Edit</span>
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        title="Delete booking"
                        onClick={(e) => {
                          e.stopPropagation();
                          setBookingToDelete(currentBooking);
                          setDeleteModalOpen(true);
                        }}
                        className="rounded-md p-1.5 text-gray-500 hover:bg-red-50 hover:text-red-600"
                      >
                        <TrashIcon className="h-5 w-5" />
                        <span className="sr-only">Delete</span>
                      </Button>
                    </div>
                    <div className="space-y-6">
                      {currentBooking.items.map((item: any, index: number) => (
                        <div
                          key={item._id ?? index}
                          className={`flex space-x-6 ${index > 0 ? "border-t border-gray-200 pt-6" : ""}`}
                        >
                          <img
                            src={sizedImageUrl(item.dress?.images?.[0], {
                              width: 320,
                            })}
                            alt={item.dress?.name ?? ""}
                            className="h-40 w-40 rounded-lg object-cover cursor-zoom-in transition-transform hover:scale-105"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEnlargedImage(
                                item.dress?.images?.[0],
                                item.dress?.name,
                              );
                            }}
                          />

                          <div className="space-y-4 flex-1">
                            <h3 className="font-semibold text-gray-900">
                              {item.dress?.name}
                            </h3>

                            <p className="text-sm">{item.dress?.brand}</p>

                            {index === 0 && (
                              <p>
                                <span className="font-medium">Booked by:</span>{" "}
                                {currentBooking.user?.[0]?.name}
                              </p>
                            )}

                            <p>
                              <span className="font-medium">Size:</span>{" "}
                              {item.size}
                            </p>

                            <p>
                              <span className="font-medium">Date booked:</span>{" "}
                              {dayjs(item.dateBooked).format("MMMM D, YYYY")}
                            </p>

                            <p>
                              <span className="font-medium">Delivery:</span>{" "}
                              {item.deliveryType}
                            </p>

                            {item.address && (
                              <p>
                                <span className="font-medium">Address:</span>{" "}
                                {item.address.apartment
                                  ? `${item.address.apartment}/${item.address.address}`
                                  : item.address.address}
                                {", "}
                                {item.address.city}, {item.address.country},{" "}
                                {item.address.postCode}
                              </p>
                            )}

                            {item.instructions && (
                              <p>
                                <span className="font-medium">
                                  Instructions:
                                </span>{" "}
                                {item.instructions}
                              </p>
                            )}

                            {item.notes && (
                              <p>
                                <span className="font-medium">Notes:</span>{" "}
                                {item.notes}
                              </p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </td>
                </tr>
              )}
            </Fragment>
          );
        })}
      </>
    );
  };

  return (
    <>
      {enlargedImage && (
        <div
          className={`fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 transition-opacity duration-200 ease-out ${
            isEnlargedImageVisible ? "opacity-100" : "opacity-0"
          }`}
          onClick={closeEnlargedImage}
        >
          <img
            src={sizedImageUrl(enlargedImage.src, { width: 1200 })}
            alt={enlargedImage.alt}
            className={`max-h-[85vh] max-w-[90vw] rounded-lg object-contain shadow-2xl transition-all duration-200 ease-out ${
              isEnlargedImageVisible
                ? "scale-100 opacity-100"
                : "scale-90 opacity-0"
            }`}
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
      <Toast toast={toast} setToast={setToast} />
      <UserModal
        isOpen={userModalOpen}
        setOpen={setUserModalOpen}
        user={selectedUser}
      ></UserModal>
      <CreateBookingModal
        isOpen={createModalOpen}
        setOpen={setCreateModalOpen}
        defaultDeliveryType={deliveryType?.[0]}
        onCreated={() => {
          getBookings();
          setToast({
            message: "Booking created successfully",
            variant: ToastVariant.SUCCESS,
            show: true,
          });
        }}
      />
      <EmailBookingsModal
        isOpen={emailModalOpen}
        setOpen={setEmailModalOpen}
        lineItems={twoWeekLineItems}
        onSent={(message) => {
          getBookings();
          setToast({ message, variant: ToastVariant.SUCCESS, show: true });
        }}
        onError={(message) => {
          // Refetched here too: a partial send reports as a warning, and the
          // orders that did go out have already been stamped.
          getBookings();
          setToast({ message, variant: ToastVariant.WARNING, show: true });
        }}
      />
      <DownloadBookingsModal
        isOpen={downloadModalOpen}
        setOpen={setDownloadModalOpen}
        lineItems={twoWeekLineItems}
        onDownload={handleDownloadBookings}
      />
      <CreateLabelModal
        isOpen={createLabelModalOpen}
        setOpen={setCreateLabelModalOpen}
        lineItems={twoWeekLineItems}
        onCreateLabels={handleCreateLabels}
      />
      <BookingHistoryModal
        isOpen={historyModalOpen}
        setOpen={setHistoryModalOpen}
        title={historyTarget?.title ?? ""}
        subtitle={historyTarget?.subtitle}
        image={historyTarget?.image}
        lineItems={historyTarget?.lineItems ?? []}
        hideDressColumn={historyTarget?.hideDressColumn}
        blockOuts={historyTarget?.blockOuts}
      />
      <DeleteBookingModal
        isOpen={deleteModalOpen}
        setOpen={setDeleteModalOpen}
        booking={bookingToDelete}
        onDeleted={(bookingId) => {
          removeBooking(bookingId);
          if (expandedBookingId === bookingId) setExpandedBookingId(null);
          setToast({
            message: "Booking deleted successfully",
            variant: ToastVariant.SUCCESS,
            show: true,
          });
        }}
        onError={(message) =>
          setToast({ message, variant: ToastVariant.WARNING, show: true })
        }
      />
      <EditBookingModal
        isOpen={editModalOpen}
        setOpen={setEditModalOpen}
        booking={bookingToEdit}
        onEdited={() => {
          getBookings();
          setToast({
            message: "Booking updated successfully",
            variant: ToastVariant.SUCCESS,
            show: true,
          });
        }}
        onError={(message) =>
          setToast({ message, variant: ToastVariant.WARNING, show: true })
        }
      />
      <TodayOverview
        deliveryType={deliveryType}
        otherTab={otherTab}
        onSelect={revealBooking}
      />
      <AdminBookingsCalendar deliveryType={deliveryType} />
      <div className="p-4 sm:px-6 lg:px-8">
        <div className="sm:flex sm:items-center">
          <div className="sm:flex-auto">
            <h1 className="text-base font-semibold leading-6 text-gray-900">
              Bookings
            </h1>
            <p className="mt-2 text-sm text-gray-700">
              A list of all the bookings in the system.
            </p>
          </div>
          <div
            ref={searchContainerRef}
            className="relative mt-4 sm:mt-0 sm:ml-4 sm:mr-4"
          >
            <div className="relative">
              <MagnifyingGlassIcon className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setIsSearchOpen(true);
                }}
                onFocus={() => setIsSearchOpen(true)}
                onKeyDown={(e) => e.key === "Escape" && closeSearch()}
                placeholder="Search dress, customer, or order #..."
                className="w-64 rounded-md border-0 py-1.5 pl-8 pr-3 text-sm text-gray-900 ring-1 ring-inset ring-gray-300 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-pink-500"
              />
            </div>

            {isSearchOpen && searchQuery.trim().length > 0 && (
              <div className="absolute right-0 top-full z-20 mt-1 w-96 rounded-md bg-white shadow-lg ring-1 ring-black ring-opacity-5">
                {dressSearchResults.length === 0 &&
                userSearchResults.length === 0 &&
                orderSearchResults.length === 0 ? (
                  <p className="px-4 py-3 text-sm text-gray-500">
                    No dresses, customers, or orders found.
                  </p>
                ) : (
                  <>
                    {orderSearchResults.length > 0 && (
                      <div className="py-2">
                        <p className="px-4 pb-1 text-xs font-semibold uppercase text-gray-400">
                          Orders
                        </p>
                        <ul>
                          {orderSearchResults.map((booking) => (
                            <li key={booking._id}>
                              <Button
                                type="button"
                                variant="ghost"
                                onClick={() => openOrder(booking)}
                                className="flex w-full flex-col items-start px-4 py-2 text-left hover:bg-gray-50"
                              >
                                <p className="truncate text-sm font-medium text-gray-900">
                                  {booking.orderNumber}
                                </p>
                                <p className="truncate text-xs text-gray-500">
                                  {(booking as any).user?.[0]?.name}
                                </p>
                              </Button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {dressSearchResults.length > 0 && (
                      <div className="py-2">
                        <p className="px-4 pb-1 text-xs font-semibold uppercase text-gray-400">
                          Dresses
                        </p>
                        <ul>
                          {dressSearchResults.map((dress) => (
                            <li key={dress.dressId}>
                              <Button
                                type="button"
                                variant="ghost"
                                onClick={() =>
                                  openDressHistory(
                                    dress.dressId,
                                    dress.name,
                                    dress.brand,
                                    dress.image,
                                  )
                                }
                                className="flex w-full items-center gap-3 px-4 py-2 text-left hover:bg-gray-50"
                              >
                                {dress.image && (
                                  <img
                                    src={sizedImageUrl(dress.image, {
                                      width: 64,
                                    })}
                                    alt={dress.name}
                                    className="h-8 w-8 flex-shrink-0 rounded-full object-cover"
                                  />
                                )}
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-medium text-gray-900">
                                    {dress.name}
                                  </p>
                                  <p className="truncate text-xs text-gray-500">
                                    {dress.brand}
                                  </p>
                                </div>
                              </Button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {userSearchResults.length > 0 && (
                      <div className="border-t border-gray-100 py-2">
                        <p className="px-4 pb-1 text-xs font-semibold uppercase text-gray-400">
                          Customers
                        </p>
                        <ul>
                          {userSearchResults.map((user) => (
                            <li key={user.userId}>
                              <Button
                                type="button"
                                variant="ghost"
                                onClick={() =>
                                  openUserHistory(
                                    user.userId,
                                    user.name,
                                    user.email,
                                  )
                                }
                                className="flex w-full flex-col items-start px-4 py-2 text-left hover:bg-gray-50"
                              >
                                <p className="truncate text-sm font-medium text-gray-900">
                                  {user.name}
                                </p>
                                <p className="truncate text-xs text-gray-500">
                                  {user.email}
                                </p>
                              </Button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
          <div className="mt-4 flex flex-wrap gap-2 sm:mt-0">
            <Button onClick={() => setEmailModalOpen(true)}>Email</Button>
            <Button onClick={() => setCreateModalOpen(true)}>
              New booking
            </Button>
            {/* {deliveryType?.includes(DeliveryType.Delivery) && (
              <Button onClick={() => setCreateLabelModalOpen(true)}>
                Create label
              </Button>
            )} */}
            <Button onClick={() => setDownloadModalOpen(true)}>Download</Button>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {Object.values(BookingStatus).map((status) => {
            const isActive = selectedStatuses.includes(status);
            return (
              <Button
                key={status}
                variant="ghost"
                onClick={() => toggleStatus(status)}
                className={`inline-flex rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset ${
                  isActive
                    ? getStatusColour(status)
                    : "bg-white text-gray-500 ring-gray-300"
                }`}
              >
                {status}
              </Button>
            );
          })}
          {selectedStatuses.length > 0 && (
            <Button
              variant="ghost"
              onClick={() => setSelectedStatuses([])}
              className="text-xs text-gray-400 hover:text-gray-600 underline self-center"
            >
              Clear
            </Button>
          )}
        </div>
        {isLoading ? (
          <div className="flex justify-center">
            <Spinner />
          </div>
        ) : (
          <div className="mt-8 flow-root">
            <div className="-mx-4 -my-2 overflow-x-auto sm:-mx-6 lg:-mx-8">
              <div className="inline-block min-w-full py-2 align-middle sm:px-6 lg:px-8">
                <table className="min-w-full divide-y divide-gray-300">
                  <thead>
                    <tr>
                      <th
                        scope="col"
                        className="py-3.5 pl-4 pr-3 text-left text-sm font-semibold text-gray-900 sm:pl-0"
                      >
                        Order #
                      </th>
                      <th
                        scope="col"
                        className="px-3 py-3.5 text-left text-sm font-semibold text-gray-900"
                      >
                        Dress
                      </th>
                      <th
                        scope="col"
                        className="px-3 py-3.5 text-left text-sm font-semibold text-gray-900"
                      >
                        Size
                      </th>
                      <th
                        scope="col"
                        className="px-3 py-3.5 text-left text-sm font-semibold text-gray-900"
                      >
                        User
                      </th>
                      <th
                        scope="col"
                        className="px-3 py-3.5 text-left text-sm font-semibold text-gray-900"
                      >
                        Date Booked
                      </th>
                      <th
                        scope="col"
                        className="px-3 py-3.5 text-left text-sm font-semibold text-gray-900"
                      >
                        Status
                      </th>
                      <th
                        scope="col"
                        className="px-3 py-3.5 text-left text-sm font-semibold text-gray-900"
                      >
                        Packed / Returned
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200 bg-white">
                    {dayGroups.map((group) => (
                      <Fragment key={group.id}>
                        <tr
                          className="border-t border-gray-200 cursor-pointer"
                          onClick={() => toggleDayGroup(group.id)}
                        >
                          <th
                            scope="colgroup"
                            colSpan={7}
                            className="bg-gray-50 py-2 pl-4 pr-3 text-left text-sm font-semibold text-gray-900 sm:pl-3"
                          >
                            {group.label}
                          </th>
                        </tr>
                        {!collapsedDayGroups.has(group.id) &&
                          renderBookingRow(group.bookings, true)}
                      </Fragment>
                    ))}
                    <Fragment>
                      <tr
                        className="border-t border-gray-200 cursor-pointer"
                        onClick={() => setShowUpcoming(!showUpcoming)}
                      >
                        <th
                          scope="colgroup"
                          colSpan={7}
                          className="bg-gray-50 py-2 pl-4 pr-3 text-left text-sm font-semibold text-gray-900 sm:pl-3"
                        >
                          Upcoming bookings
                        </th>
                      </tr>
                    </Fragment>
                    {filteredBookings &&
                      showUpcoming &&
                      renderBookingRow(filteredBookings, true)}
                    <Fragment>
                      <tr
                        className="border-t border-gray-200 cursor-pointer"
                        onClick={() => setShowPrevious(!showPrevious)}
                      >
                        <th
                          scope="colgroup"
                          colSpan={7}
                          className="bg-gray-50 py-2 pl-4 pr-3 text-left text-sm font-semibold text-gray-900 sm:pl-3"
                        >
                          Previous bookings
                        </th>
                      </tr>
                    </Fragment>
                    {displayedPastBookings &&
                      showPrevious &&
                      renderBookingRow(displayedPastBookings, false)}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
};

export default AdminBookings;
