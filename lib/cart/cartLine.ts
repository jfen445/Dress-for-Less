import { DeliveryType } from "../../common/enums/DeliveryType";
import { OrderKind } from "../../common/enums/OrderKind";
import { isRentable, isSellable, orderKindOf } from "../dresses/listingType";

// Rules for a cart line, shared by the cart API, the guest cart and checkout
// so all three agree on what a purchase line is. A rental line has an event
// date and a delivery method; a purchase line has neither date nor choice —
// purchases are always posted (Q7 of the sales plan).

type Line = {
  kind?: string | null;
  dressId?: string;
  dateBooked?: string | null;
  size?: string;
  deliveryType?: string;
};

export const isSaleLine = (line: Line) => orderKindOf(line) === OrderKind.Sale;

// Why a line can't go in a cart, or null if it can.
export function cartLineError(line: Line): string | null {
  if (!line.dressId || !line.size) return "Invalid cart item";
  if (isSaleLine(line)) {
    return line.deliveryType === DeliveryType.Delivery
      ? null
      : "Purchases are delivery only";
  }
  if (!line.dateBooked) return "Invalid cart item";
  return line.deliveryType === DeliveryType.Delivery ||
    line.deliveryType === DeliveryType.Pickup
    ? null
    : "Invalid cart item";
}

// Identity of a line for de-duplication and for the guest cart, which has no
// database ids. A purchase is one per dress and size — buying the same size
// twice would need two copies, and the reserve refuses that anyway.
export const cartLineKey = (line: Line) =>
  isSaleLine(line)
    ? `${line.dressId}-sale-${line.size}`
    : `${line.dressId}-${line.dateBooked}-${line.size}`;

// The kind every line shares, or null for a mix (or nothing). Checkout reads
// the kind from its lines rather than the URL, so a doctored link can't send
// rentals down the purchase path or the reverse.
export function orderKindOfLines(lines: Line[]): OrderKind | null {
  if (lines.length === 0) return null;
  const kinds = new Set(lines.map(orderKindOf));
  return kinds.size === 1 ? [...kinds][0] : null;
}

// What a line costs: the sale price for a purchase, the rental price otherwise.
// null when the dress is no longer offered this way: Studio can change its
// listing, or clear a price, while the line sits in a cart. The cart shows that
// instead of $NaN; the reserve refuses it regardless.
export const linePrice = (
  line: Line,
  dress: { price?: number | null; salePrice?: number | null; listingType?: string | null },
): number | null => {
  const offered = isSaleLine(line) ? isSellable(dress) : isRentable(dress);
  const price = Number((isSaleLine(line) ? dress.salePrice : dress.price) ?? NaN);
  return offered && Number.isFinite(price) ? price : null;
};

// Where a line's dress opens: a purchase on the Buy tab.
export const lineHref = (line: Line & { _id?: string }, dressId: string) =>
  `/dresses/products/${dressId}${isSaleLine(line) ? "?mode=buy" : ""}`;
