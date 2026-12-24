import React from "react";
import Stripe from "stripe";
import { useParams } from "next/navigation";
import { useRouter } from "next/router";
import { confirmBooking } from "@/api/booking";
import { Booking, BookingItem, DressType } from "../../common/types";
import { useUserContext } from "@/context/UserContext";
import Spinner from "@/components/Spinner";
import dayjs from "dayjs";
import { useGlobalContext } from "@/context/GlobalContext";
import { useCartContext } from "@/context/CartContext";
import {
  baseShippingFee,
  hasDeliveryItem,
  ruralSurchargeFor,
} from "../../lib/utils/deliveryRules";
import { OrderKind } from "../../common/enums/OrderKind";
import { sizedImageUrl } from "../../sanity/lib/image";
import { isSaleRow } from "../../lib/dresses/listingType";

const stripe = new Stripe(process.env.NEXT_PUBLIC_STRIPE_PUBLIC_KEY as string);

type LineItem = { item: BookingItem; dress: DressType | null };

const money = (amount: number) => `$${amount.toFixed(2)}`;

const OrderSuccess = ({
  searchParams,
}: {
  searchParams: { payment_intent: string };
}) => {
  const params = useParams<{ payment_intent: string }>();
  const router = useRouter();
  const { refreshCart } = useCartContext();
  const { getDressById } = useGlobalContext();
  const { userInfo } = useUserContext();
  const [booking, setBooking] = React.useState<Booking | null>(null);
  const [deliveryCost, setDeliveryCost] = React.useState<number>(0);
  const [lineItems, setLineItems] = React.useState<LineItem[]>([]);
  const [isLoading, setIsLoading] = React.useState<boolean>(true);

  const subtotal = React.useMemo(
    () => booking?.items.reduce((sum, item) => sum + item.price, 0) ?? 0,
    [booking],
  );

  // The reserve stores the rural status it verified with NZ Post on each item.
  const ruralSurcharge =
    booking &&
    hasDeliveryItem(booking.items) &&
    booking.items.some((item) => item.address?.isRuralDelivery)
      ? ruralSurchargeFor(isSaleRow(booking) ? OrderKind.Sale : OrderKind.Rental)
      : 0;

  // What was charged, as the reserve worked it out and pinned on the intent.
  const total = Number(booking?.totalPrice ?? 0);

  // Two spellings, because there are two ways to arrive here: checkout pushes
  // ?paymentIntent= itself, while Stripe's own return_url redirect (used by
  // payment methods that leave the site to authenticate) appends
  // ?payment_intent=. Reading only the first left redirect-based payments on a
  // permanent spinner with their booking never confirmed.
  const paymentIntent =
    router.query.paymentIntent ?? router.query.payment_intent;

  React.useEffect(() => {
    const confirm = async () => {
      if (paymentIntent) {
        await confirmBooking(paymentIntent.toString())
          .then(async (data) => {
            const bookingData = data.data.booking as Booking;
            setBooking(bookingData);
            setDeliveryCost(
              hasDeliveryItem(bookingData.items)
                ? baseShippingFee(
                    isSaleRow(bookingData) ? OrderKind.Sale : OrderKind.Rental,
                  )
                : 0,
            );
          })
          .catch((err) => {
            console.log(err);
            setIsLoading(false);
          });
      } else if (router.isReady) {
        // Nothing to confirm — don't leave the customer watching a spinner.
        setIsLoading(false);
      }
    };

    confirm();
  }, [
    router.isReady,
    params,
    router.query,
    router.query.payment_intent_client_secret,
    paymentIntent,
  ]);

  React.useEffect(() => {
    refreshCart();

    if (!booking || booking.items.length === 0) return;

    async function fetchDressDetails(items: BookingItem[]) {
      return Promise.all(
        items.map(async (item) => {
          try {
            return { item, dress: await getDressById(item.dressId) };
          } catch (error) {
            console.error(
              `Error fetching dress with ID ${item.dressId}:`,
              error,
            );
            return { item, dress: null };
          }
        }),
      );
    }

    fetchDressDetails(booking.items).then((results) => {
      setLineItems(results as unknown as LineItem[]);
      setIsLoading(false);
    });
  }, [booking, getDressById, refreshCart]);

  const firstItem = booking?.items[0];

  return (
    <>
      {isLoading ? (
        <div className="h-screen flex items-center justify-center">
          <Spinner />
        </div>
      ) : (
        <div className="bg-white">
          <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
            <div className="max-w-xl">
              <h1 className="text-base font-medium text-secondary-pink">
                Thank you!
              </h1>
              <p className="mt-2 text-4xl font-bold tracking-tight sm:text-5xl">
                {booking && isSaleRow(booking)
                  ? "Order placed!"
                  : "Booking submitted!"}
              </p>
              <p className="mt-2 text-base text-gray-500">
                {booking && isSaleRow(booking)
                  ? "You've bought this dress, it's yours to keep. We'll post it to you, and there's nothing to send back."
                  : "This is a rental booking. The dress comes to you for your event and goes back to us afterwards."}{" "}
                A confirmation will be sent to your email shortly.
              </p>

              {booking && (
                <dl className="mt-12 flex gap-x-12 text-sm font-medium">
                  {booking.orderNumber && (
                    <div>
                      <dt className="text-gray-900">Order number</dt>
                      <dd className="mt-2 text-secondary-pink">
                        #{booking.orderNumber}
                      </dd>
                    </div>
                  )}
                  <div>
                    <dt className="text-gray-900">Order type</dt>
                    <dd className="mt-2 text-secondary-pink">
                      {isSaleRow(booking) ? "Purchase" : "Rental booking"}
                    </dd>
                  </div>
                </dl>
              )}
            </div>

            <div className="mt-10 border-t border-gray-200">
              <h2 className="sr-only">Your order</h2>

              <h3 className="sr-only">Items</h3>
              {lineItems.map(({ item, dress }) => (
                <div
                  key={item._id ?? item.dressId}
                  className="flex flex-col space-y-6 border-b border-gray-200 py-10 sm:flex-row sm:space-x-6 sm:space-y-0"
                >
                  <img
                    alt={dress?.name ?? ""}
                    src={sizedImageUrl(dress?.images[0], { width: 320 })}
                    className="h-20 w-20 flex-none rounded-lg bg-gray-100 object-cover object-center sm:h-40 sm:w-40"
                  />
                  <div className="flex min-w-0 flex-auto flex-col">
                    <div>
                      <h4 className="font-medium text-gray-900">
                        <a href={`/dresses?id=${dress?._id}`}>{dress?.name}</a>
                      </h4>
                      <p className="mt-2 text-sm text-gray-600">
                        {dress?.brand}
                      </p>
                    </div>
                    <div className="mt-6 flex flex-1 items-end">
                      <dl className="flex flex-wrap gap-y-2 divide-x divide-gray-200 text-sm sm:space-x-6">
                        <div className="flex pr-4 sm:pr-0">
                          <dt className="font-medium text-gray-900">Size</dt>
                          <dd className="ml-2 text-gray-700">{item.size}</dd>
                        </div>
                        <div className="flex pl-4 pr-4 sm:pr-0 sm:pl-6">
                          <dt className="font-medium text-gray-900">Price</dt>
                          {/* What was charged, not the dress's current price:
                              a purchase is at the sale price. */}
                          <dd className="ml-2 text-gray-700">${item.price}</dd>
                        </div>
                        {!(booking && isSaleRow(booking)) && (
                          <div className="flex pl-4 sm:pl-6">
                            <dt className="font-medium text-gray-900">
                              Date of event
                            </dt>
                            <dd className="ml-2 text-gray-700">
                              {dayjs(item.dateBooked).format("DD/MM/YYYY")}
                            </dd>
                          </div>
                        )}
                      </dl>
                    </div>
                  </div>
                </div>
              ))}

              <div className="sm:ml-40 sm:pl-6">
                <h3 className="sr-only">Your information</h3>

                <h4 className="sr-only">Addresses</h4>
                <dl className="grid grid-cols-1 gap-x-6 gap-y-8 py-10 text-sm sm:grid-cols-2 sm:gap-y-0">
                  {hasDeliveryItem(booking?.items ?? []) &&
                    firstItem?.address && (
                      <div>
                        <dt className="font-medium text-gray-900">
                          Shipping address
                        </dt>
                        <dd className="mt-2 text-gray-700">
                          <address className="not-italic">
                            <span className="block">{userInfo?.name}</span>
                            {firstItem.address.company && (
                              <span className="block">
                                {firstItem.address.company}
                              </span>
                            )}
                            <span className="block">
                              {firstItem.address.apartment
                                ? `${firstItem.address.apartment}/${firstItem.address.address}`
                                : firstItem.address.address}
                            </span>
                            <span className="block">
                              {[
                                firstItem.address.suburb,
                                firstItem.address.city,
                                firstItem.address.postCode,
                              ]
                                .filter(Boolean)
                                .join(" ")}
                            </span>
                            <span className="block">
                              {firstItem.address.country}
                            </span>
                          </address>
                        </dd>
                      </div>
                    )}
                  <div>
                    <dt className="font-medium text-gray-900">
                      Billing address
                    </dt>
                    <dd className="mt-2 text-gray-700">
                      <address className="not-italic">
                        <span className="block">{userInfo?.name}</span>
                        {booking?.billingAddress.company && (
                          <span className="block">
                            {booking.billingAddress.company}
                          </span>
                        )}
                        <span className="block">
                          {booking?.billingAddress.apartment
                            ? `${booking.billingAddress.apartment}/${booking.billingAddress.address}`
                            : booking?.billingAddress.address}
                        </span>
                        <span className="block">
                          {[
                            booking?.billingAddress.suburb,
                            booking?.billingAddress.city,
                            booking?.billingAddress.postCode,
                          ]
                            .filter(Boolean)
                            .join(" ")}
                        </span>
                        <span className="block">
                          {booking?.billingAddress.country}
                        </span>
                      </address>
                    </dd>
                  </div>
                </dl>

                {firstItem?.instructions && (
                  <dl className="border-t border-gray-200 py-10 text-sm">
                    <div>
                      <dt className="font-medium text-gray-900">
                        Delivery instructions
                      </dt>
                      <dd className="mt-2 text-gray-700">
                        {firstItem.instructions}
                      </dd>
                    </div>
                  </dl>
                )}

                <h4 className="sr-only">Payment</h4>
                <dl className="grid grid-cols-1 gap-x-6 border-t border-gray-200 py-10 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="font-medium text-gray-900">
                      Shipping method
                    </dt>
                    <dd className="mt-2 text-gray-700">
                      <p>{firstItem?.deliveryType}</p>
                    </dd>
                  </div>
                </dl>

                <h3 className="sr-only">Summary</h3>

                <dl className="space-y-6 border-t border-gray-200 pt-10 text-sm">
                  <div className="flex justify-between">
                    <dt className="font-medium text-gray-900">Subtotal</dt>
                    <dd className="text-gray-700">{money(subtotal)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="font-medium text-gray-900">Shipping</dt>
                    <dd className="text-gray-700">
                      {booking && isSaleRow(booking) && deliveryCost === 0 ? "Free" : money(deliveryCost)}
                    </dd>
                  </div>
                  {ruralSurcharge > 0 && (
                    <div className="flex justify-between">
                      <dt className="font-medium text-gray-900">
                        Rural delivery
                      </dt>
                      <dd className="text-gray-700">{money(ruralSurcharge)}</dd>
                    </div>
                  )}
                  {(booking?.discountAmount ?? 0) > 0 && (
                    <div className="flex justify-between">
                      <dt className="font-medium text-gray-900">
                        Coupon discount
                      </dt>
                      <dd className="text-gray-700">
                        -${(booking?.discountAmount ?? 0).toFixed(2)}
                      </dd>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <dt className="font-medium text-gray-900">Total</dt>
                    <dd className="text-gray-900">{money(total)}</dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default OrderSuccess;
