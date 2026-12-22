import { Address, Booking, BookingItem, CartItemType } from "../../../common/types";
import { BookingStatus } from "../../../common/enums/BookingStatus";
import {
  calculateShippingFee,
  hasDeliveryItem,
} from "../../../lib/utils/deliveryRules";
import { orderKindOfLines } from "../../../lib/cart/cartLine";
import { OrderKind } from "../../../common/enums/OrderKind";

export function buildBooking(
  products: CartItemType[],
  userId: string,
  address: Address | null,
  billingAddress: Address | null,
  instructions: string,
  paymentIntent: string,
): Booking {
  const items: BookingItem[] = products.map((item) => ({
    dressId: item._id,
    dateBooked: item.dateBooked,
    // Placeholders. The reserve derives all three from dateBooked and the
    // delivery method and never reads them off the request.
    returnDate: "",
    blockedFrom: "",
    blockedUntil: "",
    deliveryType: item.deliveryType,
    address: {
      company: address?.company ?? "",
      address: address?.address ?? "",
      apartment: address?.apartment ?? "",
      suburb: address?.suburb ?? "",
      city: address?.city ?? "",
      country: address?.country ?? "",
      postCode: address?.postCode ?? "",
      nzPostAddressId: address?.nzPostAddressId,
      nzPostDpid: address?.nzPostDpid,
      isRuralDelivery: address?.isRuralDelivery ?? false,
      ruralDeliveryNumber: address?.ruralDeliveryNumber,
    },
    size: item.size,
    price: item.price,
    instructions: instructions ?? "",
  }));

  const kind = orderKindOfLines(products) ?? OrderKind.Rental;
  const shippingFee = calculateShippingFee(
    hasDeliveryItem(items),
    address?.isRuralDelivery ?? false,
    kind,
  );

  return {
    userId,
    // The reserve branches on this. A mixed list is refused before here; if
    // one slipped through it goes as a rental, whose reserve refuses any
    // dress that isn't rentable.
    kind,
    items,
    totalPrice: items.reduce((sum, item) => sum + item.price, 0) + shippingFee,
    billingAddress: {
      company: billingAddress?.company ?? "",
      address: billingAddress?.address ?? "",
      apartment: billingAddress?.apartment ?? "",
      suburb: billingAddress?.suburb ?? "",
      city: billingAddress?.city ?? "",
      country: billingAddress?.country ?? "",
      postCode: billingAddress?.postCode ?? "",
    },
    tracking: "",
    isShipped: false,
    isReturned: false,
    paymentIntent,
    status: BookingStatus.NA,
  };
}
