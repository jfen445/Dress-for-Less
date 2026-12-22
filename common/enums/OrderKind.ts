// What a cart line or booking row is for. A Sale is stored as a Booking whose
// window never ends, so the rental availability check subtracts the sold copy
// for free. Unset means Rental, so existing rows need no migration.
export enum OrderKind {
  Rental = "rental",
  Sale = "sale",
}
