"use client";

import * as React from "react";
import { RadioGroup } from "@headlessui/react";
import {
  CartType,
  DressType,
  ImageType,
  Sizes,
  UserType,
} from "../../../common/types";
import { DeliveryType } from "../../../common/enums/DeliveryType";
import ImageSelector from "./ImageSelector";
import Button from "@/components/Button";
import Calendar from "./Calendar";
import { getUser } from "@/api/user";
import { useSession } from "next-auth/react";
import Toast, { ToastType, ToastVariant } from "../Toast";
import { addToCart } from "@/api/cart";
import CoverFlow from "../Swiper";
import useLocalStorage from "@/hooks/useLocalStorage";
import { useCartContext } from "@/context/CartContext";
import Tooltip from "@/components/Tooltip";
import Link from "next/link";
import { useGlobalContext } from "@/context/GlobalContext";
import { useRouter } from "next/router";
import { isRentable, isSellable, saleQuotas } from "../../../lib/dresses/listingType";
import { cartLineKey } from "../../../lib/cart/cartLine";
import { OrderKind } from "../../../common/enums/OrderKind";
import useBuyableSizes from "@/hooks/useBuyableSizes";
import { RURAL_SURCHARGE, SALE_SHIPPING_FEE } from "../../../lib/utils/deliveryRules";

type Mode = "rent" | "buy";

interface ProductProps {
  dress: DressType;
}

const Product = ({ dress }: ProductProps) => {
  const { data: session } = useSession();
  const { refreshCart } = useCartContext();
  const { holidayEnabled } = useGlobalContext();
  const { getItems, setItems } = useLocalStorage<CartType[]>("localCart");
  const [size, setSize] = React.useState<string>("");
  const [selectedDate, setSelectedDate] = React.useState<string>("");
  const [deliveryType, setDeliveryType] = React.useState<DeliveryType>(
    DeliveryType.Delivery,
  );
  const [isAddedToCart, setIsAddedToCart] = React.useState<boolean>(false);
  const [toast, setToast] = React.useState<ToastType>({
    message: "",
    variant: ToastVariant.SUCCESS,
    show: false,
  });
  const [isLoading, setIsLoading] = React.useState<boolean>(false);

  // Rent or Buy. A Rent & Sell dress offers both; links from /sale arrive with
  // ?mode=buy. A Sell only dress has no Rent tab at all.
  const router = useRouter();
  const canRent = isRentable(dress);
  const canBuy = isSellable(dress);
  // Neither: a Sell only dress with no sale price. Studio should prevent it.
  const offered = canRent || canBuy;
  // RRP is optional in Studio; a blank one (or a zero) shows nothing rather than "RRP: $".
  const hasRrp = typeof dress?.rrp === "number" && dress.rrp > 0;
  const [mode, setMode] = React.useState<Mode>(canRent ? "rent" : "buy");
  const isBuying = mode === "buy";

  // The Calendar unmounts in Buy mode and comes back blank, so a date kept
  // across the switch would be invisible yet still go into the cart, possibly
  // for a size Buy mode changed. Start the rental over instead.
  React.useEffect(() => {
    setSelectedDate("");
  }, [mode]);

  React.useEffect(() => {
    if (router.isReady && router.query.mode === "buy" && canBuy) setMode("buy");
  }, [router.isReady, router.query.mode, canBuy]);

  const sizes = React.useMemo<Sizes>(() => {
    const dressSizes = (({ xs, s, m, l, xl }) => ({
      xs,
      s,
      m,
      l,
      xl,
    }))(dress as any);

    return Object.fromEntries(
      Object.entries(dressSizes).filter(([_, v]) => v != null && Number(v) > 0),
    );
  }, [dress]);

  const images = React.useMemo<ImageType[]>(() => {
    return (dress.images ?? []).reduce(function (
      acc: ImageType[], // Set the accumulator type to an array of ImageType
      cur: string, // Assuming cur is a string, the image source
    ): ImageType[] {
      // The return type should be ImageType[]
      var o: ImageType = {
        src: cur,
        alt: dress.name + cur, // Alt text is constructed with the name + image URL
      };
      acc.push(o); // Push the new object to the array
      return acc;
    }, []);
  }, [dress]);

  const sizeOptions = React.useCallback(() => {
    const obj = Object.keys(sizes).map((item) => item.toUpperCase());

    return obj;
  }, [sizes]);

  const buyable = useBuyableSizes(
    dress._id,
    sizes,
    saleQuotas(dress),
    canBuy && isBuying,
  );

  // Only the sizes for sale (Studio's "For sale"); buyableSizes leaves out the rest.
  const buySizes = buyable ? Object.keys(buyable) : [];

  // Land on a size that can actually be bought, or none.
  React.useEffect(() => {
    if (!isBuying || !buyable || buyable[size]) return;
    setSize(Object.keys(buyable).find((option) => buyable[option]) ?? "");
  }, [isBuying, buyable, size]);

  React.useEffect(() => {
    if (isAddedToCart) setIsAddedToCart(false);
  }, [selectedDate, size, deliveryType, isAddedToCart, mode]);

  // A guest's item carries no userId — CartContext stamps one on when it syncs
  // the local cart into the account at sign-in.
  // A purchase line has no date and is always posted.
  const buildCartItem = (userId?: string): CartType =>
    isBuying
      ? {
          kind: OrderKind.Sale,
          dressId: dress._id,
          userId,
          dateBooked: "",
          size,
          deliveryType: DeliveryType.Delivery,
        }
      : {
          dressId: dress._id,
          userId,
          dateBooked: selectedDate,
          size: size,
          deliveryType: deliveryType,
        };

  const addDressToLocalCart = () => {
    const localCart = getItems() || ([] as CartType[]);
    const cartItem = buildCartItem();

    const itemAlreadyInCart = localCart.some(
      (item) => cartLineKey(item) === cartLineKey(cartItem),
    );

    if (itemAlreadyInCart) {
      setToast({
        message: "Item already in cart",
        variant: ToastVariant.WARNING,
        show: true,
      });
      return;
    }

    setItems([...localCart, cartItem]);
    setToast({
      message: "Added to cart",
      variant: ToastVariant.SUCCESS,
      show: true,
    });
    refreshCart();
    setIsAddedToCart(true);
  };

  const addDressToCart = async () => {
    setIsLoading(true);

    try {
      // Signing in is not a prerequisite for filling a cart. This branch has to
      // come first, and has to avoid calling getUser at all: a caller with no
      // session gets a 401 from /api/user, and the API client turns any 401
      // into window.location.href = "/login" (src/api/client.ts). That redirect
      // fired before the code below could run, which is what made the guest
      // cart unreachable — the branch existed, nothing could reach it.
      if (!session?.user?.email) {
        addDressToLocalCart();
        return;
      }

      const user = await getUser(session.user.email)
        .then((res) => {
          if (res === undefined) return null;
          return res.data as unknown as UserType;
        })
        .catch((err) => {
          console.error(err);
          return null;
        });

      // Signed in, but their account record didn't load. Falling back to the
      // local cart would strand the item in a browser they are signed out of,
      // so say so instead.
      if (!user?._id) {
        setToast({
          message: "An error occurred while adding to cart",
          variant: ToastVariant.ERROR,
          show: true,
        });
        return;
      }

      await addToCart(buildCartItem(user._id))
        .then((data) => {
          setToast({
            message: data?.data.message,
            variant: ToastVariant.SUCCESS,
            show: true,
          });
          refreshCart();
        })
        .catch((err) => {
          setToast({
            message: err.message,
            variant: ToastVariant.WARNING,
            show: true,
          });
        })
        .finally(() => {
          setIsAddedToCart(true);
        });
    } finally {
      setIsLoading(false);
    }
  };

  const Dropdown = () => {
    if (!size) {
      setSize(sizeOptions()[0]);
    }

    return (
      <div>
        <label
          htmlFor="location"
          className="block text-sm font-medium leading-6 text-gray-900 mt-4"
        >
          Select a size
        </label>
        <select
          id="location"
          name="location"
          onChange={(e) => setSize(e.target.value)}
          className="mt-2 block w-full rounded-md border-0 py-1.5 pl-3 pr-10 text-gray-900 ring-1 ring-inset ring-gray-300 sm:text-sm sm:leading-6"
        >
          {sizeOptions().map((item) => (
            <option key={item} selected={item == size}>
              {item}
            </option>
          ))}
        </select>
      </div>
    );
  };

  const DeliverySelector = () => {
    const selectDeliveryType = (type: DeliveryType) => {
      setDeliveryType(type);
      setSelectedDate("");
    };

    return (
      <div className="mt-4">
        <RadioGroup className="flex items-center gap-1.5 text-sm font-medium leading-6 text-gray-900">
          Delivery or Pick Up
          <Tooltip
            position="right"
            mobilePosition="bottom"
            align="start"
            content={
              <p>
                We deliver nationwide across New Zealand, or you can pick up
                in person from our Albany, Auckland studio.
              </p>
            }
          />
        </RadioGroup>
        <div className="mt-2 flex gap-3">
          <Button
            type="button"
            variant={
              deliveryType === DeliveryType.Delivery ? "primary" : "tertiary"
            }
            onClick={() => selectDeliveryType(DeliveryType.Delivery)}
          >
            Delivery
          </Button>
          <Button
            type="button"
            variant={
              deliveryType === DeliveryType.Pickup ? "primary" : "tertiary"
            }
            onClick={() => selectDeliveryType(DeliveryType.Pickup)}
          >
            {"Pick Up (Auckland)"}
          </Button>
        </div>
        <RadioGroup className="mt-4 flex items-center gap-1.5 text-sm font-medium text-gray-700">
          Booking Cut-Off Times
          <Tooltip
            position="right"
            mobilePosition="bottom"
            align="start"
            content={
              <div className="space-y-2">
                <p>
                  <strong>Postage</strong>
                  <br />
                  For Friday, Saturday and Sunday events, the postal cut-off is
                  Tuesday at 8:00pm.
                  <br />
                  For weekday events (not including Friday), bookings usually
                  close four working days before the event at 8:00pm.
                </p>
                <p>
                  <strong>Pickup</strong>
                  <br />
                  Pickup bookings close two days before your event date at
                  8:00pm (NZT). Pickup instructions will usually be emailed the
                  day before your garment is ready to collect.
                </p>
                <p>
                  Need something last minute? Send us a message on Instagram or
                  email us, and we&apos;ll try our best to help you out!
                </p>
              </div>
            }
          />
        </RadioGroup>
        <p className="mt-2 text-xs text-gray-500">
          {deliveryType === DeliveryType.Delivery
            ? "Select the date of your event, your dress will usually arrive 1-2 days prior to this."
            : "Select the date of your event, your dress will usually be ready for pick up one day prior to this."}
        </p>
      </div>
    );
  };

  return (
    <div className="bg-white">
      <Toast toast={toast} setToast={setToast} href={"/cart"} />
      <div className="mx-auto max-w-2xl px-4 py-16 sm:px-6 lg:grid lg:max-w-7xl lg:grid-cols-2 lg:gap-x-8 lg:px-8">
        {/* Product details */}
        <div className="lg:max-w-lg lg:self-start">
          <div className="mt-4">
            <p className="text-sm text-gray-500">{dress?.brand}</p>
            <h1 className="text-3xl font-bold tracking-tight text-gray-900 sm:text-4xl">
              {dress?.name}
            </h1>
          </div>

          <section aria-labelledby="information-heading" className="mt-4">
            <h2 id="information-heading" className="sr-only">
              Product information
            </h2>

            <div className="flex items-center">
              {!offered ? (
                <p className="text-lg text-gray-500 sm:text-xl">
                  Not currently available
                </p>
              ) : isBuying ? (
                <p className="text-lg text-gray-900 sm:text-xl">
                  ${dress?.salePrice}{" "}
                  {hasRrp && (
                    <span className="text-xs text-gray-400">
                      RRP: <span className="line-through">${dress?.rrp}</span>
                    </span>
                  )}
                </p>
              ) : (
                <p className="text-lg text-gray-900 sm:text-xl">
                  ${dress?.price}{" "}
                  {hasRrp && (
                    <span className="text-xs text-gray-400">RRP: ${dress?.rrp}</span>
                  )}
                </p>
              )}
            </div>

            <div className="mt-4 space-y-6">
              <p className="text-base text-gray-500">{dress?.description}</p>
            </div>
          </section>
          <section aria-labelledby="options-heading">
            <h2 id="options-heading" className="sr-only">
              Product options
            </h2>

            <div className="mt-5">
              <RadioGroup className="flex items-center gap-1.5 text-sm font-medium text-gray-700">
                Stretch: {dress?.stretch}
                <Tooltip
                  position="right"
                  mobilePosition="bottom"
                  align="start"
                  content={
                    <div className="space-y-2">
                      <p>
                        We rate every dress from 1-3 based on how much the
                        fabric stretches to help you find the best fit.
                      </p>
                      <p>
                        <strong>1 – Minimal Stretch</strong>
                        <br />
                        Little to no stretch. We recommend choosing your usual
                        size.
                      </p>
                      <p>
                        <strong>2 – Moderate Stretch</strong>
                        <br />
                        Some stretch in the fabric. May comfortably fit around
                        half a size up or down.
                      </p>
                      <p>
                        <strong>3 – High Stretch</strong>
                        <br />
                        Very stretchy fabric. Can often fit one full size up or
                        down, depending on the style.
                      </p>
                      <p>
                        Please note: Every dress fits differently. Any
                        additional sizing information, fit advice, or
                        style-specific details will be listed under the Notes
                        section on each dress.
                      </p>
                      <p>
                        If you&apos;re still unsure about sizing, feel free to
                        email us or book a try-on appointment - we&apos;re
                        always happy to help you find the perfect fit!
                      </p>
                    </div>
                  }
                />
              </RadioGroup>
            </div>

            {dress?.condition && (
              <div className="mt-2">
                <RadioGroup className="flex items-center gap-1.5 text-sm font-medium text-gray-700">
                  Condition: {dress.condition}
                  <Tooltip
                    position="right"
                    mobilePosition="bottom"
                    content={
                      <div className="space-y-2">
                        <p>
                          We carefully inspect every dress before and after each
                          rental and assign it a Condition Rating based on its
                          overall wear.
                        </p>
                        <p>
                          <strong>Excellent</strong>
                          <br />
                          Like new with little to no visible signs of wear.
                        </p>
                        <p>
                          <strong>Great</strong>
                          <br />
                          Minor signs of wear from previous rentals that are not
                          noticeable when worn.
                        </p>
                        <p>
                          <strong>Good</strong>
                          <br />
                          Some visible signs of wear, such as light fabric wear
                          or small imperfections, but the dress is still in
                          great wearable condition.
                        </p>
                        <p>
                          <strong>Okay</strong>
                          <br />
                          More noticeable signs of wear or minor imperfections.
                          These dresses are still fully wearable and suitable
                          for hire, but have been priced accordingly.
                        </p>
                        <p>
                          Please note: As a designer dress rental business, many
                          of our garments have been loved by previous customers.
                          We would not aim to rent a dress with damage that
                          significantly impacts its appearance or wearability.
                          Any dress-specific imperfections will be disclosed in
                          the Notes section on the product page.
                        </p>
                      </div>
                    }
                  />
                </RadioGroup>
              </div>
            )}

            {dress?.notes && (
              <div className="mt-5">
                <RadioGroup className="block text-sm italic text-gray-700">
                  Notes: {dress?.notes}
                </RadioGroup>
              </div>
            )}

            {/* <ImageSelector images={images} classname="md:hidden py-10" /> */}
            <CoverFlow images={images} classname="lg:hidden" />

            {canRent && canBuy && (
              <div className="mt-6 flex gap-3" role="group" aria-label="Rent or buy">
                <Button
                  type="button"
                  variant={!isBuying ? "primary" : "tertiary"}
                  aria-pressed={!isBuying}
                  onClick={() => setMode("rent")}
                >
                  Rent ${dress.price}
                </Button>
                <Button
                  type="button"
                  variant={isBuying ? "primary" : "tertiary"}
                  aria-pressed={isBuying}
                  onClick={() => setMode("buy")}
                >
                  Buy ${dress.salePrice}
                </Button>
              </div>
            )}

            {!offered ? null : isBuying ? (
              <div>
                <label
                  htmlFor="buy-size"
                  className="block text-sm font-medium leading-6 text-gray-900 mt-4"
                >
                  Select a size
                </label>
                <select
                  id="buy-size"
                  name="buy-size"
                  value={size}
                  disabled={!buyable}
                  onChange={(e) => setSize(e.target.value)}
                  className="mt-2 block w-full rounded-md border-0 py-1.5 pl-3 pr-10 text-gray-900 ring-1 ring-inset ring-gray-300 sm:text-sm sm:leading-6"
                >
                  {!buyable && <option value="">Checking availability…</option>}
                  {buyable &&
                    buySizes.map((option) => (
                      <option key={option} value={option} disabled={!buyable[option]}>
                        {buyable[option] ? option : `${option} - not available to buy`}
                      </option>
                    ))}
                </select>
                {buyable && !buySizes.some((option) => buyable[option]) && (
                  <p className="mt-2 text-sm text-gray-500">
                    No sizes of this dress are available to buy right now.
                  </p>
                )}
                <p className="mt-4 text-xs text-gray-500">
                  Yours to keep. Posted anywhere in New Zealand for $
                  {SALE_SHIPPING_FEE.toFixed(2)} (+${RURAL_SURCHARGE.toFixed(2)} rural delivery).
                </p>
              </div>
            ) : (
              <>
                <Dropdown />

                <DeliverySelector />

                <Calendar
                  setSelectedDate={setSelectedDate}
                  sizes={sizes}
                  selectedSize={size}
                  deliveryType={deliveryType}
                  dressId={dress._id}
                />
              </>
            )}

            <div className="mt-10">
              <Button
                className="flex w-full items-center justify-center"
                disabled={
                  !offered ||
                  (isBuying ? !buyable?.[size] : selectedDate === "") ||
                  size == "" ||
                  isAddedToCart ||
                  isLoading
                }
                onClick={() => addDressToCart()}
              >
                {isAddedToCart ? "Added to cart" : "Add to cart"}
              </Button>
            </div>

            {holidayEnabled && !isBuying && (
              <p className="mt-6 rounded-md bg-rose-50 px-4 py-3 text-sm text-gray-700">
                Booking for Christmas or New Year&apos;s? Please refer to our{" "}
                <Link
                  href="/holiday"
                  className="font-medium text-secondary-pink underline underline-offset-2"
                >
                  Holiday Rentals
                </Link>{" "}
                for extended rental periods and updated pickup, postage and
                return dates.
              </p>
            )}
          </section>
        </div>
        <ImageSelector images={images} classname="hidden lg:block" />
      </div>
    </div>
  );
};

export default Product;
