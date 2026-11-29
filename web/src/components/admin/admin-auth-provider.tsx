"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { onAuthStateChanged, signOut, type User } from "firebase/auth";
import { getClientAuth, isFirebaseClientConfigured } from "@/lib/firebase/client";
import type { UserRole } from "@/types/domain";

interface AdminAuthContextValue {
  user: User | null;
  role: UserRole | null;
  loading: boolean;
  configured: boolean;
  adminFetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  logout: () => Promise<void>;
}

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

export function AdminAuthProvider({ children }: { children: React.ReactNode }) {
  const configured = isFirebaseClientConfigured();
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);
  const [loading, setLoading] = useState(configured);

  useEffect(() => {
    if (!configured) {
      setLoading(false);
      return;
    }

    const auth = getClientAuth();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setRole(null);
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
          const data = (await res.json()) as { user?: { role?: UserRole } };
          setRole(data.user?.role === "admin" ? "admin" : "customer");
        } else {
          setRole("customer");
        }
      } catch {
        setRole("customer");
      } finally {
        setLoading(false);
      }
    });
    return () => unsub();
  }, [configured]);

  const adminFetch = useCallback(
    async (input: RequestInfo | URL, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      if (user) {
        const token = await user.getIdToken();
        headers.set("Authorization", `Bearer ${token}`);
      }
      return fetch(input, { ...init, headers });
    },
    [user]
  );

  const logout = useCallback(async () => {
    if (!configured) return;
    await signOut(getClientAuth());
    setRole(null);
  }, [configured]);

  return (
    <AdminAuthContext.Provider
      value={{ user, role, loading, configured, adminFetch, logout }}
    >
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth(): AdminAuthContextValue {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) {
    throw new Error("useAdminAuth harus dipakai di dalam AdminAuthProvider.");
  }
  return ctx;
}
