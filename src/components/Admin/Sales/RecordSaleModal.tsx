import React from "react";
import Modal from "@/components/Modal";
import Button from "@/components/Button";
import Input from "@/components/Input";
import useAllDresses from "@/hooks/useAllDresses";
import { recordOfflineSale } from "@/api/admin";
import { DialogTitle } from "@headlessui/react";
import type { Booking } from "../../../../common/types";
import { isSellable, saleQuotaFor } from "../../../../lib/dresses/listingType";

const SIZES = ["XS", "S", "M", "L", "XL"];

interface RecordSaleModalProps {
  isOpen: boolean;
  setOpen: React.Dispatch<React.SetStateAction<boolean>>;
  onRecorded: () => void;
  // Every sale row, to say when this one goes past the "For sale" quantity.
  sales: Booking[];
}

// A sale made in person or over Instagram. It takes the copy out of rental
// stock exactly like an online purchase; the server refuses it if the copy has
// future rentals (lib/utils/saleAvailability.ts).
const RecordSaleModal = ({ isOpen, setOpen, onRecorded, sales }: RecordSaleModalProps) => {
  const { allDresses } = useAllDresses();
  const [dressId, setDressId] = React.useState("");
  const [size, setSize] = React.useState("");
  const [price, setPrice] = React.useState("");
  const [buyerName, setBuyerName] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [error, setError] = React.useState<string>();
  const [isSaving, setIsSaving] = React.useState(false);

  const sortedDresses = React.useMemo(
    () => [...(allDresses ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
    [allDresses],
  );
  const dress = sortedDresses.find((d) => d._id === dressId);
  const sizes = SIZES.filter(
    (s) => Number(dress?.[s.toLowerCase() as "xs"] ?? 0) > 0,
  );

  React.useEffect(() => {
    if (!dressId && sortedDresses.length > 0) setDressId(sortedDresses[0]._id);
  }, [dressId, sortedDresses]);

  React.useEffect(() => {
    if (!sizes.includes(size)) setSize(sizes[0] ?? "");
  }, [sizes, size]);

  // Counted as the reserve counts them (holds too). A sale made in person has
  // already happened, so going past the quantity is allowed, just flagged.
  // A Rent dress may keep old numbers in its hidden "For sale"; none apply.
  const quota = dress && size && isSellable(dress) ? saleQuotaFor(dress, size) : 0;
  const soldOfSize = sales.filter((sale) =>
    sale.items.some((item) => item.dressId === dressId && String(item.size) === size),
  ).length;
  const pastQuantity = !!dress && !!size && soldOfSize >= quota;

  React.useEffect(() => {
    if (!isOpen) {
      setPrice("");
      setBuyerName("");
      setNotes("");
      setError(undefined);
    }
  }, [isOpen]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!dressId || !size) return;
    setIsSaving(true);
    setError(undefined);
    try {
      await recordOfflineSale({
        dressId,
        size,
        price: price === "" ? undefined : Number(price),
        buyerName: buyerName.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      setOpen(false);
      onRecorded();
    } catch (err: any) {
      setError(err?.response?.data?.message ?? "Couldn't record the sale");
    } finally {
      setIsSaving(false);
    }
  };

  const selectClass =
    "mt-1 block w-full rounded-md border-0 py-1.5 pl-3 pr-10 text-gray-900 ring-1 ring-inset ring-gray-300 sm:text-sm sm:leading-6";

  return (
    <Modal isOpen={isOpen} setOpen={setOpen}>
      <form onSubmit={submit} className="space-y-4">
        <DialogTitle as="h3" className="text-base font-semibold text-gray-900">
          Record an offline sale
        </DialogTitle>
        <p className="text-sm text-gray-500">
          For a dress sold in person or by message. The copy stops being
          rentable straight away.
        </p>

        <label className="block text-sm font-medium text-gray-700">
          Dress
          <select
            value={dressId}
            onChange={(e) => setDressId(e.target.value)}
            className={selectClass}
          >
            {sortedDresses.map((d) => (
              <option key={d._id} value={d._id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>

        <label className="block text-sm font-medium text-gray-700">
          Size
          <select
            value={size}
            onChange={(e) => setSize(e.target.value)}
            className={selectClass}
          >
            {sizes.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          {pastQuantity && (
            <p className="mt-1 text-xs font-normal text-amber-700">
              {quota === 0
                ? "This size isn't set for sale in Studio."
                : `${soldOfSize} of the ${quota} for sale already sold or being paid for.`}{" "}
              This is beyond the quantity for sale, which is fine for a sale
              made in person.
            </p>
          )}
        </label>

        <label className="block text-sm font-medium text-gray-700">
          Price sold for
          <Input
            type="number"
            id="sale-price"
            name="sale-price"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder={
              dress?.salePrice != null
                ? `${dress.salePrice} (sale price)`
                : "Required: this dress has no sale price"
            }
          />
        </label>

        <label className="block text-sm font-medium text-gray-700">
          Buyer
          <Input
            type="text"
            id="sale-buyer"
            name="sale-buyer"
            value={buyerName}
            onChange={(e) => setBuyerName(e.target.value)}
            placeholder="Name or Instagram handle"
          />
        </label>

        <label className="block text-sm font-medium text-gray-700">
          Notes
          <Input
            type="text"
            id="sale-notes"
            name="sale-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="flex justify-end gap-3">
          <Button type="button" variant="tertiary" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" disabled={isSaving || !dressId || !size}>
            {isSaving ? "Recording…" : "Record sale"}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export default RecordSaleModal;
