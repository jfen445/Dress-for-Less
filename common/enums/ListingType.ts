// How a dress may be acquired, set per dress in Sanity (`listingType`). Unset
// means Rent: every dress predating sales is rental-only, so no backfill.
export enum ListingType {
  Rent = "rent",
  RentSell = "rentSell",
  Sell = "sell",
}
