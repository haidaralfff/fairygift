"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  type User,
} from "firebase/auth";
import { getClientAuth, isFirebaseClientConfigured } from "@/lib/firebase/client";
import type { UserProfile } from "@/types/domain";

const DEV_TOKEN_STORAGE_KEY = "fg_dev_auth_token_v1";

interface RegisterInput {
  name: string;
  email: string;
  whatsapp: string;
  password: string;
}

interface UpdateProfileInput {
  name: string;
  whatsapp: string;
  defaultAddress: string;
}

interface AuthContextValue {
  profile: UserProfile | null;
  loading: boolean;
  firebaseConfigured: boolean;
  authFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  loginWithEmail: (email: string, password: string) => Promise<UserProfile>;
  registerCustomer: (input: RegisterInput) => Promise<UserProfile>;
  updateProfileData: (input: UpdateProfileInput) => Promise<UserProfile>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function mapFirebaseAuthError(err: unknown, fallback: string): string {
  const code =
    typeof err === "object" && err !== null && "code" in err
      ? String((err as { code?: unknown }).code || "")
      : "";

  switch (code) {
    case "auth/email-already-in-use":
      return "Email ini sudah terdaftar. Silakan masuk menggunakan akun Anda.";
    case "auth/invalid-email":
      return "Format email belum sesuai. Periksa kembali alamat email Anda.";
    case "auth/weak-password":
      return "Kata sandi terlalu lemah. Gunakan minimal 6 karakter.";
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Email atau kata sandi salah. Periksa kembali lalu coba masuk lagi.";
    case "auth/too-many-requests":
      return "Terlalu banyak percobaan masuk. Tunggu beberapa saat lalu coba lagi.";
    default:
      return err instanceof Error && err.message ? err.message : fallback;
  }
}

function getStoredDevToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(DEV_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

function setStoredDevToken(token: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (token) {
      window.localStorage.setItem(DEV_TOKEN_STORAGE_KEY, token);
    } else {
      window.localStorage.removeItem(DEV_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota / private browsing errors
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const firebaseConfigured = isFirebaseClientConfigured();
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!firebaseConfigured) {
      const devToken = getStoredDevToken();
      if (!devToken) {
        setLoading(false);
        return;
      }

      let cancelled = false;
      fetch("/api/auth/me", {
        headers: { Authorization: `Bearer ${devToken}` },
        cache: "no-store",
      })
        .then(async (res) => {
          if (!res.ok) {
            setStoredDevToken(null);
            return null;
          }
          const json = (await res.json()) as { user?: UserProfile };
          return json.user ?? null;
        })
        .then((nextProfile) => {
          if (!cancelled) {
            setProfile(nextProfile);
          }
        })
        .catch(() => {
          if (!cancelled) setProfile(null);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });

      return () => {
        cancelled = true;
      };
    }

    const auth = getClientAuth();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setFirebaseUser(nextUser);
      if (!nextUser) {
        setProfile(null);
        setLoading(false);
        return;
      }

      try {
        const token = await nextUser.getIdToken();
        const res = await fetch("/api/auth/me", {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        if (res.ok) {
          const json = (await res.json()) as { user?: UserProfile };
          if (json.user) {
            setProfile(json.user);
            setLoading(false);
            return;
          }
        }
      } catch {
        // Fallback below
      }

      setProfile({
        uid: nextUser.uid,
        email: nextUser.email || "",
        name: nextUser.displayName || nextUser.email?.split("@")[0] || "Pelanggan",
        role: "customer",
        createdAt: new Date().toISOString(),
      });
      setLoading(false);
    });

    return () => unsub();
  }, [firebaseConfigured]);

  const authFetch = useCallback(
    async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      if (firebaseConfigured) {
        const activeUser = firebaseUser ?? getClientAuth().currentUser;
        if (activeUser) {
          const token = await activeUser.getIdToken();
          headers.set("Authorization", `Bearer ${token}`);
        }
      } else {
        const devToken = getStoredDevToken();
        if (devToken) {
          headers.set("Authorization", `Bearer ${devToken}`);
        }
      }
      return fetch(input, { ...init, headers });
    },
    [firebaseConfigured, firebaseUser]
  );

  const loginWithEmail = useCallback(
    async (email: string, password: string): Promise<UserProfile> => {
      if (!firebaseConfigured) {
        const res = await fetch("/api/auth/dev-login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email.trim(), password }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.user || !data.devToken) {
          throw new Error(
            data.error || "Email atau kata sandi salah. Periksa kembali lalu coba masuk lagi."
          );
        }
        setStoredDevToken(data.devToken);
        setProfile(data.user as UserProfile);
        return data.user as UserProfile;
      }

      try {
        const cred = await signInWithEmailAndPassword(
          getClientAuth(),
          email.trim(),
          password
        );
        const token = await cred.user.getIdToken();
        const res = await fetch("/api/auth/me", {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        if (res.ok) {
          const json = (await res.json()) as { user?: UserProfile };
          if (json.user) {
            setProfile(json.user);
            return json.user;
          }
        }
        const fallbackProfile: UserProfile = {
          uid: cred.user.uid,
          email: cred.user.email || email.trim(),
          name:
            cred.user.displayName ||
            cred.user.email?.split("@")[0] ||
            "Pelanggan",
          role: "customer",
          createdAt: new Date().toISOString(),
        };
        setProfile(fallbackProfile);
        return fallbackProfile;
      } catch (err) {
        throw new Error(
          mapFirebaseAuthError(
            err,
            "Email atau kata sandi salah. Periksa kembali lalu coba masuk lagi."
          )
        );
      }
    },
    [firebaseConfigured]
  );

  const registerCustomer = useCallback(
    async (input: RegisterInput): Promise<UserProfile> => {
      if (!firebaseConfigured) {
        const res = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.user || !data.devToken) {
          throw new Error(data.error || "Gagal membuat akun. Silakan coba lagi.");
        }
        setStoredDevToken(data.devToken);
        setProfile(data.user as UserProfile);
        return data.user as UserProfile;
      }

      try {
        const cred = await createUserWithEmailAndPassword(
          getClientAuth(),
          input.email.trim(),
          input.password
        );
        await updateProfile(cred.user, { displayName: input.name.trim() });
        const token = await cred.user.getIdToken();
        const res = await fetch("/api/auth/register", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            name: input.name.trim(),
            whatsapp: input.whatsapp.trim(),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.user) {
          throw new Error(data.error || "Gagal menyimpan profil akun.");
        }
        setProfile(data.user as UserProfile);
        return data.user as UserProfile;
      } catch (err) {
        throw new Error(
          mapFirebaseAuthError(err, "Gagal membuat akun. Silakan coba lagi.")
        );
      }
    },
    [firebaseConfigured]
  );

  const updateProfileData = useCallback(
    async (input: UpdateProfileInput): Promise<UserProfile> => {
      const res = await authFetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.user) {
        throw new Error(data.error || "Gagal memperbarui profil akun.");
      }
      setProfile(data.user as UserProfile);
      return data.user as UserProfile;
    },
    [authFetch]
  );

  const logout = useCallback(async () => {
    if (firebaseConfigured) {
      await signOut(getClientAuth());
    } else {
      setStoredDevToken(null);
    }
    setProfile(null);
  }, [firebaseConfigured]);

  return (
    <AuthContext.Provider
      value={{
        profile,
        loading,
        firebaseConfigured,
        authFetch,
        loginWithEmail,
        registerCustomer,
        updateProfileData,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth harus dipakai di dalam AuthProvider.");
  }
  return ctx;
}
