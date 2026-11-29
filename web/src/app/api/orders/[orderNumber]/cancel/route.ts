import { NextResponse } from "next/server";
import { COLLECTIONS } from "@/lib/constants";
import {
  adjustDevInventory,
  getDevOrderByNumber,
  updateDevOrder,
} from "@/lib/data/dev-order-store";
import {
  getAdminDb,
  isFirebaseAdminConfigured,
  verifyRequestUser,
} from "@/lib/firebase/admin";
import {
  applyInventoryAdjustment,
  extractOrderInventoryUsage,
  readInventoryInTransaction,
} from "@/lib/order-lifecycle";
import { customerCancelOrderSchema } from "@/lib/validators";
import type { Order } from "@/types/domain";

export async function POST(
  request: Request,
  context: { params: Promise<{ orderNumber: string }> }
) {
  const authenticatedUser = await verifyRequestUser(request);
  if (!authenticatedUser) {
    return NextResponse.json(
      { error: "Silakan masuk ke akun Anda untuk membatalkan pesanan." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const { orderNumber } = await context.params;
  const normalizedOrderNumber = decodeURIComponent(orderNumber).trim().toUpperCase();

  let rawBody: unknown = {};
  try {
    rawBody = await request.json();
  } catch {
    rawBody = {};
  }

  const parsed = customerCancelOrderSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Alasan pembatalan terlalu panjang (maksimal 250 karakter)." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const reason =
    parsed.data.reason.trim() || "Dibatalkan sendiri oleh pelanggan sebelum pembayaran.";
  const nowIso = new Date().toISOString();

  if (!isFirebaseAdminConfigured()) {
    if (process.env.NODE_ENV === "production") {
      return NextResponse.json(
        { error: "Layanan sedang dalam pemeliharaan." },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }

    const existing = getDevOrderByNumber(normalizedOrderNumber);
    if (!existing) {
      return NextResponse.json(
        { error: "Pesanan tidak ditemukan." },
        { status: 404, headers: { "Cache-Control": "no-store" } }
      );
    }
    if (
      authenticatedUser.role !== "admin" &&
      existing.customerUid !== authenticatedUser.uid
    ) {
      return NextResponse.json(
        { error: "Anda tidak memiliki izin untuk membatalkan pesanan ini." },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      );
    }
    if (existing.orderStatus === "Cancelled") {
      return NextResponse.json(
        { error: "Pesanan ini sudah dibatalkan sebelumnya." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }
    if (existing.orderStatus !== "Pending" || existing.paymentStatus !== "Pending") {
      return NextResponse.json(
        {
          error:
            "Pesanan yang sudah dibayar atau sedang diproses tidak dapat dibatalkan mandiri. Hubungi admin via WhatsApp untuk bantuan.",
        },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (!existing.stockRestored) {
      adjustDevInventory(existing.items, "restore");
    }

    const updated = updateDevOrder(normalizedOrderNumber, (cur) => ({
      ...cur,
      orderStatus: "Cancelled",
      stockRestored: true,
      cancelledBy: "customer",
      cancelledAt: nowIso,
      cancelReason: reason,
      updatedAt: nowIso,
    }));

    return NextResponse.json(
      { ok: true, order: updated },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const db = getAdminDb();
  const snap = await db
    .collection(COLLECTIONS.orders)
    .where("orderNumber", "==", normalizedOrderNumber)
    .limit(1)
    .get();

  if (snap.empty) {
    return NextResponse.json(
      { error: "Pesanan tidak ditemukan." },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }

  const orderRef = snap.docs[0]!.ref;

  try {
    await db.runTransaction(async (tx) => {
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists) {
        throw new Error("Pesanan tidak ditemukan.");
      }

      const currentOrder: Order = {
        ...(orderSnap.data() as Omit<Order, "id">),
        id: orderSnap.id,
      };

      if (
        authenticatedUser.role !== "admin" &&
        currentOrder.customerUid !== authenticatedUser.uid
      ) {
        throw new Error("FORBIDDEN");
      }

      if (currentOrder.orderStatus === "Cancelled") {
        throw new Error("Pesanan ini sudah dibatalkan sebelumnya.");
      }

      if (
        currentOrder.orderStatus !== "Pending" ||
        currentOrder.paymentStatus !== "Pending"
      ) {
        throw new Error(
          "Pesanan yang sudah dibayar atau sedang diproses tidak dapat dibatalkan mandiri. Hubungi admin via WhatsApp untuk bantuan."
        );
      }

      if (!currentOrder.stockRestored) {
        const usage = extractOrderInventoryUsage(currentOrder.items || []);
        const invSnaps = await readInventoryInTransaction(tx, db, usage);
        applyInventoryAdjustment(tx, usage, invSnaps, "restore");
      }

      tx.update(orderRef, {
        orderStatus: "Cancelled",
        stockRestored: true,
        cancelledBy: "customer",
        cancelledAt: nowIso,
        cancelReason: reason,
        updatedAt: nowIso,
      });
    });

    return NextResponse.json(
      {
        ok: true,
        orderStatus: "Cancelled",
        cancelReason: reason,
        cancelledAt: nowIso,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    if (err instanceof Error && err.message === "FORBIDDEN") {
      return NextResponse.json(
        { error: "Anda tidak memiliki izin untuk membatalkan pesanan ini." },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      );
    }
    const message =
      err instanceof Error ? err.message : "Gagal membatalkan pesanan.";
    return NextResponse.json(
      { error: message },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}
