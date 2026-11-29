import { NextResponse } from "next/server";
import { z } from "zod";
import { COLLECTIONS } from "@/lib/constants";
import { registerDevCustomer } from "@/lib/data/dev-auth-store";
import {
  extractBearerToken,
  getAdminAuth,
  getAdminDb,
  isFirebaseAdminConfigured,
} from "@/lib/firebase/admin";
import { customerRegisterSchema } from "@/lib/validators";
import type { UserProfile } from "@/types/domain";

const firebaseProfileSchema = z.object({
  name: z.string().trim().min(2, "Masukkan nama lengkap minimal 2 huruf.").max(100),
  whatsapp: z
    .string()
    .trim()
    .regex(
      /^(?:\+?62|0)8\d{7,12}$/,
      "Nomor WhatsApp belum sesuai. Gunakan nomor aktif yang diawali 08 atau 62."
    ),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Data pendaftaran tidak terbaca. Muat ulang halaman lalu coba lagi." },
      { status: 400 }
    );
  }

  // Dev fallback when Firebase Admin is not configured
  if (!isFirebaseAdminConfigured()) {
    if (process.env.NODE_ENV === "production") {
      return NextResponse.json(
        { error: "Layanan pendaftaran akun sedang dalam pemeliharaan." },
        { status: 503 }
      );
    }

    const parsed = customerRegisterSchema.safeParse(body);
    if (!parsed.success) {
      const flattened = parsed.error.flatten().fieldErrors;
      const firstErr =
        flattened.name?.[0] ||
        flattened.email?.[0] ||
        flattened.whatsapp?.[0] ||
        flattened.password?.[0] ||
        "Periksa kembali data pendaftaran Anda.";
      return NextResponse.json({ error: firstErr, issues: flattened }, { status: 400 });
    }

    const result = registerDevCustomer(parsed.data);
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: 409 });
    }

    return NextResponse.json(
      { user: result.profile, devToken: result.token },
      { status: 201 }
    );
  }

  // Firebase Auth mode: requires valid Firebase ID token from newly created user
  const token = extractBearerToken(request);
  if (!token) {
    return NextResponse.json(
      { error: "Sesi pendaftaran tidak ditemukan. Silakan daftar ulang." },
      { status: 401 }
    );
  }

  const parsed = firebaseProfileSchema.safeParse(body);
  if (!parsed.success) {
    const flattened = parsed.error.flatten().fieldErrors;
    const firstErr =
      flattened.name?.[0] ||
      flattened.whatsapp?.[0] ||
      "Periksa kembali data profil Anda.";
    return NextResponse.json({ error: firstErr, issues: flattened }, { status: 400 });
  }

  try {
    const decoded = await getAdminAuth().verifyIdToken(token);
    const db = getAdminDb();
    const userRef = db.collection(COLLECTIONS.users).doc(decoded.uid);
    const existing = await userRef.get();

    if (existing.exists && existing.data()?.role === "admin") {
      return NextResponse.json(
        { error: "Akun ini terdaftar sebagai admin dan tidak dapat diubah menjadi akun pelanggan." },
        { status: 409 }
      );
    }

    const nowIso = new Date().toISOString();
    const profile: UserProfile = {
      uid: decoded.uid,
      name: parsed.data.name,
      email: decoded.email || String(existing.data()?.email || ""),
      whatsapp: parsed.data.whatsapp,
      defaultAddress: String(existing.data()?.defaultAddress || ""),
      role: "customer",
      createdAt: existing.exists
        ? String(existing.data()?.createdAt || nowIso)
        : nowIso,
      updatedAt: nowIso,
    };

    await userRef.set(profile, { merge: true });

    return NextResponse.json({ user: profile }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Gagal memverifikasi akun. Silakan coba masuk kembali." },
      { status: 401 }
    );
  }
}
