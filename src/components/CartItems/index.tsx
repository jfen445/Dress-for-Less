import { ExclamationCircleIcon } from "@heroicons/react/20/solid";
import React from "react";
import Image from "next/image";
import { CartItemType } from "../../../common/types";
import dayjs, { Dayjs } from "dayjs";
import { auckland } from "../../../lib/utils/timezone";
import {
  isBookingAllowedForDate,
  type CutoffOverride,
} from "../../../lib/utils/deliveryRules";
import { useRouter } from "next/router";
import Button from "../Button";
import { sizedImageUrl } from "../../../sanity/lib/image";
import { isSaleLine, lineHref } from "../../../lib/cart/cartLine";

// Purchases have no date, so they form one group of their own. Selecting from
// a group clears every other group, which is what keeps a purchase and a
// rental from ever reaching checkout together.
const PURCHASES_GROUP = "purchases";

interface ICartType {
  products: CartItemType[];
  selectedProducts: string[];
  setSelectedProducts: React.Dispatch<React.SetStateAction<string[]>>;
  removeItem: (cartItemId: CartItemType) => void;
  // Passed down rather than read here, so the rows flagged below and the parent's
  // Checkout button are always judging against the same instant.
  now: Dayjs;
  // Null while loading: no row is flagged until we know, and the parent holds
  // the Checkout button meanwhile.
  cutoffOverrides: CutoffOverride[] | null;
}

const CartItems = ({
  products,
  removeItem,
  selectedProducts,
  setSelectedProducts,
  now,
  cutoffOverrides,
}: ICartType) => {
  const router = useRouter();

  const navigateToDressProduct = (product: CartItemType) => {
    router.push(lineHref(product, product._id));
  };

  const groupedByDate = React.useCallback(() => {
    const grouped = products.reduce(
      (acc: Record<string, CartItemType[]>, item) => {
        const dateKey = isSaleLine(item)
          ? PURCHASES_GROUP
          : auckland.format(item.dateBooked);
        acc[dateKey] = acc[dateKey] || [];
        acc[dateKey].push(item);
        return acc;
      },
      {},
    );

    const groups = Object.entries(grouped).map(([date, items]) => ({
      date,
      items,
    }));

    groups.sort((a, b) =>
      a.date === PURCHASES_GROUP
        ? -1
        : b.date === PURCHASES_GROUP
          ? 1
          : a.date < b.date
            ? -1
            : a.date > b.date
              ? 1
              : 0,
    );

    return groups;
  }, [products]);

  const formatDate = (date: string) => {
    return dayjs(date).format("dddd, D MMMM YYYY");
  };

  const sumPrices = () => {
    return products
      .filter((product) => selectedProducts.includes(product.cartItemId))
      .reduce((n, { price }) => n + price, 0)
      .toFixed(2);
  };

  const handleCheckboxEvent = (
    selected: boolean,
    id: string[],
    groupId: string[],
  ) => {
    if (selected) {
      const filteredArray = selectedProducts
        .filter((item) => groupId.includes(item))
        .concat(id);

      setSelectedProducts(filteredArray);
    } else {
      const filteredArray = selectedProducts.filter(
        (item) => !id.includes(item),
      );
      setSelectedProducts(filteredArray);
    }
  };

  // The cutoff subsumes the past-date check this used to do — every cutoff falls
  // at least a day before its event date — so one predicate covers both.
  const isTooLateToBook = (product: CartItemType) =>
    !isSaleLine(product) &&
    cutoffOverrides !== null &&
    !isBookingAllowedForDate(
      product.dateBooked,
      product.deliveryType,
      cutoffOverrides,
      now,
    );

  return (
    <form className="mt-12">
      <section aria-labelledby="cart-heading">
        <h2 id="cart-heading" className="sr-only">
          Items in your shopping cart
        </h2>
        <p className="mb-4 text-sm text-gray-500">
          Rentals are grouped by the day they&apos;re booked for, and
          purchases sit in a group of their own. You can check out one group
          at a time - select items from a single group to continue.
        </p>

        <ul
          role="list"
          className="divide-y divide-gray-200 border-b border-t border-gray-200"
        >
          {groupedByDate().map(({ date, items }) => {
            return (
              <React.Fragment key={date}>
                <div className="bg-pink-100 flex px-2 items-center font-semibold">
                  <input
                    type="checkbox"
                    id="horns"
                    name="horns"
                    className="h-4 w-4 mr-4 rounded accent-secondary-pink"
                    checked={items
                      .map((d) => d.cartItemId)
                      .every((item) => selectedProducts.includes(item))}
                    onChange={(e) =>
                      handleCheckboxEvent(
                        e.target.checked,
                        items.map((d) => d.cartItemId),
                        items.map((d) => d.cartItemId),
                      )
                    }
                  />
                  {date === PURCHASES_GROUP ? "Purchases" : formatDate(date)}
                </div>

                {items.map((product) => (
                  <li key={product.cartItemId} className="flex py-6 px-2">
                    <div className="flex mr-4 ">
                      <input
                        type="checkbox"
                        id="horns"
                        name="horns"
                        className="h-4 w-4 rounded accent-secondary-pink"
                        checked={selectedProducts.includes(product.cartItemId)}
                        onChange={(e) =>
                          handleCheckboxEvent(
                            e.target.checked,
                            [product.cartItemId],
                            items.map((d) => d.cartItemId),
                          )
                        }
                      />
                    </div>

                    <div
                      className="relative h-24 w-24 flex-shrink-0 cursor-pointer sm:h-32 sm:w-32"
                      onClick={() => navigateToDressProduct(product)}
                    >
                      <Image
                        alt={product.name}
                        src={sizedImageUrl(product.images[0], { width: 256 })}
                        fill
                        sizes="128px"
                        className="rounded-md object-cover object-center"
                      />
                    </div>

                    <div className="ml-4 flex flex-1 flex-col sm:ml-6 cursor-pointer">
                      <div>
                        <div className="flex justify-between">
                          <h4 className="text-sm">
                            <a
                              href={lineHref(product, product._id)}
                              className="font-medium text-gray-700 hover:text-gray-800"
                            >
                              {product.name}
                            </a>
                          </h4>
                          <p className="ml-4 text-sm font-medium text-gray-900">
                            {product.unavailable ? "" : `$${product.price}`}
                          </p>
                        </div>

                        <p className="mt-1 text-sm text-gray-500">
                          Size: {product.size}
                        </p>
                        {isSaleLine(product) ? (
                          <p className="mt-1 text-sm text-gray-500">
                            To buy
                          </p>
                        ) : (
                          <p className="mt-1 text-sm text-gray-500">
                            Booked for: {formatDate(product.dateBooked)}
                          </p>
                        )}
                        <p className="mt-1 text-sm text-gray-500">
                          {product.deliveryType}
                        </p>
                        {product.unavailable && (
                          <div className="mt-1 flex flex-row items-baseline text-red-600">
                            <ExclamationCircleIcon className="size-4 shrink-0 self-center" />
                            <p className="ml-1 text-sm">
                              {isSaleLine(product)
                                ? "No longer for sale"
                                : "No longer available to rent"}{" "}
                              - remove it to check out.
                            </p>
                          </div>
                        )}
                        {isTooLateToBook(product) && (
                          <div className="mt-1 flex flex-row items-baseline text-red-600">
                            <ExclamationCircleIcon className="size-4 shrink-0 self-center" />
                            <p className="ml-1 text-sm">
                              Too late to book this date - remove it to check
                              out.
                            </p>
                          </div>
                        )}
                      </div>

                      <div className="mt-4 flex flex-1 items-end justify-end">
                        <div className="ml-4">
                          <Button
                            type="button"
                            variant="ghost"
                            className="text-sm font-medium text-secondary-pink hover:text-indigo-500"
                            onClick={() => removeItem(product)}
                          >
                            <span>Remove</span>
                          </Button>
                        </div>
                      </div>
                    </div>
                  </li>
                ))}
              </React.Fragment>
            );
          })}
        </ul>
      </section>

      {/* Order summary */}
      <section aria-labelledby="summary-heading" className="mt-10">
        <h2 id="summary-heading" className="sr-only">
          Order summary
        </h2>

        <div>
          <dl className="space-y-4">
            <div className="flex items-center justify-between">
              <dt className="text-base font-medium text-gray-900">Subtotal</dt>
              <dd className="ml-4 text-base font-medium text-gray-900">
                ${sumPrices()}
              </dd>
            </div>
          </dl>
          <p className="mt-1 text-sm text-gray-500">
            Shipping and taxes will be calculated at checkout.
          </p>
        </div>
      </section>
    </form>
  );
};

export default CartItems;
