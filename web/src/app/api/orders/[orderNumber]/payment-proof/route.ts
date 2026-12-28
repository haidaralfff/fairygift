import { NextResponse } from "next/server";
import { COLLECTIONS } from "@/lib/constants";
import {
  getDevOrderByNumber,
  updateDevOrder,
} from "@/lib/data/dev-order-store";
import {
  getAdminDb,
  isFirebaseAdminConfigured,
  verifyRequestUser,
} from "@/lib/firebase/admin";
import {
  isCloudinaryConfigured,
  uploadImageToCloudinary,
  validateImageFile,
} from "@/lib/storage";
import { paymentProofMetadataSchema } from "@/lib/validators";
import type { Order, PaymentProof } from "@/types/domain";

const MAX_INLINE_PROOF_BYTES = 500 * 1024; // 500 KB fallback limit if Cloudinary isn't configured

export async function POST(
  request: Request,
  context: { params: Promise<{ orderNumber: string }> }
) {
  const authenticatedUser = await verifyRequestUser(request);
  if (!authenticatedUser) {
    return NextResponse.json(
      { error: "Silakan masuk ke akun Anda untuk mengunggah bukti pembayaran." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const { orderNumber } = await context.params;
  const normalizedOrderNumber = decodeURIComponent(orderNumber).trim().toUpperCase();

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Data bukti pembayaran belum terbaca. Coba pilih file ulang." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "Pilih foto atau tangkapan layar bukti transfer terlebih dahulu." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const validationError = validateImageFile(file);
  if (validationError) {
    return NextResponse.json(
      { error: validationError },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const metaParsed = paymentProofMetadataSchema.safeParse({
    senderName: String(formData.get("senderName") || ""),
    note: String(formData.get("note") || ""),
  });
  if (!metaParsed.success) {
    return NextResponse.json(
      { error: "Periksa kembali nama pengirim atau catatan transfer Anda." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  // Resolve target order and authorize owner before uploading
  let targetOrder: Order | null = null;
  let orderDocRef: FirebaseFirestore.DocumentReference | null = null;

  if (!isFirebaseAdminConfigured()) {
    if (process.env.NODE_ENV === "production") {
      return NextResponse.json(
        { error: "Layanan unggah bukti pembayaran sedang dalam pemeliharaan." },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }
    targetOrder = getDevOrderByNumber(normalizedOrderNumber) ?? null;
  } else {
    const snap = await getAdminDb()
      .collection(COLLECTIONS.orders)
      .where("orderNumber", "==", normalizedOrderNumber)
      .limit(1)
      .get();

    if (!snap.empty) {
      const doc = snap.docs[0]!;
      orderDocRef = doc.ref;
      targetOrder = { ...(doc.data() as Omit<Order, "id">), id: doc.id };
    }
  }

  if (!targetOrder) {
    return NextResponse.json(
      { error: "Pesanan tidak ditemukan." },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (
    authenticatedUser.role !== "admin" &&
    targetOrder.customerUid !== authenticatedUser.uid
  ) {
    return NextResponse.json(
      { error: "Anda tidak memiliki izin mengunggah bukti untuk pesanan ini." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (targetOrder.orderStatus === "Cancelled") {
    return NextResponse.json(
      {
        error:
          "Pesanan ini sudah dibatalkan sehingga tidak dapat menerima bukti pembayaran baru.",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (targetOrder.paymentStatus === "Paid") {
    return NextResponse.json(
      { error: "Pembayaran pesanan ini sudah terverifikasi Lunas." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  let imageUrl = "";
  try {
    if (isCloudinaryConfigured()) {
      const uploaded = await uploadImageToCloudinary(
        file,
        "fairygift/payment-proofs"
      );
      imageUrl = uploaded.url;
    } else {
      if (file.size > MAX_INLINE_PROOF_BYTES) {
        return NextResponse.json(
          {
            error:
              "Ukuran foto bukti transfer maksimal 500 KB (atau kirim langsung melalui WhatsApp admin).",
          },
          { status: 400, headers: { "Cache-Control": "no-store" } }
        );
      }
      const buffer = Buffer.from(await file.arrayBuffer());
      imageUrl = `data:${file.type};base64,${buffer.toString("base64")}`;
    }
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal mengunggah foto bukti transfer.";
    return NextResponse.json(
      { error: message },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }

  const nowIso = new Date().toISOString();
  // Firestore menolak nilai undefined, jadi kolom kosong tidak disertakan.
  const paymentProof: PaymentProof = {
    imageUrl,
    uploadedAt: nowIso,
    ...(metaParsed.data.senderName ? { senderName: metaParsed.data.senderName } : {}),
    ...(metaParsed.data.note ? { note: metaParsed.data.note } : {}),
  };

  if (orderDocRef) {
    await orderDocRef.update({
      paymentProof,
      updatedAt: nowIso,
    });
  } else {
    updateDevOrder(normalizedOrderNumber, (cur) => ({
      ...cur,
      paymentProof,
      updatedAt: nowIso,
    }));
  }

  return NextResponse.json(
    { ok: true, paymentProof },
    { status: 201, headers: { "Cache-Control": "no-store" } }
  );
}
