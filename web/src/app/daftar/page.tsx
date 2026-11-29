"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import VisibilityOffOutlinedIcon from "@mui/icons-material/VisibilityOffOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import { useAuth } from "@/components/auth/auth-provider";
import { BrandLogo } from "@/components/ui/brand-logo";
import { useToast } from "@/components/ui/toast";
import { customerRegisterSchema } from "@/lib/validators";

function sanitizeNextPath(raw: string | null): string | null {
  if (!raw) return null;
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/admin")) {
    return null;
  }
  return raw;
}

function RegisterFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextParam = sanitizeNextPath(searchParams.get("next"));
  const { profile, loading, registerCustomer } = useAuth();
  const { showToast } = useToast();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (loading || !profile) return;
    if (profile.role === "admin") {
      router.replace("/admin");
      return;
    }
    router.replace(nextParam || "/akun");
  }, [loading, profile, nextParam, router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed = customerRegisterSchema.safeParse({
      name,
      email,
      whatsapp,
      password,
    });

    if (!parsed.success) {
      const flattened = parsed.error.flatten().fieldErrors;
      setError(
        flattened.name?.[0] ||
          flattened.email?.[0] ||
          flattened.whatsapp?.[0] ||
          flattened.password?.[0] ||
          "Periksa kembali data pendaftaran Anda."
      );
      return;
    }

    if (password !== confirmPassword) {
      setError("Konfirmasi kata sandi belum sama. Periksa kembali.");
      return;
    }

    setIsSubmitting(true);
    try {
      await registerCustomer(parsed.data);
      showToast("Akun berhasil dibuat!", "green");
      router.push(nextParam || "/akun");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal membuat akun. Silakan coba lagi."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  const loginHref = nextParam
    ? `/login?next=${encodeURIComponent(nextParam)}`
    : "/login";

  return (
    <main
      id="main-content"
      className="storefront-theme flex min-h-dvh items-center justify-center bg-[var(--ground)] px-4 py-10"
    >
      <div className="surface-raised w-full max-w-[480px] rounded-[var(--radius-container)] border-[0.5px] border-[var(--line)] bg-[var(--raised)] p-7 shadow-[var(--shadow-card)] sm:p-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <Link href="/" aria-label="Beranda FairyGift">
            <BrandLogo height={28} />
          </Link>
          <div>
            <h1 className="font-display text-[24px] font-semibold leading-[1.2] tracking-[-0.02em] text-ink-12">
              Buat akun FairyGift
            </h1>
            <p className="mt-1 text-[length:var(--text-body)] font-normal text-ink-11">
              Simpan data pemesanan Anda dan pantau seluruh status pembayaran dari mana saja.
            </p>
          </div>
        </div>

        {nextParam === "/checkout" ? (
          <div className="mt-4 rounded-[var(--radius-control)] border-[0.5px] border-[var(--fg-rose-border)] bg-[var(--fg-rose-soft)] px-3.5 py-2.5 text-[length:var(--text-meta)] text-[var(--fg-rose-text)]">
            <p className="font-medium">Satu langkah sebelum checkout</p>
            <p className="mt-0.5 text-ink-11">
              Buat akun dengan cepat untuk menyelesaikan pesanan. Kado di keranjang tetap tersimpan.
            </p>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4" noValidate>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="reg-name" className="text-[length:var(--text-body)] font-medium text-ink-12">
              Nama lengkap
            </label>
            <input
              id="reg-name"
              type="text"
              autoComplete="name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Nadia Putri"
              className="h-[var(--control-h)] rounded-[var(--radius-control)] border-0 bg-ink-3 px-3 text-[length:var(--text-field)] text-ink-12 placeholder:text-ink-10 focus:bg-ink-4 focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="reg-email" className="text-[length:var(--text-body)] font-medium text-ink-12">
              Email
            </label>
            <input
              id="reg-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@email.com"
              className="h-[var(--control-h)] rounded-[var(--radius-control)] border-0 bg-ink-3 px-3 text-[length:var(--text-field)] text-ink-12 placeholder:text-ink-10 focus:bg-ink-4 focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="reg-whatsapp" className="text-[length:var(--text-body)] font-medium text-ink-12">
              Nomor WhatsApp aktif
            </label>
            <input
              id="reg-whatsapp"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              required
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              placeholder="Contoh: 081234567890"
              className="h-[var(--control-h)] rounded-[var(--radius-control)] border-0 bg-ink-3 px-3 text-[length:var(--text-field)] text-ink-12 placeholder:text-ink-10 focus:bg-ink-4 focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="reg-password" className="text-[length:var(--text-body)] font-medium text-ink-12">
              Kata sandi
            </label>
            <div className="relative flex items-center">
              <input
                id="reg-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimal 6 karakter"
                className="h-[var(--control-h)] w-full rounded-[var(--radius-control)] border-0 bg-ink-3 pr-11 pl-3 text-[length:var(--text-field)] text-ink-12 placeholder:text-ink-10 focus:bg-ink-4 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                aria-pressed={showPassword}
                className="touch-target absolute right-1.5 inline-flex size-[var(--control-h-pill)] items-center justify-center rounded-[var(--radius-sm)] text-ink-10 transition-colors hover:bg-ink-4 hover:text-ink-12"
              >
                {showPassword ? (
                  <VisibilityOffOutlinedIcon style={{ fontSize: 18 }} aria-hidden="true" />
                ) : (
                  <VisibilityOutlinedIcon style={{ fontSize: 18 }} aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="reg-confirm" className="text-[length:var(--text-body)] font-medium text-ink-12">
              Konfirmasi kata sandi
            </label>
            <div className="relative flex items-center">
              <input
                id="reg-confirm"
                type={showConfirm ? "text" : "password"}
                autoComplete="new-password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Ulangi kata sandi"
                className="h-[var(--control-h)] w-full rounded-[var(--radius-control)] border-0 bg-ink-3 pr-11 pl-3 text-[length:var(--text-field)] text-ink-12 placeholder:text-ink-10 focus:bg-ink-4 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowConfirm((prev) => !prev)}
                aria-label={showConfirm ? "Sembunyikan konfirmasi kata sandi" : "Tampilkan konfirmasi kata sandi"}
                aria-pressed={showConfirm}
                className="touch-target absolute right-1.5 inline-flex size-[var(--control-h-pill)] items-center justify-center rounded-[var(--radius-sm)] text-ink-10 transition-colors hover:bg-ink-4 hover:text-ink-12"
              >
                {showConfirm ? (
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
            {isSubmitting ? "Mendaftarkan akun…" : "Buat akun"}
          </button>
        </form>

        <div className="hairline-t mt-6 pt-5 text-center text-[length:var(--text-body)] text-ink-11">
          Sudah punya akun?{" "}
          <Link
            href={loginHref}
            className="font-medium text-[var(--fg-rose-text)] underline underline-offset-2 hover:text-[var(--fg-rose)]"
          >
            Masuk di sini
          </Link>
        </div>

        <div className="mt-4 text-center text-[length:var(--text-meta)]">
          <Link href="/" className="text-ink-11 underline hover:text-ink-12">
            Kembali ke toko
          </Link>
        </div>
      </div>
    </main>
  );
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-dvh items-center justify-center bg-[var(--ground)] px-4">
          <div className="h-[520px] w-full max-w-[480px] animate-pulse rounded-[var(--radius-container)] bg-ink-3" />
        </main>
      }
    >
      <RegisterFormContent />
    </Suspense>
  );
}
