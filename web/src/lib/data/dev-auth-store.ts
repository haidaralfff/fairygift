import crypto from "node:crypto";
import type { UserProfile } from "@/types/domain";

interface DevUserRecord {
  profile: UserProfile;
  passwordHash: string;
}

const globalForDevAuth = globalThis as unknown as {
  __fgDevUsersById?: Map<string, DevUserRecord>;
  __fgDevUserIdByEmail?: Map<string, string>;
  __fgDevSessions?: Map<string, string>;
};

function getUsersById(): Map<string, DevUserRecord> {
  if (!globalForDevAuth.__fgDevUsersById) {
    globalForDevAuth.__fgDevUsersById = new Map<string, DevUserRecord>();
  }
  return globalForDevAuth.__fgDevUsersById;
}

function getUserIdByEmail(): Map<string, string> {
  if (!globalForDevAuth.__fgDevUserIdByEmail) {
    globalForDevAuth.__fgDevUserIdByEmail = new Map<string, string>();
  }
  return globalForDevAuth.__fgDevUserIdByEmail;
}

function getSessions(): Map<string, string> {
  if (!globalForDevAuth.__fgDevSessions) {
    globalForDevAuth.__fgDevSessions = new Map<string, string>();
  }
  return globalForDevAuth.__fgDevSessions;
}

function hashPassword(password: string): string {
  return crypto.createHash("sha256").update(`fg-dev:${password}`).digest("hex");
}

export function registerDevCustomer(input: {
  name: string;
  email: string;
  whatsapp: string;
  password: string;
}): { profile: UserProfile; token: string } | { error: string } {
  const emailKey = input.email.trim().toLowerCase();
  if (getUserIdByEmail().has(emailKey)) {
    return { error: "Email ini sudah terdaftar. Silakan masuk menggunakan akun Anda." };
  }

  const uid = `dev-cust-${crypto.randomBytes(6).toString("hex")}`;
  const nowIso = new Date().toISOString();
  const profile: UserProfile = {
    uid,
    name: input.name.trim(),
    email: emailKey,
    whatsapp: input.whatsapp.trim(),
    defaultAddress: "",
    role: "customer",
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  getUsersById().set(uid, {
    profile,
    passwordHash: hashPassword(input.password),
  });
  getUserIdByEmail().set(emailKey, uid);

  const token = `devtok-${crypto.randomBytes(16).toString("hex")}`;
  getSessions().set(token, uid);

  return { profile, token };
}

export function loginDevCustomer(input: {
  email: string;
  password: string;
}): { profile: UserProfile; token: string } | { error: string } {
  const emailKey = input.email.trim().toLowerCase();
  const uid = getUserIdByEmail().get(emailKey);
  if (!uid) {
    return { error: "Email atau kata sandi salah. Periksa kembali lalu coba masuk lagi." };
  }

  const record = getUsersById().get(uid);
  if (!record || record.passwordHash !== hashPassword(input.password)) {
    return { error: "Email atau kata sandi salah. Periksa kembali lalu coba masuk lagi." };
  }

  const token = `devtok-${crypto.randomBytes(16).toString("hex")}`;
  getSessions().set(token, uid);
  return { profile: record.profile, token };
}

export function getDevUserByToken(token: string): UserProfile | null {
  const uid = getSessions().get(token);
  if (!uid) return null;
  return getUsersById().get(uid)?.profile ?? null;
}

export function updateDevUserProfile(
  uid: string,
  updates: { name: string; whatsapp: string; defaultAddress: string }
): UserProfile | null {
  const record = getUsersById().get(uid);
  if (!record) return null;
  const nextProfile: UserProfile = {
    ...record.profile,
    name: updates.name.trim(),
    whatsapp: updates.whatsapp.trim(),
    defaultAddress: updates.defaultAddress.trim(),
    updatedAt: new Date().toISOString(),
  };
  record.profile = nextProfile;
  return nextProfile;
}
