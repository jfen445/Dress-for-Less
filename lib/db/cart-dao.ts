import { CartType } from "../../common/types";
import { CartSchema } from "./schema";

export async function addToCart(cart: CartType) {
  const isSale = cart.kind === "sale";
  const newCartItem = await CartSchema.create({
    dressId: cart.dressId,
    userId: cart.userId,
    kind: isSale ? "sale" : "rental",
    // A purchase has no event date; storing one would be a fiction.
    dateBooked: isSale ? undefined : cart.dateBooked,
    size: cart.size,
    deliveryType: cart.deliveryType,
  });

  return newCartItem;
}

export async function getCart(userId: String) {
  return CartSchema.find(
    { userId },
    "dressId userId kind dateBooked size deliveryType",
  );
}

// The line already in this user's cart that the given one would duplicate.
// A purchase is one per dress and size; a rental one per date as well. Rental
// lines predating `kind` carry none, so the rental match must not demand it.
export async function getCartItem(line: CartType) {
  const filter =
    line.kind === "sale"
      ? { userId: line.userId, dressId: line.dressId, size: line.size, kind: "sale" }
      : {
          userId: line.userId,
          dressId: line.dressId,
          size: line.size,
          dateBooked: line.dateBooked,
          kind: { $ne: "sale" },
        };
  return CartSchema.findOne(
    filter,
    "dressId userId kind dateBooked size deliveryType",
  );
}

export async function removeItemFromCart(cartId: String) {
  return CartSchema.findByIdAndDelete(cartId);
}

// Scoped delete: only removes the item if it belongs to the given user.
// Returns null when the item doesn't exist or isn't owned by that user.
export async function removeItemFromCartForUser(cartId: String, userId: String) {
  return CartSchema.findOneAndDelete({ _id: cartId, userId });
}

export async function removeItemFromCartByFields(
  userId: String,
  dressId: String,
  dateBooked: String,
  size: String
) {
  return CartSchema.findOneAndDelete({ userId, dressId, dateBooked, size });
}

// A purchase's cart line, which has no dateBooked to match on. Scoped to sale
// lines so a rental of the same dress and size stays in the cart.
export async function removeSaleItemFromCart(
  userId: String,
  dressId: String,
  size: String,
) {
  return CartSchema.findOneAndDelete({ userId, dressId, size, kind: "sale" });
}
