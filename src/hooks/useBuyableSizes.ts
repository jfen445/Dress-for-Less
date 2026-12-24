import React from "react";
import { getAllBookingsByDress, getBlockOutsByDress } from "@/api/booking";
import { buyableSizes } from "../../lib/utils/saleAvailability";
import { auckland } from "../../lib/utils/timezone";

// Which sizes of a dress can be bought right now, keyed by upper-case size.
// Null until loaded: nothing is offered until we know. Reads the same rows as
// the Calendar and applies the reserve's rule (lib/utils/saleAvailability.ts).
export default function useBuyableSizes(
  dressId: string,
  stock: Record<string, number | undefined>,
  quotas: Record<string, number>,
  enabled: boolean,
): Record<string, boolean> | null {
  const [result, setResult] = React.useState<Record<string, boolean> | null>(
    null,
  );
  // stock is rebuilt on each render by the caller; key on its contents.
  const stockKey = JSON.stringify(stock);
  const quotaKey = JSON.stringify(quotas);

  React.useEffect(() => {
    // Never show one dress's answer while another's is loading.
    setResult(null);
    if (!enabled || !dressId) return;
    let cancelled = false;

    Promise.all([getAllBookingsByDress(dressId), getBlockOutsByDress(dressId)])
      .then(([bookings, blockOuts]) => {
        if (cancelled) return;
        setResult(
          buyableSizes(
            JSON.parse(stockKey),
            JSON.parse(quotaKey),
            bookings.data ?? [],
            blockOuts.data ?? [],
            auckland.now().format("YYYY-MM-DD"),
          ),
        );
      })
      .catch((err) => {
        console.error("Failed to load availability to buy:", err);
        // Fail closed: offer nothing rather than a size we can't stand behind.
        if (!cancelled) setResult({});
      });

    return () => {
      cancelled = true;
    };
  }, [dressId, stockKey, quotaKey, enabled]);

  return result;
}
