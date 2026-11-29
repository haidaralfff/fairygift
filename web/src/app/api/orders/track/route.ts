import { NextResponse } from "next/server";
import { COLLECTIONS } from "@/lib/constants";
import { getDevOrderByNumber } from "@/lib/data/dev-order-store";
import { getAdminDb, isFirebaseAdminConfigured, verifyRequestUser } from "@/lib/firebase/admin";
import { normalizeWhatsAppNumber } from "@/lib/format";
import { orderTrackSchema } from "@/lib/validators";
import type { Order } from "@/types/domain";

export async function POST(request: Request) {
  const authenticatedUser = await verifyRequestUser(request);
  if (!authenticatedUser) {
    return NextResponse.json(
      {
        error:
          "Untuk menjaga privasi data antar pelanggan, Anda wajib masuk ke akun terlebih dahulu untuk melacak pesanan.",
      },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Permintaan tidak terbaca. Muat ulang halaman lalu coba lagi." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const parsed = orderTrackSchema.safeParse(body);
  if (!parsed.success) {
    const flattened = parsed.error.flatten().fieldErrors;
    const firstError =
      flattened.orderNumber?.[0] ||
      flattened.whatsapp?.[0] ||
      "Periksa kembali nomor pesanan dan nomor WhatsApp Anda.";
    return NextResponse.json(
      { error: firstError, issues: flattened },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const normalizedOrderNumber = parsed.data.orderNumber.trim().toUpperCase();
  const normalizedWhatsapp = normalizeWhatsAppNumber(parsed.data.whatsapp);

  let order: Order | null = null;

  if (!isFirebaseAdminConfigured()) {
    if (process.env.NODE_ENV === "production") {
      return NextResponse.json(
        { error: "Layanan pelacakan pesanan sedang dalam pemeliharaan." },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }
    order = getDevOrderByNumber(normalizedOrderNumber) ?? null;
  } else {
    const snap = await getAdminDb()
      .collection(COLLECTIONS.orders)
      .where("orderNumber", "==", normalizedOrderNumber)
      .limit(1)
      .get();

    if (!snap.empty) {
      const doc = snap.docs[0]!;
      order = { ...(doc.data() as Omit<Order, "id">), id: doc.id };
    }
  }

  if (
    !order ||
    normalizeWhatsAppNumber(order.customer.whatsapp) !== normalizedWhatsapp
  ) {
    return NextResponse.json(
      {
        error:
          "Pesanan tidak ditemukan atau nomor WhatsApp pemesan tidak sesuai. Pastikan keduanya sama seperti saat checkout.",
      },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (
    authenticatedUser.role !== "admin" &&
    order.customerUid &&
    order.customerUid !== authenticatedUser.uid
  ) {
    return NextResponse.json(
      {
        error:
          "Pesanan ini terikat pada akun pelanggan lain. Anda hanya dapat melacak pesanan dari akun Anda sendiri demi menjaga privasi.",
      },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  return NextResponse.json(
    {
      orderNumber: order.orderNumber,
      accessToken: order.accessToken,
      buyerName: order.customer.buyerName,
      totalPrice: order.totalPrice,
      orderStatus: order.orderStatus,
      paymentStatus: order.paymentStatus,
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
