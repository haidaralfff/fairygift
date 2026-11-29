import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { COLLECTIONS } from "@/lib/constants";
import { getDevUserByToken } from "@/lib/data/dev-auth-store";
import type { UserProfile } from "@/types/domain";

function getAdminConfig() {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  return { projectId, clientEmail, privateKey };
}

export function isFirebaseAdminConfigured(): boolean {
  const { projectId, clientEmail, privateKey } = getAdminConfig();
  return Boolean(projectId && clientEmail && privateKey && !privateKey.includes("..."));
}

export function getFirebaseAdminApp(): App {
  if (getApps().length > 0) {
    return getApps()[0]!;
  }
  const { projectId, clientEmail, privateKey } = getAdminConfig();
  if (!projectId || !clientEmail || !privateKey || privateKey.includes("...")) {
    throw new Error(
      "Firebase Admin belum dikonfigurasi. Isi FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, dan FIREBASE_PRIVATE_KEY di .env.local."
    );
  }
  return initializeApp({
    credential: cert({
      projectId,
      clientEmail,
      privateKey,
    }),
  });
}

export function getAdminDb(): Firestore {
  return getFirestore(getFirebaseAdminApp());
}

export function getAdminAuth(): Auth {
  return getAuth(getFirebaseAdminApp());
}

export interface VerifiedAdmin {
  uid: string;
  email: string;
  name: string;
}

export function extractBearerToken(request: Request): string | null {
  const authHeader = request.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return null;
  }
  const token = authHeader.slice("Bearer ".length).trim();
  return token || null;
}

export async function verifyAdminRequest(
  request: Request
): Promise<VerifiedAdmin | null> {
  if (!isFirebaseAdminConfigured()) {
    return null;
  }

  const token = extractBearerToken(request);
  if (!token) return null;

  try {
    const decoded = await getAdminAuth().verifyIdToken(token);
    const userDoc = await getAdminDb()
      .collection(COLLECTIONS.users)
      .doc(decoded.uid)
      .get();

    if (!userDoc.exists || userDoc.data()?.role !== "admin") {
      return null;
    }

    return {
      uid: decoded.uid,
      email: decoded.email || String(userDoc.data()?.email || ""),
      name: String(userDoc.data()?.name || "Admin"),
    };
  } catch {
    return null;
  }
}

export async function verifyRequestUser(
  request: Request
): Promise<UserProfile | null> {
  const token = extractBearerToken(request);
  if (!token) return null;

  if (!isFirebaseAdminConfigured()) {
    if (process.env.NODE_ENV === "production") {
      return null;
    }
    return getDevUserByToken(token);
  }

  try {
    const decoded = await getAdminAuth().verifyIdToken(token);
    const userDoc = await getAdminDb()
      .collection(COLLECTIONS.users)
      .doc(decoded.uid)
      .get();

    if (userDoc.exists) {
      const data = userDoc.data()!;
      return {
        uid: decoded.uid,
        email: decoded.email || String(data.email || ""),
        name: String(data.name || decoded.name || "Pelanggan"),
        role: data.role === "admin" ? "admin" : "customer",
        whatsapp: data.whatsapp ? String(data.whatsapp) : undefined,
        defaultAddress: data.defaultAddress ? String(data.defaultAddress) : "",
        createdAt: String(data.createdAt || new Date().toISOString()),
        updatedAt: data.updatedAt ? String(data.updatedAt) : undefined,
      };
    }

    return {
      uid: decoded.uid,
      email: decoded.email || "",
      name: String(decoded.name || decoded.email?.split("@")[0] || "Pelanggan"),
      role: "customer",
      createdAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}
