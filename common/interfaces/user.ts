import { BookingStatus } from "../enums/BookingStatus";
import { DeliveryType } from "../enums/DeliveryType";
import { OrderKind } from "../enums/OrderKind";

export interface IUser {
  mongoID?: string;
  name: string;
  email: string;
  password?: string;
  mobileNumber: string;
  instagramHandle?: string;
  photo?: string;
}

export interface ICart {
  dressId: string;
  userId: string;
  // OrderKind; absent means rental.
  kind?: OrderKind;
  dateBooked: string;
  size: string;
  deliveryType: DeliveryType;
}

export interface IBookingItem {
  dressId: string;
  dateBooked: string;
  returnDate: string;
  blockedFrom: string;
  blockedUntil: string;
  deliveryType: string;
  address?: IAddress;
  size: String;
  price: number;
  instructions?: string;
  notes?: string;
}

export interface IBooking {
  userId: string;
  // OrderKind; absent means rental.
  kind?: string;
  items: IBookingItem[];
  totalPrice: number;
  billingAddress: IAddress;
  tracking: string;
  isShipped: boolean;
  isReturned: boolean;
  paymentIntent: string;
  paymentSuccess: boolean;
  // Set by checkout's reserve step, before the charge. Its presence is what
  // makes an unpaid row eligible to lapse — see lib/utils/reservation.ts.
  reservedAt?: string;
  status: BookingStatus;
  couponIds?: string[];
  discountAmount?: number;
  orderNumber?: string;
}

export interface IAddress {
  address: string;
  suburb?: string;
  city?: string;
  country?: string;
  postCode?: string;
  company?: string;
  apartment?: string;
  nzPostAddressId?: string;
  nzPostDpid?: string;
  isRuralDelivery?: boolean;
  ruralDeliveryNumber?: string;
}
