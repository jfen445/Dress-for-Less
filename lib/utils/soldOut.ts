import { ListingType } from "../../common/enums/ListingType";
import { listingTypeOf, saleQuotaFor } from "../dresses/listingType";

// Dresses with every copy sold, for the Sales tab's "retire in Studio" flag.
// The app never edits Sanity, so a sold-out dress stays listed until an admin
// unpublishes it or sets it back to Rent; this is what tells them to.

type SaleRow = {
  paymentSuccess?: boolean;
  items: { dressId: string; size: unknown }[];
};
type Stock = { _id: string } & Partial<Record<"xs" | "s" | "m" | "l" | "xl", unknown>>;
type Listed = Stock & {
  listingType?: string | null;
  saleQuantity?: Partial<Record<string, number | null>> | null;
};

const SIZE_KEYS = ["xs", "s", "m", "l", "xl"] as const;

// Paid sales per dress and size. An unpaid hold may yet fall through; only
// count what has been bought.
function soldCounts(sales: SaleRow[]): Map<string, number> {
  const sold = new Map<string, number>();
  for (const sale of sales) {
    if (!sale.paymentSuccess) continue;
    for (const item of sale.items) {
      const key = `${item.dressId}:${String(item.size).toLowerCase()}`;
      sold.set(key, (sold.get(key) ?? 0) + 1);
    }
  }
  return sold;
}

// Dresses still listed for sale whose every for-sale size has sold its
// "For sale" quantity: nothing is left to buy, but copies may remain to rent.
// A dress with every copy sold is soldOutDressIds' case instead.
export function saleQuantitySoldDressIds(sales: SaleRow[], dresses: Listed[]): string[] {
  const sold = soldCounts(sales);
  const allSold = new Set(soldOutDressIds(sales, dresses));
  return dresses
    .filter((dress) => {
      if (allSold.has(dress._id) || listingTypeOf(dress) === ListingType.Rent) return false;
      const forSale = SIZE_KEYS.filter((size) => saleQuotaFor(dress, size) > 0);
      return (
        forSale.length > 0 &&
        forSale.every(
          (size) => (sold.get(`${dress._id}:${size}`) ?? 0) >= saleQuotaFor(dress, size),
        )
      );
    })
    .map((dress) => dress._id);
}

export function soldOutDressIds(sales: SaleRow[], dresses: Stock[]): string[] {
  const sold = soldCounts(sales);

  return dresses
    .filter((dress) => {
      const stocked = SIZE_KEYS.filter((size) => Number(dress[size] ?? 0) > 0);
      return (
        stocked.length > 0 &&
        stocked.every(
          (size) =>
            (sold.get(`${dress._id}:${size}`) ?? 0) >= Number(dress[size]),
        )
      );
    })
    .map((dress) => dress._id);
}
