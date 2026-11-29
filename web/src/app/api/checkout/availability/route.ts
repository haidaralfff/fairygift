import { NextResponse } from "next/server";
import {
  COLLECTIONS,
  DAILY_ORDER_QUOTA,
  MAKE_TO_ORDER_LEAD_DAYS,
  MAX_ORDER_ADVANCE_DAYS,
} from "@/lib/constants";
import { countActiveDevOrdersForDate } from "@/lib/data/dev-order-store";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { getMaxDeliveryDate, getMinDeliveryDate } from "@/lib/format";
import { expireOverdueOrdersInFirestore } from "@/lib/order-lifecycle";
import type { Order } from "@/types/domain";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const date = (searchParams.get("date") || "").trim();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json(
      { error: "Format tanggal harus YYYY-MM-DD." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const minDate = getMinDeliveryDate(MAKE_TO_ORDER_LEAD_DAYS);
  const maxDate = getMaxDeliveryDate(MAX_ORDER_ADVANCE_DAYS);

  if (date < minDate || date > maxDate) {
    return NextResponse.json(
      {
        date,
        quota: DAILY_ORDER_QUOTA,
        activeOrders: 0,
        remaining: 0,
        isFull: true,
        outOfRange: true,
        minDate,
        maxDate,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  let activeOrders = 0;

  if (!isFirebaseAdminConfigured()) {
    activeOrders = countActiveDevOrdersForDate(date);
  } else {
    const db = getAdminDb();
    const snap = await db
      .collection(COLLECTIONS.orders)
      .where("customer.deliveryDate", "==", date)
      .get();

    const rawOrders: Order[] = snap.docs.map((d) => ({
      ...(d.data() as Omit<Order, "id">),
      id: d.id,
    }));
    const syncedOrders = await expireOverdueOrdersInFirestore(db, rawOrders);
    activeOrders = syncedOrders.filter((o) => o.orderStatus !== "Cancelled").length;
  }

  const remaining = Math.max(0, DAILY_ORDER_QUOTA - activeOrders);

  return NextResponse.json(
    {
      date,
      quota: DAILY_ORDER_QUOTA,
      activeOrders,
      remaining,
      isFull: remaining <= 0,
      outOfRange: false,
      minDate,
      maxDate,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
