import Button from "../Button";
import React from "react";
import { getCart, removeFromCart } from "@/api/cart";
import { useUserContext } from "@/context/UserContext";
import { CartItemType, CartType } from "../../../common/types";
import Link from "next/link";
import CartItems from "../CartItems";
import Spinner from "../Spinner";
import { isBookingAllowedForDate } from "../../../lib/utils/deliveryRules";
import Modal from "../Modal";
import { DialogTitle } from "@headlessui/react";
import { ExclamationCircleIcon } from "@heroicons/react/24/outline";
import { useSession } from "next-auth/react";
import { useGlobalContext } from "@/context/GlobalContext";
import useLocalStorage from "@/hooks/useLocalStorage";
import useNow from "@/hooks/useNow";
import useBookingCutoffs from "@/hooks/useBookingCutoffs";
import { useCartContext } from "@/context/CartContext";
import {
  cartLineKey,
  isSaleLine,
  linePrice,
  orderKindOfLines,
} from "../../../lib/cart/cartLine";
import { OrderKind } from "../../../common/enums/OrderKind";

const Cart = () => {
  const { refreshCart } = useCartContext();
  const { getDressById } = useGlobalContext();
  const { getItems, setItems, clearItems } =
    useLocalStorage<CartType[]>("localCart");
  const { userInfo } = useUserContext();
  const { status } = useSession();
  // One clock drives both the button and the per-item flags below, so a cart
  // left open past a cutoff disables itself instead of waiting for a refresh.
  const now = useNow();
  const cutoffOverrides = useBookingCutoffs();
  const [products, setProducts] = React.useState<CartItemType[]>([]);
  const [selectedProductIds, setSelectedProductIds] = React.useState<string[]>(
    [],
  );
  const [err, setErr] = React.useState<boolean>(false);
  const [isLoading, setIsLoading] = React.useState<boolean>(true);
  const [isOpen, setIsOpen] = React.useState<boolean>(false);

  const isUserValid: boolean =
    userInfo?.name &&
    userInfo?.email &&
    userInfo.instagramHandle &&
    userInfo.mobileNumber // removed photo check
      ? true
      : false;

  const query = React.useCallback(() => {
    const params = new URLSearchParams();
    selectedProductIds.forEach((id) => params.append("id", id.toString()));
    return params;
  }, [selectedProductIds]);

  const getUserCart = React.useCallback(async () => {
    setIsLoading(true);

    const buildCartProducts = async (cartItems: CartType[]) => {
      // One request per distinct dress, deduped and cached by getDressById —
      // a cart is a few lines, so this is cheaper than the whole catalogue by
      // orders of magnitude.
      const resolved = await Promise.all(
        cartItems.map(async (item) => ({
          item,
          dress: await getDressById(item.dressId),
        })),
      );

      const items = resolved
        .map(({ item, dress }) => {
          if (!dress) return null;

          const cartItemId = item._id ?? cartLineKey(item);
          const price = linePrice(item, dress);

          return {
            _id: dress._id,
            name: dress.name,
            description: dress.description,
            size: item.size,
            images: dress.images,
            tags: dress.tags,
            // The sale price for a purchase line, so every total downstream
            // (here and at checkout) is already the right figure.
            price: price ?? 0,
            unavailable: price === null,
            length: dress.length,
            brand: dress.brand,
            rrp: dress.rrp,
            stretch: dress.stretch,
            dateBooked: item.dateBooked,
            cartItemId,
            deliveryType: item.deliveryType,
            kind: isSaleLine(item) ? OrderKind.Sale : OrderKind.Rental,
          } as CartItemType;
        })
        .filter((product): product is CartItemType => Boolean(product));

      setProducts(items);
      setSelectedProductIds((prev) => {
        const filtered = prev.filter((id) =>
          items.some((product) => product.cartItemId === id),
        );
        if (filtered.length === 0 && items.length === 1) {
          return [items[0].cartItemId];
        }
        return filtered;
      });
      setErr(items.length === 0);
      setIsLoading(false);
    };

    try {
      if (userInfo && userInfo._id) {
        const data = await getCart(userInfo._id);
        const cartItems = (data.data ?? []) as CartType[];

        if (cartItems.length === 0) {
          setProducts([]);
          setSelectedProductIds([]);
          setErr(true);
          setIsLoading(false);
          return;
        }

        await buildCartProducts(cartItems);
        return;
      }

      const cartItems = getItems() ?? [];
      if (cartItems.length === 0) {
        setProducts([]);
        setSelectedProductIds([]);
        setErr(true);
        setIsLoading(false);
        return;
      }

      await buildCartProducts(cartItems);
    } catch (error) {
      setProducts([]);
      setSelectedProductIds([]);
      setErr(true);
      setIsLoading(false);
      console.error(error);
    }
  }, [getDressById, userInfo, getItems]);

  React.useEffect(() => {
    if (status === "loading") return;
    if (status === "authenticated" && !userInfo) return;
    // No catalogue to wait for any more: each line resolves its own dress, and
    // isLoading covers the gap.
    getUserCart().catch(() => setErr(true));
  }, [getUserCart, status, userInfo]);

  const removeItem = async (cartItemId: CartItemType) => {
    if (status === "unauthenticated") {
      const localCart = getItems() || ([] as CartType[]);

      const updatedCart = localCart.filter(
        (item) =>
          cartLineKey(item) !==
          cartLineKey({ ...cartItemId, dressId: cartItemId._id }),
      );

      setSelectedProductIds((prev) =>
        prev.filter((id) => id !== cartItemId.cartItemId),
      );

      if (updatedCart.length === 0) {
        clearItems();
        setProducts([]);
        setErr(true);
        refreshCart();
        return;
      }

      setItems(updatedCart);
      await getUserCart();
      refreshCart();
      return;
    }

    try {
      await removeFromCart(cartItemId.cartItemId);
      setSelectedProductIds((prev) =>
        prev.filter((id) => id !== cartItemId.cartItemId),
      );
      refreshCart();
      await getUserCart();
    } catch (error) {
      console.error(error);
    }
  };

  // Notice-from-today, the same gate the Calendar and the reserve apply. It
  // subsumes the past-date check this used to do, since every cutoff falls at
  // least a day before its event date. CartItems flags the offending rows off
  // the same predicate, so the disabled button always has a visible reason.
  const isCheckoutBlocked = () => {
    const selectedProducts = products.filter((item) =>
      selectedProductIds.includes(item.cartItemId),
    );

    // Rentals and purchases never check out together (the cart's grouping
    // already keeps them apart; this is the backstop).
    const kind = orderKindOfLines(selectedProducts);
    const rentals = selectedProducts.filter((item) => !isSaleLine(item));

    // Until the admin overrides load we can't tell, so checkout waits —
    // purchases have no date and don't.
    const hasLateDate =
      (rentals.length > 0 && cutoffOverrides === null) ||
      rentals.some(
        (item) =>
          cutoffOverrides !== null &&
          !isBookingAllowedForDate(
            item.dateBooked,
            item.deliveryType,
            cutoffOverrides,
            now,
          ),
      );

    const isEmpty = selectedProductIds.length == 0;
    const hasUnavailable = selectedProducts.some((item) => item.unavailable);

    return hasLateDate || isEmpty || kind === null || hasUnavailable;
  };

  const isAuthenticated = status === "authenticated";
  const checkoutDisabled = isCheckoutBlocked();

  return (
    <>
      <Modal isOpen={isOpen} setOpen={setIsOpen}>
        <div>
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-100">
            <ExclamationCircleIcon
              aria-hidden="true"
              className="h-6 w-6 text-red-600"
            />
          </div>
          <div className="mt-3 text-center sm:mt-5">
            <DialogTitle
              as="h3"
              className="text-base font-semibold leading-6 text-gray-900"
            >
              {isAuthenticated ? "Profile Incomplete" : "Login Required"}
            </DialogTitle>
            <div className="mt-2">
              <p className="text-sm text-gray-500">
                {isAuthenticated
                  ? "To checkout, you must complete your profile in account settings"
                  : "To checkout, you must login to your account"}
              </p>
            </div>
          </div>
        </div>
        <div className="mt-5 sm:mt-6">
          {isAuthenticated ? (
            <Link href={"/account"}>
              <Button
                type="button"
                onClick={() => setIsOpen(false)}
                className="inline-flex w-full justify-center"
              >
                Go to Account Settings
              </Button>
            </Link>
          ) : (
            <Link href={"/login"}>
              <Button
                type="button"
                onClick={() => setIsOpen(false)}
                className="inline-flex w-full justify-center"
              >
                Create an account
              </Button>
            </Link>
          )}
        </div>
      </Modal>
      <div className="bg-white">
        <div className="mx-auto max-w-2xl px-4 py-16 sm:px-6 sm:py-24 lg:px-0">
          <h1 className="text-center text-3xl font-bold tracking-tight text-gray-900 sm:text-4xl">
            Shopping Cart
          </h1>
          {isLoading ? (
            <div className="flex justify-center mt-20">
              <Spinner />
            </div>
          ) : (
            <>
              {!err ? (
                <>
                  <CartItems
                    products={products}
                    removeItem={removeItem}
                    selectedProducts={selectedProductIds}
                    setSelectedProducts={setSelectedProductIds}
                    now={now}
                    cutoffOverrides={cutoffOverrides}
                  />

                  <div className="mt-10 flex justify-center">
                    {isUserValid ? (
                      checkoutDisabled ? (
                        <Button type="button" disabled variant="secondary">
                          Checkout
                        </Button>
                      ) : (
                        <Link
                          href={{
                            pathname: "/checkout",
                            query: query().toString(),
                          }}
                        >
                          <Button type="submit" variant="secondary">
                            Checkout
                          </Button>
                        </Link>
                      )
                    ) : (
                      <Button
                        type="button"
                        disabled={false}
                        variant="secondary"
                        onClick={() => setIsOpen(true)}
                      >
                        Checkout
                      </Button>
                    )}
                  </div>
                </>
              ) : (
                <div className="w-full text-center my-10">
                  <h3 className="text-sm font-medium text-yellow-800">
                    Your cart is empty
                  </h3>
                </div>
              )}

              <div className="mt-6 text-center text-sm">
                <p>
                  {!err ? "or " : ""}
                  <a
                    href={"/dresses"}
                    className="font-medium text-secondary-pink hover:text-indigo-500"
                  >
                    Continue Shopping
                    <span aria-hidden="true"> &rarr;</span>
                  </a>
                </p>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default Cart;
