import { ListingType } from "../../common/enums/ListingType";
import { OrderKind } from "../../common/enums/OrderKind";

type SaleQuantity = Partial<Record<string, number | null>> | null;
type Listable = {
  listingType?: string | null;
  price?: number | string | null;
  salePrice?: number | null;
  saleQuantity?: SaleQuantity;
};

const SALE_SIZE_KEYS = ["xs", "s", "m", "l", "xl"];

// How many copies of a size may be sold in total (Studio's "For sale"); 0 when
// that size isn't for sale. Sales count it down: see saleAvailability.
export const saleQuotaFor = (
  dress: { saleQuantity?: SaleQuantity },
  size: string,
): number => {
  const count = Number(dress.saleQuantity?.[size.toLowerCase()] ?? 0);
  return Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
};

export const saleQuotas = (dress: { saleQuantity?: SaleQuantity }) =>
  Object.fromEntries(SALE_SIZE_KEYS.map((key) => [key, saleQuotaFor(dress, key)]));

export const listingTypeOf = (dress: Listable): ListingType =>
  dress.listingType === ListingType.RentSell ||
  dress.listingType === ListingType.Sell
    ? dress.listingType
    : ListingType.Rent;

// A blank price is no price: Number(null) is 0, which would rent the dress for
// the shipping alone. Sell only leaves price blank, so switching back can too.
const hasPrice = (value: unknown) =>
  value != null && value !== "" && Number(value) > 0;

export const isRentable = (dress: Listable) =>
  listingTypeOf(dress) !== ListingType.Sell && hasPrice(dress.price);

// A sellable dress needs a price to charge and at least one size for sale.
export const isSellable = (dress: Listable) =>
  listingTypeOf(dress) !== ListingType.Rent &&
  typeof dress.salePrice === "number" &&
  dress.salePrice > 0 &&
  SALE_SIZE_KEYS.some((key) => saleQuotaFor(dress, key) > 0);

export const orderKindOf = (row: { kind?: string | null }): OrderKind =>
  row.kind === OrderKind.Sale ? OrderKind.Sale : OrderKind.Rental;

export const isSaleRow = (row: { kind?: string | null }) =>
  orderKindOf(row) === OrderKind.Sale;
