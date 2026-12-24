import api from "./client";
import { CouponType } from "../../common/enums/CouponType";
import { CouponScope } from "../../common/enums/CouponScope";

export async function getAllBookings() {
  return api.get(`/api/admin/bookings`);
}

export async function getDressBookingStatuses() {
  return api.get(`/api/admin/dressStatus`);
}

export async function getAllAdminUsers() {
  return api.get(`/api/admin/users`);
}

export async function getBlockOuts() {
  return api.get(`/api/admin/blockouts`);
}

export async function createBlockOut(data: {
  dressId: string;
  size: string;
  startDate: string;
  endDate: string;
  reason?: string;
}) {
  return api.post(`/api/admin/blockouts`, data);
}

export async function deleteBlockOut(id: string) {
  return api.delete(`/api/admin/blockouts?id=${id}`);
}

export async function createAdminBooking(data: {
  items: {
    dressId: string;
    size: string;
    dateBooked: string;
    // Omitted unless the admin overrode it; the server derives it otherwise.
    returnDate?: string;
    // Omitted to use the catalogue price.
    price?: number;
    notes?: string;
  }[];
  userId?: string;
  newUser?: { email: string; firstName: string; lastName: string };
  deliveryType: string;
  address?: object;
  billingAddress: object;
  instructions?: string;
}) {
  return api.post(`/api/admin/bookings`, data);
}

export async function sendBookingEmails(bookingIds: string[]) {
  return api.post(`/api/admin/sendBookingEmails`, { bookingIds });
}

export async function createLabels(bookingIds: string[]) {
  return api.post(`/api/admin/labels`, { bookingIds });
}

export async function markBookingsDownloaded(bookingIds: string[]) {
  return api.post(`/api/admin/markDownloaded`, { bookingIds });
}

export async function getAllTryOnBookings() {
  return api.get(`/api/admin/tryOnBookings`);
}

export async function createAdminTryOnBooking(data: {
  userId?: string;
  newUser?: { email: string; firstName: string; lastName: string };
  phone?: string;
  date: string;
  timeSlot: string;
  notes?: string;
}) {
  return api.post(`/api/admin/tryOnBookings`, data);
}

export async function updateAdminTryOnBooking(
  bookingId: string,
  data: {
    userId?: string;
    newUser?: { email: string; firstName: string; lastName: string };
    phone?: string;
    date: string;
    timeSlot: string;
    notes?: string;
  },
) {
  return api.patch(`/api/admin/tryOnBookings?bookingId=${bookingId}`, data);
}

export async function updateTryOnBookingStatus(
  bookingId: string,
  status: string,
) {
  return api.patch(`/api/admin/tryOnBookings?bookingId=${bookingId}`, {
    status,
  });
}

export async function deleteTryOnBooking(bookingId: string) {
  return api.delete(`/api/admin/tryOnBookings?bookingId=${bookingId}`);
}

export async function sendTryOnReminderEmails(bookingIds: string[]) {
  return api.post(`/api/admin/sendTryOnReminderEmails`, { bookingIds });
}

export async function getTryOnAvailability() {
  return api.get(`/api/admin/tryOnAvailability`);
}

export async function upsertTryOnAvailability(data: {
  date: string;
  timeSlots: string[];
}) {
  return api.post(`/api/admin/tryOnAvailability`, data);
}

export async function deleteTryOnAvailability(date: string) {
  return api.delete(`/api/admin/tryOnAvailability?date=${date}`);
}

export async function getCoupons() {
  return api.get(`/api/admin/coupons`);
}

export async function createCoupon(data: {
  userId?: string;
  code?: string;
  discountAmount: number;
  discountType: CouponType;
  appliesTo?: CouponScope;
  isGlobal?: boolean;
  maxRedemptions?: number;
  startDate: string;
  durationDays: number;
  reason?: string;
}) {
  return api.post(`/api/admin/coupons`, data);
}

export async function deleteCoupon(id: string) {
  return api.delete(`/api/admin/coupons?id=${id}`);
}

// ------------------------------------------------------------------ sales

export async function recordOfflineSale(data: {
  dressId: string;
  size: string;
  // Omitted to use the dress's sale price.
  price?: number;
  buyerName?: string;
  notes?: string;
}) {
  return api.post(`/api/admin/sales`, data);
}

export async function updateSale(
  bookingId: string,
  data: { isShipped?: boolean; tracking?: string },
) {
  return api.patch(`/api/admin/sales?bookingId=${bookingId}`, data);
}

export async function cancelSale(bookingId: string) {
  return api.delete(`/api/admin/sales?bookingId=${bookingId}`);
}
