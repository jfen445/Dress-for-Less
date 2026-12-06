export enum DeliveryType {
  Delivery = "Delivery",
  Pickup = "Pickup",
  PickupDelivery = "Pickup/Delivery",
  DeliveryPickup = "Delivery/Pickup",
}

// Which delivery types each admin bookings tab shows. Shared so the tabs and
// the "To pack today" overview's cross-tab count agree on membership.
export const DELIVERY_TAB_TYPES = [
  DeliveryType.Delivery,
  DeliveryType.DeliveryPickup,
];
export const PICKUP_TAB_TYPES = [
  DeliveryType.Pickup,
  DeliveryType.PickupDelivery,
];
