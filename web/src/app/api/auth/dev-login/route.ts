import { NextResponse } from "next/server";
import { loginDevCustomer } from "@/lib/data/dev-auth-store";
import { isFirebaseAdminConfigured } from "@/lib/firebase/admin";

export async function POST(request: Request) {
  if (isFirebaseAdminConfigured() || process.env.NODE_ENV === "production") {
    return NextResponse.json(
      { error: "Endpoint ini hanya tersedia pada mode pratinjau lokal." },
      { status: 404 }
    );
  }

  let body: { email?: unknown; password?: unknown };
  try {
    body = (await request.json()) as { email?: unknown; password?: unknown };
  } catch {
    return NextResponse.json(
      { error: "Permintaan masuk tidak terbaca." },
      { status: 400 }
    );
  }

  const email = typeof body.email === "string" ? body.email.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!email || !password) {
    return NextResponse.json(
      { error: "Masukkan email dan kata sandi Anda." },
      { status: 400 }
    );
  }

  const result = loginDevCustomer({ email, password });
  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: 401 });
  }

  return NextResponse.json({
    user: result.profile,
    devToken: result.token,
  });
}
