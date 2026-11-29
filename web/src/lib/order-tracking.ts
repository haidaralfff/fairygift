import type { OrderStatus, PaymentStatus } from "@/types/domain";

const RECENT_ORDERS_STORAGE_KEY = "fairygift_recent_orders_v1";
const MAX_RECENT_ORDERS = 5;

export interface RecentOrderEntry {
  orderNumber: string;
  accessToken: string;
  buyerName: string;
  totalPrice: number;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  createdAt: string;
  updatedAt: string;
}

export function getRecentOrders(): RecentOrderEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENT_ORDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RecentOrderEntry =>
        Boolean(item) &&
        typeof item.orderNumber === "string" &&
        typeof item.accessToken === "string" &&
        item.orderNumber.length > 0 &&
        item.accessToken.length > 0
    );
  } catch {
    return [];
  }
}

export function saveRecentOrder(entry: RecentOrderEntry): void {
  if (typeof window === "undefined") return;
  try {
    const existing = getRecentOrders().filter(
      (item) => item.orderNumber.toUpperCase() !== entry.orderNumber.toUpperCase()
    );
    const next = [entry, ...existing].slice(0, MAX_RECENT_ORDERS);
    window.localStorage.setItem(RECENT_ORDERS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors (private browsing / quota exceeded)
  }
}

export function removeRecentOrder(orderNumber: string): RecentOrderEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const next = getRecentOrders().filter(
      (item) => item.orderNumber.toUpperCase() !== orderNumber.toUpperCase()
    );
    window.localStorage.setItem(RECENT_ORDERS_STORAGE_KEY, JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
}
