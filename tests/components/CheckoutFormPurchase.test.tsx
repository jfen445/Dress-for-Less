import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import React from "react";

// What a purchase checkout changes about the form, and nothing else: the
// address, billing and terms handling are shared with rentals unchanged.

vi.mock("next-auth/react", () => ({
  useSession: () => ({ data: { user: { email: "ada@example.com" } } }),
}));
vi.mock("@stripe/stripe-js", () => ({ loadStripe: vi.fn(() => null) }));
vi.mock("@stripe/react-stripe-js", () => ({
  Elements: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock("@/hooks/useNow", async () => {
  const { auckland } = await import("../../lib/utils/timezone");
  return { default: () => auckland.toZone("2026-06-01T09:00:00+12:00") };
});
// Overrides never arrive: a rental would wait on them, a purchase must not.
vi.mock("@/hooks/useBookingCutoffs", () => ({ default: () => null }));
const getClientSecret = vi.fn(async () => ({ data: { clientSecret: "cs" } }));
vi.mock("@/api/payment", () => ({ getClientSecret }));
vi.mock("@/api/coupon", () => ({ redeemCouponCode: vi.fn() }));
vi.mock("@/components/Checkout/CheckoutForm/AddressForm", () => ({ default: () => null }));
vi.mock("@/components/Checkout/CheckoutForm/BillingForm", () => ({ default: () => null }));
vi.mock("@/components/Checkout/TermsModal", () => ({ default: () => null }));
vi.mock("@/components/Checkout/PaymentForm", () => ({ default: () => null }));
vi.mock("@/components/Checkout/FreeCheckoutConfirmation", () => ({ default: () => null }));
vi.mock("@/components/Checkout", async () => {
  const react = await import("react");
  return { ProductContext: react.createContext<any>({}) };
});

const { ProductContext } = await import("@/components/Checkout");
const CheckoutForm = (await import("@/components/Checkout/CheckoutForm")).default;

const purchase = {
  _id: "dress-1",
  name: "Red Gown",
  price: 200,
  size: "M",
  dateBooked: "",
  deliveryType: "Delivery",
  kind: "sale",
};
const rental = { ...purchase, price: 50, dateBooked: "2026-07-10", kind: "rental" };

function renderForm(products: unknown[], orderKind: string | null) {
  return render(
    <ProductContext.Provider
      value={{
        products,
        orderKind,
        totalPrice: 21500,
        availableCoupons: [],
        setAvailableCoupons: vi.fn(),
        selectedCouponIds: [],
        setSelectedCouponIds: vi.fn(),
        validatedAddress: null,
      } as any}
    >
      <CheckoutForm />
    </ProductContext.Provider>,
  );
}

beforeEach(() => vi.clearAllMocks());

describe("CheckoutForm for a purchase", () => {
  it("offers no coupons", () => {
    renderForm([purchase], "sale");

    expect(screen.queryByRole("heading", { name: "Coupons" })).toBeNull();
  });

  it("does not wait on the booking cut-offs", () => {
    renderForm([purchase], "sale");

    expect(screen.getByRole("button", { name: /continue to payment/i })).toBeEnabled();
  });

  // Contrast: the same unloaded overrides hold a rental back.
  it("a rental still waits on them", () => {
    renderForm([rental], "rental");

    expect(screen.getByRole("button", { name: /continue to payment/i })).toBeDisabled();
    expect(screen.getByRole("heading", { name: "Coupons" })).toBeInTheDocument();
  });

  it("refuses a mixed selection outright", () => {
    renderForm([purchase, rental], null);

    expect(screen.getByText(/have to be checked out separately/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /continue to payment/i })).toBeNull();
  });
});
