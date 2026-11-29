import { NextResponse } from "next/server";
import { COLLECTIONS } from "@/lib/constants";
import { getDevOrdersByCustomerUid } from "@/lib/data/dev-order-store";
import {
  getAdminDb,
  isFirebaseAdminConfigured,
  verifyRequestUser,
} from "@/lib/firebase/admin";
import { expireOverdueOrdersInFirestore } from "@/lib/order-lifecycle";
import type { Order } from "@/types/domain";

export async function GET(request: Request) {
  const user = await verifyRequestUser(request);
  if (!user) {
    return NextResponse.json(
      { error: "Silakan masuk untuk melihat riwayat pesanan akun Anda." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  let orders: Order[] = [];

  if (!isFirebaseAdminConfigured()) {
    if (process.env.NODE_ENV !== "production") {
      orders = getDevOrdersByCustomerUid(user.uid);
    }
  } else {
    const db = getAdminDb();
    const snap = await db
      .collection(COLLECTIONS.orders)
      .where("customerUid", "==", user.uid)
      .get();

    const rawOrders: Order[] = snap.docs.map((doc) => ({
      ...(doc.data() as Omit<Order, "id">),
      id: doc.id,
    }));

    const synced = await expireOverdueOrdersInFirestore(db, rawOrders);
    orders = synced.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  const summaries = orders.map((order) => ({
    id: order.id,
    orderNumber: order.orderNumber,
    accessToken: order.accessToken,
    totalPrice: order.totalPrice,
    shippingFee: order.shippingFee,
    orderStatus: order.orderStatus,
    paymentStatus: order.paymentStatus,
    paymentExpiresAt: order.paymentExpiresAt,
    hasPaymentProof: Boolean(order.paymentProof?.imageUrl),
    cancelReason: order.cancelReason,
    deliveryMethod: order.customer.deliveryMethod,
    deliveryDate: order.customer.deliveryDate,
    deliveryTimeSlot: order.customer.deliveryTimeSlot,
    itemsCount: order.items.reduce((sum, item) => sum + item.quantity, 0),
    firstItemName: order.items[0]?.name ?? "Pesanan FairyGift",
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  }));

  return NextResponse.json(
    { orders: summaries },
    { headers: { "Cache-Control": "no-store" } }
  );
}
