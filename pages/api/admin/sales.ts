import { NextApiRequest, NextApiResponse } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "../auth/[...nextauth]";
import { dbConnect } from "../../../lib/db/db";
import { findUser } from "../../../lib/db/user-dao";
import { AccountType } from "../../../common/enums/AccountType";
import { BookingSchema } from "../../../lib/db/schema";
import { BookingStatus } from "../../../common/enums/BookingStatus";
import { DeliveryType } from "../../../common/enums/DeliveryType";
import { OrderKind } from "../../../common/enums/OrderKind";
import { getDressPricing } from "../../../sanity/sanity.query";
import { checkBlockOut } from "../../../lib/db/blockout-dao";
import { findSaleBlockers } from "../../../lib/utils/checkBookingAvailability";
import { SALE_BLOCKED_UNTIL } from "../../../lib/utils/bookingWindow";
import { saleWindow } from "../../../lib/utils/saleAvailability";
import { getNextOrderNumber } from "../../../lib/utils/orderNumber";
import { auckland } from "../../../lib/utils/timezone";
import { SIZE_VALUES } from "../../../lib/dresses/dressQuery";

// Admin management of sales (the Sales tab). Customer purchases arrive through
// the checkout's reserve; this records the ones made elsewhere, and ships or
// cancels any of them.
//
//   POST   record an offline sale (paid, ADMIN_MANUAL, like admin bookings)
//   PATCH  ?bookingId=  { isShipped?, tracking? }
//   DELETE ?bookingId=  cancel a paid sale, returning the copy to rental stock
//
// Nothing here moves money. A cancelled online sale is refunded by hand in
// Stripe, which the Sales tab says before it asks for confirmation.

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  await dbConnect();

  const session = await getServerSession(req, res, authOptions);
  if (!session?.user?.email) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  const [admin] = await findUser(session.user.email);
  if (!admin || admin.role !== AccountType.Admin) {
    return res.status(403).json({ message: "Forbidden: Admins only" });
  }

  if (req.method === "POST") {
    const { dressId, price, buyerName, notes } = req.body ?? {};
    // Rows are matched on exact, upper-case size; see the customer reserve.
    const size = String(req.body?.size ?? "").toUpperCase();

    if (typeof dressId !== "string" || !dressId) {
      return res.status(400).json({ message: "A dress and size are required" });
    }
    if (!(SIZE_VALUES as readonly string[]).includes(size)) {
      return res.status(400).json({ message: "Invalid size" });
    }

    const dress = await getDressPricing(dressId);
    if (!dress) return res.status(404).json({ message: "Dress not found" });

    const hasOverride = price !== undefined && price !== null && price !== "";
    // Sanity projects a missing field as null, and Number(null) is 0.
    const hasSalePrice = dress.salePrice != null && dress.salePrice !== "";
    const salePrice = hasOverride
      ? Number(price)
      : hasSalePrice
        ? Number(dress.salePrice)
        : NaN;
    if (!Number.isFinite(salePrice) || salePrice < 0) {
      return res.status(400).json({
        message: hasOverride
          ? "Price must be a number of zero or more"
          : "This dress has no sale price; enter the price it sold for",
      });
    }

    const today = auckland.now().format("YYYY-MM-DD");

    // Same rule as an online purchase (Q3): the copy must be free from today
    // on. A dress that isn't listed for sale may still be sold in person.
    if (await checkBlockOut(dressId, size, today, SALE_BLOCKED_UNTIL)) {
      return res
        .status(409)
        .json({ message: "This size is blocked out on a future date" });
    }
    const { available, blocking } = await findSaleBlockers(dressId, size, {
      today,
      ignoreListing: true,
    });
    if (!available) {
      return res.status(409).json({
        message:
          "No copy of this size is free from today on: it has future rentals or has already been sold",
        conflicts: blocking.map((row) => ({
          orderNumber: row.orderNumber,
          dateBooked: row.dateBooked,
          blockedUntil: row.blockedUntil,
        })),
      });
    }

    // A walk-in buyer usually has no account. The row needs a userId, so it is
    // always recorded against the admin who made the sale (getBookingsByUser
    // keeps it out of their order history), with the buyer in the notes.
    const ownerId = String(admin._id);
    const itemNotes = [buyerName && `Buyer: ${buyerName}`, notes]
      .filter(Boolean)
      .join(" — ");

    const booking = new BookingSchema({
      userId: ownerId,
      kind: OrderKind.Sale,
      items: [
        {
          dressId,
          dateBooked: today,
          returnDate: SALE_BLOCKED_UNTIL,
          ...saleWindow(today),
          deliveryType: DeliveryType.Delivery,
          size,
          price: salePrice,
          instructions: "",
          notes: itemNotes,
        },
      ],
      totalPrice: salePrice,
      billingAddress: {},
      tracking: "",
      // Handed over in person, so nothing to post.
      isShipped: true,
      isReturned: false,
      paymentIntent: "ADMIN_MANUAL",
      paymentSuccess: true,
      status: BookingStatus.NA,
    });
    await booking.save();

    // The check above and the save aren't atomic. A customer reserve that
    // slipped in between has already re-checked without seeing this row, so
    // only this side can notice the clash; it backs out, as nothing was charged
    // here. Counting every other row (not just those that outrank this one) is
    // deliberately conservative: a paid row would otherwise win every race.
    // If the recheck can't run, the sale can't be stood behind either: undo it,
    // so the admin's retry isn't recorded twice.
    let stillFree = false;
    try {
      ({ available: stillFree } = await findSaleBlockers(dressId, size, {
        today,
        ignoreListing: true,
        excludeBookingId: String(booking._id),
      }));
    } catch (err) {
      console.error("Offline sale recheck failed", err);
      await BookingSchema.deleteOne({ _id: booking._id });
      return res.status(503).json({
        message: "Couldn't confirm the copy is free. Nothing was saved; please try again.",
      });
    }
    if (!stillFree) {
      await BookingSchema.deleteOne({ _id: booking._id });
      return res.status(409).json({
        message:
          "Someone else took this copy while the sale was being recorded. Nothing was saved.",
      });
    }

    // Only once the sale stands, so a backed-out one doesn't burn a number.
    const orderNumber = await getNextOrderNumber();
    await BookingSchema.updateOne({ _id: booking._id }, { $set: { orderNumber } });
    (booking as any).orderNumber = orderNumber;

    return res.status(201).json({ message: "Sale recorded", booking });
  }

  // A repeated ?bookingId= arrives as an array, which Mongoose would read as $in.
  const bookingId = req.query.bookingId;
  if (typeof bookingId !== "string" || !bookingId) {
    return res.status(400).json({ message: "bookingId is required" });
  }

  // Only ever a sale: these routes must not be a side door into rentals.
  const sale = await BookingSchema.findOne({
    _id: bookingId,
    kind: OrderKind.Sale,
  });
  if (!sale) return res.status(404).json({ message: "Sale not found" });

  if (req.method === "PATCH") {
    // An unpaid hold may never be bought; there is nothing to ship.
    if (!sale.paymentSuccess) {
      return res.status(409).json({ message: "This sale is still awaiting payment" });
    }
    const update: Record<string, unknown> = {};
    if (typeof req.body?.isShipped === "boolean") {
      update.isShipped = req.body.isShipped;
    }
    if (typeof req.body?.tracking === "string") {
      update.tracking = req.body.tracking.trim();
    }
    if (Object.keys(update).length === 0) {
      return res.status(400).json({ message: "Nothing to update" });
    }
    await BookingSchema.updateOne(
      { _id: sale._id, kind: OrderKind.Sale },
      { $set: update },
    );
    return res.status(200).json({ message: "Sale updated" });
  }

  if (req.method === "DELETE") {
    // An unpaid hold is still a live PaymentIntent and only
    // reconcileReservation may destroy it (the sweep will). Deleting it here
    // would free the copy while the card could still be charged.
    if (!sale.paymentSuccess) {
      return res.status(409).json({
        message:
          "This sale is still awaiting payment. It will clear by itself if the payment never completes.",
      });
    }
    await BookingSchema.deleteOne({ _id: bookingId, kind: OrderKind.Sale });
    return res.status(200).json({ message: "Sale cancelled" });
  }

  res.setHeader("Allow", "POST, PATCH, DELETE");
  return res.status(405).end();
}
