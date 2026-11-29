import { COLLECTIONS, PAYMENT_EXPIRY_HOURS } from "@/lib/constants";
import type { Order, OrderItem, OrderStatus, PaymentStatus } from "@/types/domain";

export interface InventoryUsage {
  products: Map<string, number>;
  packagings: Map<string, number>;
  components: Map<string, number>;
}

/**
 * Extracts aggregated inventory requirements across all ready-made products,
 * custom packagings, and custom gift components inside an order.
 */
export function extractOrderInventoryUsage(items: OrderItem[]): InventoryUsage {
  const products = new Map<string, number>();
  const packagings = new Map<string, number>();
  const components = new Map<string, number>();

  for (const item of items || []) {
    const itemQty = Math.max(0, Number(item.quantity || 0));
    if (itemQty <= 0) continue;

    if (item.type === "ready_made" && item.productId) {
      products.set(item.productId, (products.get(item.productId) || 0) + itemQty);
    } else if (item.type === "custom_gift" && item.customization) {
      if (item.customization.packagingId) {
        packagings.set(
          item.customization.packagingId,
          (packagings.get(item.customization.packagingId) || 0) + itemQty
        );
      }
      if (Array.isArray(item.customization.components)) {
        for (const comp of item.customization.components) {
          const qty = Math.max(0, Number(comp.quantity || 1)) * itemQty;
          if (qty > 0 && comp.componentId) {
            components.set(
              comp.componentId,
              (components.get(comp.componentId) || 0) + qty
            );
          }
        }
      }
    }
  }

  return { products, packagings, components };
}

export function computePaymentExpiryIso(fromMs = Date.now()): string {
  return new Date(fromMs + PAYMENT_EXPIRY_HOURS * 60 * 60 * 1000).toISOString();
}

export function isOrderPaymentExpired(order: Order, nowMs = Date.now()): boolean {
  if (order.orderStatus !== "Pending" || order.paymentStatus !== "Pending") {
    return false;
  }
  if (!order.paymentExpiresAt) return false;
  const expiryMs = Date.parse(order.paymentExpiresAt);
  return !Number.isNaN(expiryMs) && expiryMs <= nowMs;
}

export interface TransitionValidationInput {
  currentOrder: Order;
  requestedOrderStatus?: OrderStatus;
  requestedPaymentStatus?: PaymentStatus;
}

export type TransitionValidationResult =
  | {
      valid: true;
      nextOrderStatus: OrderStatus;
      nextPaymentStatus: PaymentStatus;
      shouldRestoreStock: boolean;
      shouldReserveStock: boolean;
      autoCancelledFromPayment: boolean;
    }
  | {
      valid: false;
      error: string;
    };

/**
 * Operational State Machine Guard for Admin order/payment updates:
 * - Processing / Ready / Completed require PaymentStatus === "Paid"
 * - Setting PaymentStatus to Rejected or Refunded auto-cancels the order
 * - Completed orders cannot be cancelled directly without Refunded payment
 * - Cancelled orders cannot be reactivated while payment is Rejected or Refunded
 * - Stock is restored on Cancelled / Rejected / Refunded (except Completed orders)
 */
export function validateAdminOrderTransition(
  input: TransitionValidationInput
): TransitionValidationResult {
  const { currentOrder, requestedOrderStatus, requestedPaymentStatus } = input;
  const hasOrderUpdate = requestedOrderStatus !== undefined;
  const hasPaymentUpdate = requestedPaymentStatus !== undefined;

  const nextPaymentStatus = requestedPaymentStatus ?? currentOrder.paymentStatus;
  let nextOrderStatus = requestedOrderStatus ?? currentOrder.orderStatus;
  let autoCancelledFromPayment = false;

  // 1. If payment becomes Rejected or Refunded, order cannot remain active
  if (
    hasPaymentUpdate &&
    (nextPaymentStatus === "Rejected" || nextPaymentStatus === "Refunded")
  ) {
    if (
      hasOrderUpdate &&
      (nextOrderStatus === "Processing" ||
        nextOrderStatus === "Ready" ||
        nextOrderStatus === "Completed")
    ) {
      return {
        valid: false,
        error:
          "Pesanan dengan pembayaran Ditolak atau Dana Dikembalikan tidak dapat diproses atau diselesaikan.",
      };
    }
    if (nextOrderStatus !== "Cancelled") {
      nextOrderStatus = "Cancelled";
      autoCancelledFromPayment = true;
    }
  }

  // 2. Active fulfillment states require Paid payment
  const requiresPaid =
    nextOrderStatus === "Processing" ||
    nextOrderStatus === "Ready" ||
    nextOrderStatus === "Completed";

  if (requiresPaid && nextPaymentStatus !== "Paid") {
    return {
      valid: false,
      error:
        "Pesanan belum berstatus Lunas. Verifikasi pembayaran menjadi 'Lunas' terlebih dahulu sebelum memproses atau menyelesaikan pesanan.",
    };
  }

  // 3. Completed order cannot be cancelled directly unless refunded
  if (
    currentOrder.orderStatus === "Completed" &&
    nextOrderStatus === "Cancelled" &&
    nextPaymentStatus !== "Refunded"
  ) {
    return {
      valid: false,
      error:
        "Pesanan yang sudah Selesai tidak dapat dibatalkan langsung. Ubah status pembayaran ke 'Dana Dikembalikan' jika melakukan refund.",
    };
  }

  // 4. Cannot reactivate a Cancelled order while payment is Rejected or Refunded
  if (
    currentOrder.orderStatus === "Cancelled" &&
    nextOrderStatus !== "Cancelled" &&
    (nextPaymentStatus === "Rejected" || nextPaymentStatus === "Refunded")
  ) {
    return {
      valid: false,
      error:
        "Ubah status pembayaran dari Ditolak/Dana Dikembalikan terlebih dahulu sebelum mengaktifkan kembali pesanan.",
    };
  }

  const wasRestored = Boolean(currentOrder.stockRestored);
  const willBeInactive =
    nextOrderStatus === "Cancelled" ||
    nextPaymentStatus === "Rejected" ||
    nextPaymentStatus === "Refunded";

  // Do not restore stock if order was already physically completed/handed over
  const canRestorePhysically = currentOrder.orderStatus !== "Completed";
  const shouldRestoreStock = !wasRestored && willBeInactive && canRestorePhysically;
  const shouldReserveStock = wasRestored && !willBeInactive;

  return {
    valid: true,
    nextOrderStatus,
    nextPaymentStatus,
    shouldRestoreStock,
    shouldReserveStock,
    autoCancelledFromPayment,
  };
}

export interface InventorySnapshots {
  products: Map<string, FirebaseFirestore.DocumentSnapshot>;
  packagings: Map<string, FirebaseFirestore.DocumentSnapshot>;
  components: Map<string, FirebaseFirestore.DocumentSnapshot>;
}

/**
 * Reads all inventory docs referenced by usage inside a Firestore transaction.
 */
export async function readInventoryInTransaction(
  tx: FirebaseFirestore.Transaction,
  db: FirebaseFirestore.Firestore,
  usage: InventoryUsage
): Promise<InventorySnapshots> {
  const productKeys = Array.from(usage.products.keys());
  const packagingKeys = Array.from(usage.packagings.keys());
  const componentKeys = Array.from(usage.components.keys());

  const [productSnaps, packagingSnaps, componentSnaps] = await Promise.all([
    Promise.all(
      productKeys.map((id) => tx.get(db.collection(COLLECTIONS.products).doc(id)))
    ),
    Promise.all(
      packagingKeys.map((id) => tx.get(db.collection(COLLECTIONS.packagings).doc(id)))
    ),
    Promise.all(
      componentKeys.map((id) =>
        tx.get(db.collection(COLLECTIONS.giftComponents).doc(id))
      )
    ),
  ]);

  const products = new Map<string, FirebaseFirestore.DocumentSnapshot>();
  productKeys.forEach((k, i) => products.set(k, productSnaps[i]!));

  const packagings = new Map<string, FirebaseFirestore.DocumentSnapshot>();
  packagingKeys.forEach((k, i) => packagings.set(k, packagingSnaps[i]!));

  const components = new Map<string, FirebaseFirestore.DocumentSnapshot>();
  componentKeys.forEach((k, i) => components.set(k, componentSnaps[i]!));

  return { products, packagings, components };
}

/**
 * Validates sufficient stock before reserving/reactivating an order.
 */
export function assertSufficientStock(
  usage: InventoryUsage,
  snaps: InventorySnapshots
): void {
  for (const [prodId, needed] of usage.products.entries()) {
    const snap = snaps.products.get(prodId);
    if (!snap?.exists) {
      throw new Error(
        "Salah satu paket kado pada pesanan ini sudah dihapus dari katalog sehingga pesanan tidak dapat diaktifkan kembali."
      );
    }
    const data = snap.data()!;
    if (typeof data.stock === "number") {
      if (!data.isAvailable || data.stock < needed) {
        throw new Error(
          `Stok paket "${String(data.name || "produk")}" tinggal ${data.stock} (dibutuhkan ${needed}).`
        );
      }
    } else if (!data.isAvailable) {
      throw new Error(
        `Paket "${String(data.name || "produk")}" sedang tidak tersedia.`
      );
    }
  }

  for (const [packId, needed] of usage.packagings.entries()) {
    const snap = snaps.packagings.get(packId);
    if (!snap?.exists) {
      throw new Error(
        "Kemasan pada pesanan ini sudah dihapus dari katalog sehingga pesanan tidak dapat diaktifkan kembali."
      );
    }
    const data = snap.data()!;
    if (typeof data.stock === "number") {
      if (!data.isAvailable || data.stock < needed) {
        throw new Error(
          `Stok kemasan "${String(data.name || "kemasan")}" tinggal ${data.stock} (dibutuhkan ${needed}).`
        );
      }
    } else if (!data.isAvailable) {
      throw new Error(
        `Kemasan "${String(data.name || "kemasan")}" sedang tidak tersedia.`
      );
    }
  }

  for (const [compId, needed] of usage.components.entries()) {
    const snap = snaps.components.get(compId);
    if (!snap?.exists) {
      throw new Error(
        "Sebagian isi kado pada pesanan ini sudah dihapus dari katalog sehingga pesanan tidak dapat diaktifkan kembali."
      );
    }
    const data = snap.data()!;
    const currentStock = Number(data.stock || 0);
    if (!data.isAvailable || currentStock < needed) {
      throw new Error(
        `Stok "${String(data.name || "isi kado")}" tinggal ${currentStock} buah (dibutuhkan ${needed}).`
      );
    }
  }
}

/**
 * Applies stock restore (+qty) or reserve (-qty) updates inside a Firestore transaction.
 */
export function applyInventoryAdjustment(
  tx: FirebaseFirestore.Transaction,
  usage: InventoryUsage,
  snaps: InventorySnapshots,
  direction: "restore" | "reserve"
): void {
  const applyCollection = (
    map: Map<string, number>,
    snapMap: Map<string, FirebaseFirestore.DocumentSnapshot>,
    requireNumericStock: boolean
  ) => {
    for (const [id, qty] of map.entries()) {
      const snap = snapMap.get(id);
      if (!snap?.exists) continue;
      const data = snap.data()!;
      if (!requireNumericStock && typeof data.stock !== "number") continue;

      const currentStock = Number(data.stock || 0);
      const nextStock =
        direction === "restore" ? currentStock + qty : Math.max(0, currentStock - qty);

      tx.update(snap.ref, {
        stock: nextStock,
        isAvailable:
          direction === "restore"
            ? currentStock === 0 && nextStock > 0
              ? true
              : Boolean(data.isAvailable)
            : nextStock > 0
              ? Boolean(data.isAvailable)
              : false,
      });
    }
  };

  applyCollection(usage.products, snaps.products, false);
  applyCollection(usage.packagings, snaps.packagings, false);
  applyCollection(usage.components, snaps.components, true);
}

/**
 * Atomically expires an overdue Pending unpaid order in Firestore and restores all reserved stocks.
 */
export async function expireOverdueOrderInFirestore(
  db: FirebaseFirestore.Firestore,
  order: Order
): Promise<Order> {
  if (!isOrderPaymentExpired(order)) return order;

  const orderRef = db.collection(COLLECTIONS.orders).doc(order.id);
  const nowIso = new Date().toISOString();

  try {
    const updated = await db.runTransaction(async (tx) => {
      const snap = await tx.get(orderRef);
      if (!snap.exists) return order;
      const live = { ...(snap.data() as Omit<Order, "id">), id: snap.id };
      if (!isOrderPaymentExpired(live)) return live;

      const usage = extractOrderInventoryUsage(live.items);
      const shouldRestore = !live.stockRestored;
      if (shouldRestore) {
        const invSnaps = await readInventoryInTransaction(tx, db, usage);
        applyInventoryAdjustment(tx, usage, invSnaps, "restore");
      }

      const patch: Partial<Order> = {
        orderStatus: "Cancelled",
        stockRestored: true,
        cancelledBy: "system",
        cancelledAt: nowIso,
        cancelReason: `Dibatalkan otomatis karena melewati batas waktu pembayaran ${PAYMENT_EXPIRY_HOURS} jam.`,
        updatedAt: nowIso,
      };
      tx.update(orderRef, patch);
      return { ...live, ...patch };
    });

    return updated;
  } catch {
    return order;
  }
}

export async function expireOverdueOrdersInFirestore(
  db: FirebaseFirestore.Firestore,
  orders: Order[]
): Promise<Order[]> {
  const overdue = orders.filter((o) => isOrderPaymentExpired(o));
  if (overdue.length === 0) return orders;

  const resolvedEntries = await Promise.all(
    overdue.map(async (ord) => [ord.id, await expireOverdueOrderInFirestore(db, ord)] as const)
  );
  const resolvedMap = new Map<string, Order>(resolvedEntries);

  return orders.map((ord) => resolvedMap.get(ord.id) ?? ord);
}
