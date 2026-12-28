import { NextResponse } from "next/server";
import { COLLECTIONS } from "@/lib/constants";
import {
  getDevOrderByNumber,
  getDevPaymentLogs,
} from "@/lib/data/dev-order-store";
import {
  getAdminDb,
  isFirebaseAdminConfigured,
  verifyRequestUser,
} from "@/lib/firebase/admin";
import { buildWhatsAppOrderMessage, buildWhatsAppOrderUrl } from "@/lib/format";
import { expireOverdueOrderInFirestore } from "@/lib/order-lifecycle";
import type { Order, PaymentLog, PublicPaymentLog } from "@/types/domain";

export async function GET(
  request: Request,
  context: { params: Promise<{ orderNumber: string }> }
) {
  const { orderNumber } = await context.params;
  const normalizedOrderNumber = decodeURIComponent(orderNumber).trim().toUpperCase();
  const { searchParams } = new URL(request.url);
  const token = searchParams.get("t") || "";

  let order: Order | null = null;
  let paymentLogs: PublicPaymentLog[] = [];
  let orderDocRef: FirebaseFirestore.DocumentReference | null = null;

  if (!isFirebaseAdminConfigured()) {
    if (process.env.NODE_ENV !== "production") {
      order = getDevOrderByNumber(normalizedOrderNumber) ?? null;
      if (order) {
        paymentLogs = getDevPaymentLogs(order.orderNumber);
      }
    }
  } else {
    const db = getAdminDb();
    const snap = await db
      .collection(COLLECTIONS.orders)
      .where("orderNumber", "==", normalizedOrderNumber)
      .limit(1)
      .get();

    if (!snap.empty) {
      const doc = snap.docs[0]!;
      orderDocRef = doc.ref;
      const rawOrder: Order = {
        ...(doc.data() as Omit<Order, "id">),
        id: doc.id,
      };
      order = await expireOverdueOrderInFirestore(db, rawOrder);
    }
  }

  if (!order) {
    return NextResponse.json(
      { error: "Pesanan tidak ditemukan." },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }

  const authenticatedUser = await verifyRequestUser(request);

  if (
    authenticatedUser &&
    authenticatedUser.role !== "admin" &&
    order.customerUid &&
    order.customerUid !== authenticatedUser.uid
  ) {
    return NextResponse.json(
      {
        error:
          "Anda tidak memiliki akses ke pesanan pelanggan lain demi menjaga privasi data.",
      },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const isOwnerOrAdmin =
    Boolean(authenticatedUser) &&
    (authenticatedUser!.role === "admin" ||
      (order.customerUid && order.customerUid === authenticatedUser!.uid));

  const hasValidToken = Boolean(token && order.accessToken === token);

  // Must either be authenticated owner/admin or hold matching accessToken
  if (!isOwnerOrAdmin && !hasValidToken) {
    return NextResponse.json(
      {
        error:
          "Untuk menjaga privasi data antar pelanggan, silakan masuk ke akun pemilik pesanan untuk melihat nota.",
      },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  // Load paymentLogs for both authenticated owner/admin AND valid token holders
  if (orderDocRef) {
    const logsSnap = await orderDocRef
      .collection("paymentLogs")
      .orderBy("verifiedAt", "desc")
      .get();

    paymentLogs = logsSnap.docs.map((logDoc) => {
      const logData = logDoc.data() as Omit<PaymentLog, "id">;
      return {
        id: logDoc.id,
        fromStatus: logData.fromStatus,
        toStatus: logData.toStatus,
        note: logData.note || "",
        verifiedAt: logData.verifiedAt,
      };
    });
  }

  return NextResponse.json(
    {
      order: {
        id: order.id,
        orderNumber: order.orderNumber,
        customer: order.customer,
        items: order.items,
        totalPrice: order.totalPrice,
        shippingFee: order.shippingFee,
        shipment: order.shipment,
        orderStatus: order.orderStatus,
        paymentStatus: order.paymentStatus,
        paymentExpiresAt: order.paymentExpiresAt,
        paymentProof: order.paymentProof,
        cancelReason: order.cancelReason,
        cancelledBy: order.cancelledBy,
        cancelledAt: order.cancelledAt,
        verifiedAt: order.verifiedAt,
        createdAt: order.createdAt,
        updatedAt: order.updatedAt,
      },
      paymentLogs,
      whatsappUrl: buildWhatsAppOrderUrl(order),
      whatsappMessage: buildWhatsAppOrderMessage(order),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
