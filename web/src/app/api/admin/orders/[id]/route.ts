import { NextResponse } from "next/server";
import { COLLECTIONS } from "@/lib/constants";
import {
  getAdminDb,
  isFirebaseAdminConfigured,
  verifyAdminRequest,
} from "@/lib/firebase/admin";
import {
  applyInventoryAdjustment,
  assertSufficientStock,
  expireOverdueOrderInFirestore,
  extractOrderInventoryUsage,
  readInventoryInTransaction,
  validateAdminOrderTransition,
} from "@/lib/order-lifecycle";
import {
  orderStatusUpdateSchema,
  paymentVerificationSchema,
  shipmentUpdateSchema,
  shippingFeeUpdateSchema,
} from "@/lib/validators";
import type { Order, OrderShipment, PaymentLog } from "@/types/domain";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json(
      { error: "Koneksi penyimpanan data toko belum aktif." },
      { status: 503 }
    );
  }

  const admin = await verifyAdminRequest(request);
  if (!admin) {
    return NextResponse.json(
      { error: "Sesi admin tidak valid. Silakan masuk kembali." },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  const db = getAdminDb();
  const orderRef = db.collection(COLLECTIONS.orders).doc(id);
  const [orderSnap, logsSnap] = await Promise.all([
    orderRef.get(),
    orderRef.collection("paymentLogs").orderBy("verifiedAt", "desc").get(),
  ]);

  if (!orderSnap.exists) {
    return NextResponse.json({ error: "Pesanan tidak ditemukan." }, { status: 404 });
  }

  const rawOrder: Order = {
    ...(orderSnap.data() as Omit<Order, "id">),
    id: orderSnap.id,
  };
  const order = await expireOverdueOrderInFirestore(db, rawOrder);

  const paymentLogs = logsSnap.docs.map((d) => ({
    ...(d.data() as Omit<PaymentLog, "id">),
    id: d.id,
  }));

  return NextResponse.json({
    order,
    paymentLogs,
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json(
      { error: "Koneksi penyimpanan data toko belum aktif." },
      { status: 503 }
    );
  }

  const admin = await verifyAdminRequest(request);
  if (!admin) {
    return NextResponse.json(
      { error: "Sesi admin tidak valid. Silakan masuk kembali." },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Data perubahan belum terbaca. Muat ulang halaman lalu coba lagi." },
      { status: 400 }
    );
  }

  const hasOrderStatus = "orderStatus" in body;
  const hasPaymentStatus = "paymentStatus" in body;
  const hasShippingFee = "shippingFee" in body;
  const hasShipment = "shipment" in body;

  if (!hasOrderStatus && !hasPaymentStatus && !hasShippingFee && !hasShipment) {
    return NextResponse.json(
      { error: "Tidak ada perubahan yang dikirim." },
      { status: 400 }
    );
  }

  const parsedOrderStatus = hasOrderStatus
    ? orderStatusUpdateSchema.safeParse(body)
    : null;
  if (parsedOrderStatus && !parsedOrderStatus.success) {
    return NextResponse.json(
      { error: "Pilihan status pesanan tidak sesuai." },
      { status: 400 }
    );
  }

  const parsedPaymentStatus = hasPaymentStatus
    ? paymentVerificationSchema.safeParse(body)
    : null;
  if (parsedPaymentStatus && !parsedPaymentStatus.success) {
    return NextResponse.json(
      { error: "Pilihan status pembayaran tidak sesuai." },
      { status: 400 }
    );
  }

  const parsedShippingFee = hasShippingFee
    ? shippingFeeUpdateSchema.safeParse(body)
    : null;
  if (parsedShippingFee && !parsedShippingFee.success) {
    return NextResponse.json(
      {
        error:
          parsedShippingFee.error.flatten().fieldErrors.shippingFee?.[0] ||
          "Nominal ongkos kirim tidak valid.",
      },
      { status: 400 }
    );
  }

  const parsedShipment = hasShipment
    ? shipmentUpdateSchema.safeParse(body.shipment)
    : null;
  if (parsedShipment && !parsedShipment.success) {
    return NextResponse.json(
      {
        error: parsedShipment.error.issues[0]?.message || "Data pengiriman belum lengkap.",
      },
      { status: 400 }
    );
  }

  const db = getAdminDb();
  const orderRef = db.collection(COLLECTIONS.orders).doc(id);
  const nowIso = new Date().toISOString();

  try {
    const result = await db.runTransaction(async (tx) => {
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists) {
        return { notFound: true as const };
      }

      const currentOrder: Order = {
        ...(orderSnap.data() as Omit<Order, "id">),
        id: orderSnap.id,
      };

      const transition = validateAdminOrderTransition({
        currentOrder,
        requestedOrderStatus: parsedOrderStatus?.success
          ? parsedOrderStatus.data.orderStatus
          : undefined,
        requestedPaymentStatus: parsedPaymentStatus?.success
          ? parsedPaymentStatus.data.paymentStatus
          : undefined,
      });

      if (!transition.valid) {
        throw new Error(transition.error);
      }

      if (parsedShipment?.success) {
        if (currentOrder.customer.deliveryMethod === "pickup") {
          throw new Error("Pesanan ini diambil di toko, jadi tidak memakai resi.");
        }
        if (transition.nextOrderStatus === "Cancelled") {
          throw new Error("Pesanan ini sudah dibatalkan.");
        }
        if (transition.nextPaymentStatus !== "Paid") {
          throw new Error("Konfirmasi pembayaran dulu sebelum mengisi resi.");
        }
      }

      const {
        nextOrderStatus,
        nextPaymentStatus,
        shouldRestoreStock,
        shouldReserveStock,
        autoCancelledFromPayment,
      } = transition;

      const usage = extractOrderInventoryUsage(currentOrder.items || []);
      const hasAnyInventory =
        usage.products.size > 0 ||
        usage.packagings.size > 0 ||
        usage.components.size > 0;

      let invSnaps: Awaited<ReturnType<typeof readInventoryInTransaction>> | null =
        null;

      if ((shouldRestoreStock || shouldReserveStock) && hasAnyInventory) {
        invSnaps = await readInventoryInTransaction(tx, db, usage);
        if (shouldReserveStock) {
          assertSufficientStock(usage, invSnaps);
        }
      }

      // Perform all writes after all reads
      if (shouldRestoreStock && invSnaps) {
        applyInventoryAdjustment(tx, usage, invSnaps, "restore");
      } else if (shouldReserveStock && invSnaps) {
        applyInventoryAdjustment(tx, usage, invSnaps, "reserve");
      }

      const wasRestored = Boolean(currentOrder.stockRestored);
      const nextStockRestored = shouldRestoreStock
        ? true
        : shouldReserveStock
          ? false
          : wasRestored;

      const orderUpdate: Record<string, unknown> = {
        updatedAt: nowIso,
        stockRestored: nextStockRestored,
      };

      if (parsedOrderStatus?.success || autoCancelledFromPayment) {
        orderUpdate.orderStatus = nextOrderStatus;
      }

      if (
        nextOrderStatus === "Cancelled" &&
        currentOrder.orderStatus !== "Cancelled"
      ) {
        orderUpdate.cancelledBy = "admin";
        orderUpdate.cancelledAt = nowIso;
        const reason =
          parsedOrderStatus?.success && parsedOrderStatus.data.cancelReason
            ? parsedOrderStatus.data.cancelReason
            : autoCancelledFromPayment
              ? nextPaymentStatus === "Refunded"
                ? "Pesanan dibatalkan seiring pengembalian dana (Refunded)."
                : "Pesanan dibatalkan karena pembayaran ditolak."
              : "Dibatalkan oleh admin.";
        orderUpdate.cancelReason = reason;
      }

      if (parsedPaymentStatus?.success) {
        orderUpdate.paymentStatus = nextPaymentStatus;
        orderUpdate.verifiedAt = nowIso;
        orderUpdate.verifiedBy = admin.name;

        const logRef = orderRef.collection("paymentLogs").doc();
        tx.set(logRef, {
          fromStatus: currentOrder.paymentStatus,
          toStatus: nextPaymentStatus,
          note: parsedPaymentStatus.data.note || "",
          verifiedBy: admin.name,
          verifiedAt: nowIso,
        });
      }

      if (parsedShippingFee?.success) {
        if (currentOrder.customer.deliveryMethod === "pickup") {
          orderUpdate.shippingFee = 0;
        } else {
          orderUpdate.shippingFee = parsedShippingFee.data.shippingFee;
        }
      }

      let nextShipment: OrderShipment | undefined = currentOrder.shipment;
      if (parsedShipment?.success) {
        nextShipment = {
          ...parsedShipment.data,
          shippedAt: currentOrder.shipment?.shippedAt || nowIso,
        };
        orderUpdate.shipment = nextShipment;
      }

      tx.update(orderRef, orderUpdate);

      return {
        notFound: false as const,
        orderStatus: nextOrderStatus,
        paymentStatus: nextPaymentStatus,
        shippingFee:
          typeof orderUpdate.shippingFee === "number"
            ? (orderUpdate.shippingFee as number)
            : currentOrder.shippingFee,
        shipment: nextShipment,
        stockRestored: nextStockRestored,
        autoCancelledFromPayment,
        verifiedAt: parsedPaymentStatus?.success ? nowIso : currentOrder.verifiedAt,
        verifiedBy: parsedPaymentStatus?.success ? admin.name : currentOrder.verifiedBy,
        cancelReason:
          typeof orderUpdate.cancelReason === "string"
            ? (orderUpdate.cancelReason as string)
            : currentOrder.cancelReason,
        cancelledBy:
          typeof orderUpdate.cancelledBy === "string"
            ? (orderUpdate.cancelledBy as Order["cancelledBy"])
            : currentOrder.cancelledBy,
        cancelledAt:
          typeof orderUpdate.cancelledAt === "string"
            ? (orderUpdate.cancelledAt as string)
            : currentOrder.cancelledAt,
      };
    });

    if (result.notFound) {
      return NextResponse.json({ error: "Pesanan tidak ditemukan." }, { status: 404 });
    }

    return NextResponse.json({
      ok: true,
      orderStatus: result.orderStatus,
      paymentStatus: result.paymentStatus,
      shippingFee: result.shippingFee,
      shipment: result.shipment,
      stockRestored: result.stockRestored,
      autoCancelledFromPayment: result.autoCancelledFromPayment,
      verifiedAt: result.verifiedAt,
      verifiedBy: result.verifiedBy,
      cancelReason: result.cancelReason,
      cancelledBy: result.cancelledBy,
      cancelledAt: result.cancelledAt,
      updatedAt: nowIso,
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Gagal memperbarui status pesanan.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
