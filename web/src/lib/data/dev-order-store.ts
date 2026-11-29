import { PAYMENT_EXPIRY_HOURS } from "@/lib/constants";
import {
  DEMO_GIFT_COMPONENTS,
  DEMO_PACKAGINGS,
  DEMO_PRODUCTS,
} from "@/lib/data/demo-seed";
import {
  extractOrderInventoryUsage,
  isOrderPaymentExpired,
} from "@/lib/order-lifecycle";
import type { Order, OrderItem, PublicPaymentLog } from "@/types/domain";

const globalForDevStore = globalThis as unknown as {
  __fgDevOrders?: Map<string, Order>;
  __fgDevOrderSeq?: number;
  __fgDevPaymentLogs?: Map<string, PublicPaymentLog[]>;
  __fgDevProductStocks?: Map<string, number>;
  __fgDevPackagingStocks?: Map<string, number>;
  __fgDevComponentStocks?: Map<string, number>;
};

function getOrderMap(): Map<string, Order> {
  if (!globalForDevStore.__fgDevOrders) {
    globalForDevStore.__fgDevOrders = new Map<string, Order>();
  }
  return globalForDevStore.__fgDevOrders;
}

function getPaymentLogMap(): Map<string, PublicPaymentLog[]> {
  if (!globalForDevStore.__fgDevPaymentLogs) {
    globalForDevStore.__fgDevPaymentLogs = new Map<string, PublicPaymentLog[]>();
  }
  return globalForDevStore.__fgDevPaymentLogs;
}

function getProductStockMap(): Map<string, number> {
  if (!globalForDevStore.__fgDevProductStocks) {
    globalForDevStore.__fgDevProductStocks = new Map(
      DEMO_PRODUCTS.map((p) => [p.id, p.stock ?? 15])
    );
  }
  return globalForDevStore.__fgDevProductStocks;
}

function getPackagingStockMap(): Map<string, number> {
  if (!globalForDevStore.__fgDevPackagingStocks) {
    globalForDevStore.__fgDevPackagingStocks = new Map(
      DEMO_PACKAGINGS.map((p) => [p.id, p.stock ?? 20])
    );
  }
  return globalForDevStore.__fgDevPackagingStocks;
}

function getComponentStockMap(): Map<string, number> {
  if (!globalForDevStore.__fgDevComponentStocks) {
    globalForDevStore.__fgDevComponentStocks = new Map(
      DEMO_GIFT_COMPONENTS.map((c) => [c.id, c.stock])
    );
  }
  return globalForDevStore.__fgDevComponentStocks;
}

export function getDevProductStock(productId: string, fallback = 15): number {
  const map = getProductStockMap();
  return map.has(productId) ? map.get(productId)! : fallback;
}

export function getDevPackagingStock(packagingId: string, fallback = 20): number {
  const map = getPackagingStockMap();
  return map.has(packagingId) ? map.get(packagingId)! : fallback;
}

export function getDevComponentStock(componentId: string, fallback = 0): number {
  const map = getComponentStockMap();
  return map.has(componentId) ? map.get(componentId)! : fallback;
}

export function adjustDevInventory(
  items: OrderItem[],
  direction: "reserve" | "restore"
): void {
  const usage = extractOrderInventoryUsage(items);
  const prodStocks = getProductStockMap();
  const packStocks = getPackagingStockMap();
  const compStocks = getComponentStockMap();

  for (const [id, qty] of usage.products.entries()) {
    const cur = prodStocks.get(id) ?? 15;
    prodStocks.set(id, direction === "restore" ? cur + qty : Math.max(0, cur - qty));
  }
  for (const [id, qty] of usage.packagings.entries()) {
    const cur = packStocks.get(id) ?? 20;
    packStocks.set(id, direction === "restore" ? cur + qty : Math.max(0, cur - qty));
  }
  for (const [id, qty] of usage.components.entries()) {
    const cur = compStocks.get(id) ?? 0;
    compStocks.set(id, direction === "restore" ? cur + qty : Math.max(0, cur - qty));
  }
}

export function expireOverdueDevOrders(): void {
  const nowIso = new Date().toISOString();
  const orders = getOrderMap();

  for (const [key, order] of orders.entries()) {
    if (isOrderPaymentExpired(order)) {
      if (!order.stockRestored) {
        adjustDevInventory(order.items, "restore");
      }
      orders.set(key, {
        ...order,
        orderStatus: "Cancelled",
        stockRestored: true,
        cancelledBy: "system",
        cancelledAt: nowIso,
        cancelReason: `Dibatalkan otomatis karena melewati batas waktu pembayaran ${PAYMENT_EXPIRY_HOURS} jam.`,
        updatedAt: nowIso,
      });
    }
  }
}

export function countActiveDevOrdersForDate(deliveryDate: string): number {
  expireOverdueDevOrders();
  let count = 0;
  for (const order of getOrderMap().values()) {
    if (
      order.orderStatus !== "Cancelled" &&
      order.customer.deliveryDate === deliveryDate
    ) {
      count += 1;
    }
  }
  return count;
}

export function nextDevOrderNumber(): string {
  const year = new Date().getFullYear();
  globalForDevStore.__fgDevOrderSeq = (globalForDevStore.__fgDevOrderSeq || 0) + 1;
  return `FG-${year}-${String(globalForDevStore.__fgDevOrderSeq).padStart(4, "0")}`;
}

export function findDevOrderByIdempotencyKey(key: string): Order | undefined {
  for (const order of getOrderMap().values()) {
    if (order.idempotencyKey === key) return order;
  }
  return undefined;
}

export function saveDevOrder(order: Order): void {
  getOrderMap().set(order.orderNumber.toUpperCase(), order);
}

export function updateDevOrder(
  orderNumber: string,
  updater: (current: Order) => Order
): Order | undefined {
  expireOverdueDevOrders();
  const key = orderNumber.trim().toUpperCase();
  const current = getOrderMap().get(key);
  if (!current) return undefined;
  const updated = updater(current);
  getOrderMap().set(key, updated);
  return updated;
}

export function getDevOrderByNumber(orderNumber: string): Order | undefined {
  expireOverdueDevOrders();
  return getOrderMap().get(orderNumber.trim().toUpperCase());
}

export function getDevOrdersByCustomerUid(uid: string): Order[] {
  expireOverdueDevOrders();
  const results: Order[] = [];
  for (const order of getOrderMap().values()) {
    if (order.customerUid === uid) {
      results.push(order);
    }
  }
  return results.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getDevPaymentLogs(orderNumber: string): PublicPaymentLog[] {
  return getPaymentLogMap().get(orderNumber.trim().toUpperCase()) ?? [];
}

export function addDevPaymentLog(
  orderNumber: string,
  log: PublicPaymentLog
): void {
  const key = orderNumber.trim().toUpperCase();
  const prev = getPaymentLogMap().get(key) ?? [];
  getPaymentLogMap().set(key, [log, ...prev]);
}
