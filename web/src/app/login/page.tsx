"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import VisibilityOffOutlinedIcon from "@mui/icons-material/VisibilityOffOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import { useAuth } from "@/components/auth/auth-provider";
import { BrandLogo } from "@/components/ui/brand-logo";

function sanitizeNextPath(raw: string | null): string | null {
  if (!raw) return null;
  if (!raw.startsWith("/") || raw.startsWith("//")) return null;
  return raw;
}

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextParam = sanitizeNextPath(searchParams.get("next"));
  const { profile, loading, firebaseConfigured, loginWithEmail } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (loading || !profile) return;
    if (profile.role === "admin") {
      router.replace(
        nextParam && nextParam.startsWith("/admin") ? nextParam : "/admin"
      );
      return;
    }
    router.replace(
      nextParam && !nextParam.startsWith("/admin") ? nextParam : "/akun"
    );
  }, [loading, profile, nextParam, router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!email.trim() || !password) {
      setError("Masukkan email dan kata sandi Anda.");
      return;
    }

    setIsSubmitting(true);
    try {
      const loggedIn = await loginWithEmail(email.trim(), password);
      if (loggedIn.role === "admin") {
        router.push(
          nextParam && nextParam.startsWith("/admin") ? nextParam : "/admin"
        );
      } else {
        router.push(
          nextParam && !nextParam.startsWith("/admin") ? nextParam : "/akun"
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Email atau kata sandi salah. Periksa kembali lalu coba masuk lagi."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  const registerHref = nextParam
    ? `/daftar?next=${encodeURIComponent(nextParam)}`
    : "/daftar";

  return (
    <main
      id="main-content"
      className="storefront-theme flex min-h-dvh items-center justify-center bg-[var(--ground)] px-4 py-10"
    >
      <div className="surface-raised w-full max-w-[464px] rounded-[var(--radius-container)] border-[0.5px] border-[var(--line)] bg-[var(--raised)] p-7 shadow-[var(--shadow-card)] sm:p-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <Link href="/" aria-label="Beranda FairyGift">
            <BrandLogo height={28} />
          </Link>
          <div>
            <h1 className="font-display text-[24px] font-semibold leading-[1.2] tracking-[-0.02em] text-ink-12">
              Masuk ke FairyGift
            </h1>
            <p className="mt-1 text-[length:var(--text-body)] font-normal text-ink-11">
              Masuk untuk melihat riwayat pesanan, melacak status pembayaran, dan checkout lebih cepat.
            </p>
          </div>
        </div>

        {nextParam === "/checkout" ? (
          <div className="mt-4 rounded-[var(--radius-control)] border-[0.5px] border-[var(--fg-rose-border)] bg-[var(--fg-rose-soft)] px-3.5 py-2.5 text-[length:var(--text-meta)] text-[var(--fg-rose-text)]">
            <p className="font-medium">Satu langkah sebelum checkout</p>
            <p className="mt-0.5 text-ink-11">
              Silakan masuk ke akun Anda. Kado di keranjang belanja tetap aman tersimpan.
            </p>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-5" noValidate>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="login-email" className="text-[length:var(--text-body)] font-medium text-ink-12">
              Email
            </label>
            <input
              id="login-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              required
              aria-required="true"
              aria-invalid={Boolean(error)}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@email.com"
              className={`h-[var(--control-h)] rounded-[var(--radius-control)] border-0 bg-ink-3 px-3 text-[length:var(--text-field)] text-ink-12 placeholder:text-ink-10 focus:bg-ink-4 focus:outline-none ${
                error ? "shadow-[0_0_0_1px_var(--red-11)]" : ""
              }`}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="login-password" className="text-[length:var(--text-body)] font-medium text-ink-12">
              Kata sandi
            </label>
            <div className="relative flex items-center">
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                aria-required="true"
                aria-invalid={Boolean(error)}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan kata sandi"
                className={`h-[var(--control-h)] w-full rounded-[var(--radius-control)] border-0 bg-ink-3 pr-11 pl-3 text-[length:var(--text-field)] text-ink-12 placeholder:text-ink-10 focus:bg-ink-4 focus:outline-none ${
                  error ? "shadow-[0_0_0_1px_var(--red-11)]" : ""
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                aria-pressed={showPassword}
                title={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                className="touch-target absolute right-1.5 inline-flex size-[var(--control-h-pill)] items-center justify-center rounded-[var(--radius-sm)] text-ink-10 transition-colors duration-[var(--dur-hover)] hover:bg-ink-4 hover:text-ink-12 active:scale-[0.96]"
              >
                {showPassword ? (
                  <VisibilityOffOutlinedIcon style={{ fontSize: 18 }} aria-hidden="true" />
                ) : (
                  <VisibilityOutlinedIcon style={{ fontSize: 18 }} aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {error ? (
            <p role="alert" className="text-[length:var(--text-meta)] text-[var(--red-11)]">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={isSubmitting}
            className="mt-1 inline-flex h-11 w-full items-center justify-center rounded-[var(--radius-container)] bg-[var(--fg-rose)] px-4 text-[length:var(--text-body)] font-medium text-[var(--fg-rose-fg)] shadow-[var(--fg-cta-glow)] transition-colors duration-[var(--dur-hover)] hover:bg-[var(--fg-rose-hover)] active:scale-[0.98] disabled:opacity-60"
          >
            {isSubmitting ? "Memeriksa…" : "Masuk"}
          </button>
        </form>

        <div className="hairline-t mt-6 pt-5 text-center text-[length:var(--text-body)] text-ink-11">
          Belum punya akun?{" "}
          <Link
            href={registerHref}
            className="font-medium text-[var(--fg-rose-text)] underline underline-offset-2 hover:text-[var(--fg-rose)]"
          >
            Buat akun sekarang
          </Link>
        </div>

        <div className="mt-4 flex items-center justify-between text-[length:var(--text-meta)]">
          <Link href="/" className="text-ink-11 underline hover:text-ink-12">
            Kembali ke toko
          </Link>
          {!firebaseConfigured ? (
            <Link href="/admin" className="text-ink-10 hover:text-ink-12">
              Buka pratinjau admin
            </Link>
          ) : null}
        </div>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-dvh items-center justify-center bg-[var(--ground)] px-4">
          <div className="h-96 w-full max-w-[464px] animate-pulse rounded-[var(--radius-container)] bg-ink-3" />
        </main>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
