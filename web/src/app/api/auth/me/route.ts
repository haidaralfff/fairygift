import { NextResponse } from "next/server";
import { COLLECTIONS } from "@/lib/constants";
import { updateDevUserProfile } from "@/lib/data/dev-auth-store";
import {
  getAdminDb,
  isFirebaseAdminConfigured,
  verifyRequestUser,
} from "@/lib/firebase/admin";
import { customerProfileUpdateSchema } from "@/lib/validators";
import type { UserProfile } from "@/types/domain";

export async function GET(request: Request) {
  const user = await verifyRequestUser(request);
  if (!user) {
    return NextResponse.json(
      { error: "Sesi belum aktif. Silakan masuk kembali." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  return NextResponse.json(
    { user },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function PATCH(request: Request) {
  const user = await verifyRequestUser(request);
  if (!user) {
    return NextResponse.json(
      { error: "Sesi belum aktif. Silakan masuk kembali." },
      { status: 401 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Data profil tidak terbaca." },
      { status: 400 }
    );
  }

  const parsed = customerProfileUpdateSchema.safeParse(body);
  if (!parsed.success) {
    const flattened = parsed.error.flatten().fieldErrors;
    const firstErr =
      flattened.name?.[0] ||
      flattened.whatsapp?.[0] ||
      flattened.defaultAddress?.[0] ||
      "Periksa kembali data profil Anda.";
    return NextResponse.json({ error: firstErr, issues: flattened }, { status: 400 });
  }

  if (!isFirebaseAdminConfigured()) {
    if (process.env.NODE_ENV === "production") {
      return NextResponse.json(
        { error: "Layanan profil sedang dalam pemeliharaan." },
        { status: 503 }
      );
    }

    const updated = updateDevUserProfile(user.uid, parsed.data);
    if (!updated) {
      return NextResponse.json({ error: "Akun tidak ditemukan." }, { status: 404 });
    }
    return NextResponse.json({ user: updated });
  }

  const nowIso = new Date().toISOString();
  const userRef = getAdminDb().collection(COLLECTIONS.users).doc(user.uid);
  const nextProfile: UserProfile = {
    uid: user.uid,
    email: user.email,
    role: user.role,
    name: parsed.data.name,
    whatsapp: parsed.data.whatsapp,
    defaultAddress: parsed.data.defaultAddress,
    createdAt: user.createdAt,
    updatedAt: nowIso,
  };

  await userRef.set(nextProfile, { merge: true });

  return NextResponse.json({ user: nextProfile });
}
