"use client";

import { Suspense, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import CardGiftcardOutlinedIcon from "@mui/icons-material/CardGiftcardOutlined";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import ReceiptLongOutlinedIcon from "@mui/icons-material/ReceiptLongOutlined";
import ShieldOutlinedIcon from "@mui/icons-material/ShieldOutlined";
import { useAuth } from "@/components/auth/auth-provider";

function TrackOrderGateContent() {
  const router = useRouter();
  const { profile, loading: authLoading } = useAuth();

  useEffect(() => {
    if (!authLoading && profile) {
      router.replace("/akun");
    }
  }, [authLoading, profile, router]);

  if (authLoading) {
    return (
      <div className="mx-auto max-w-[760px] px-4 py-12 md:px-6 md:py-16">
        <div className="surface-panel animate-pulse space-y-4 rounded-[var(--radius-feature)] border-[0.5px] border-[var(--line)] bg-[var(--panel)] p-8 text-center shadow-[var(--shadow-panel)]">
          <div className="mx-auto size-14 rounded-full bg-ink-3" />
          <div className="mx-auto h-7 w-64 rounded-[var(--radius-control)] bg-ink-3" />
          <div className="mx-auto h-4 w-96 max-w-full rounded-[var(--radius-control)] bg-ink-3" />
          <div className="mx-auto mt-6 h-11 w-44 rounded-[var(--radius-container)] bg-ink-3" />
        </div>
      </div>
    );
  }

  if (profile) {
    return (
      <div className="mx-auto max-w-[760px] px-4 py-12 md:px-6 md:py-16">
        <div className="surface-panel rounded-[var(--radius-feature)] border-[0.5px] border-[var(--line)] bg-[var(--panel)] p-8 text-center shadow-[var(--shadow-panel)] md:p-10">
          <div className="mx-auto inline-flex size-14 items-center justify-center rounded-full bg-[var(--fg-rose-soft)] text-[var(--fg-rose-text)]">
            <ReceiptLongOutlinedIcon style={{ fontSize: 28 }} aria-hidden="true" />
          </div>
          <h1 className="mt-4 font-display text-[24px] font-semibold tracking-[-0.02em] text-ink-12 md:text-[28px]">
            Membuka Akun Anda…
          </h1>
          <p className="mx-auto mt-2 max-w-[48ch] text-[length:var(--text-body)] text-ink-11">
            Anda telah masuk sebagai <strong className="text-ink-12">{profile.name}</strong>. Anda sedang dialihkan ke dasbor pesanan pribadi Anda.
          </p>
          <div className="mt-6 flex justify-center">
            <Link
              href="/akun"
              className="inline-flex h-11 items-center justify-center gap-2 rounded-[var(--radius-container)] bg-[var(--fg-rose)] px-5 text-[length:var(--text-body)] font-medium text-[var(--fg-rose-fg)] shadow-[var(--fg-cta-glow)] hover:bg-[var(--fg-rose-hover)]"
            >
              <span>Buka Akun Saya Sekarang</span>
              <ArrowForwardRoundedIcon style={{ fontSize: 17 }} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[840px] px-4 py-10 md:px-6 md:py-14">
      {/* Privacy Gate Card */}
      <div className="surface-panel rounded-[var(--radius-feature)] border-[0.5px] border-[var(--line)] bg-[var(--panel)] p-6 shadow-[var(--shadow-panel)] md:p-10">
        <div className="text-center">
          <div className="mx-auto inline-flex size-14 items-center justify-center rounded-full bg-[var(--fg-rose-soft)] text-[var(--fg-rose-text)] shadow-[0_0_0_1px_var(--fg-rose-border)]">
            <LockOutlinedIcon style={{ fontSize: 26 }} aria-hidden="true" />
          </div>

          <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[var(--fg-rose-soft)] px-3 py-1 text-[length:var(--text-meta)] font-semibold text-[var(--fg-rose-text)]">
            <ShieldOutlinedIcon style={{ fontSize: 14 }} aria-hidden="true" />
            <span>Kerahasiaan Data Terjamin</span>
          </span>

          <h1 className="mt-3 font-display text-[26px] font-semibold leading-[1.2] tracking-[-0.02em] text-ink-12 md:text-[32px]">
            Masuk ke Akun untuk Cek Pesanan
          </h1>

          <p className="mx-auto mt-3 max-w-[58ch] text-[length:var(--text-body)] leading-[var(--leading-body)] text-ink-11">
            Untuk menjaga kerahasiaan dan privasi data antar pelanggan—seperti nama penerima kado, isi kartu ucapan, nomor kontak, serta alamat pengiriman—pelacakan status pesanan hanya dapat diakses melalui akun pelanggan terdaftar.
          </p>

          {/* Action CTAs */}
          <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href="/login?next=/akun"
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[var(--radius-container)] bg-[var(--fg-rose)] px-6 text-[length:var(--text-body)] font-medium text-[var(--fg-rose-fg)] shadow-[var(--fg-cta-glow)] transition-colors duration-[var(--dur-hover)] hover:bg-[var(--fg-rose-hover)] active:scale-[0.98] sm:w-auto"
            >
              <span>Masuk ke Akun Saya</span>
              <ArrowForwardRoundedIcon style={{ fontSize: 17 }} aria-hidden="true" />
            </Link>
            <Link
              href="/daftar?next=/akun"
              className="inline-flex h-11 w-full items-center justify-center rounded-[var(--radius-container)] bg-[var(--raised)] px-6 text-[length:var(--text-body)] font-medium text-ink-12 shadow-[var(--shadow-button)] transition-colors duration-[var(--dur-hover)] hover:bg-ink-3 active:scale-[0.98] sm:w-auto"
            >
              <span>Daftar Akun Baru</span>
            </Link>
          </div>
        </div>

        {/* Informative Value Pillars */}
        <div className="hairline-t mt-10 pt-8">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-[var(--radius-container)] bg-ink-2 p-4 text-left">
              <div className="flex size-8 items-center justify-center rounded-full bg-[var(--fg-rose-soft)] text-[var(--fg-rose-text)]">
                <ShieldOutlinedIcon style={{ fontSize: 16 }} aria-hidden="true" />
              </div>
              <h2 className="mt-3 text-[length:var(--text-body)] font-semibold text-ink-12">
                Privasi Pelanggan Terlindungi
              </h2>
              <p className="mt-1 text-[length:var(--text-meta)] leading-relaxed text-ink-11">
                Data penerima kado dan pesan ucapan Anda tidak dapat diakses atau diintip oleh orang lain.
              </p>
            </div>

            <div className="rounded-[var(--radius-container)] bg-ink-2 p-4 text-left">
              <div className="flex size-8 items-center justify-center rounded-full bg-[var(--fg-rose-soft)] text-[var(--fg-rose-text)]">
                <ReceiptLongOutlinedIcon style={{ fontSize: 16 }} aria-hidden="true" />
              </div>
              <h2 className="mt-3 text-[length:var(--text-body)] font-semibold text-ink-12">
                Riwayat Otomatis Tersimpan
              </h2>
              <p className="mt-1 text-[length:var(--text-meta)] leading-relaxed text-ink-11">
                Seluruh pesanan Anda tercatat di satu tempat tanpa perlu mencatat manual nomor resi atau token.
              </p>
            </div>

            <div className="rounded-[var(--radius-container)] bg-ink-2 p-4 text-left">
              <div className="flex size-8 items-center justify-center rounded-full bg-[var(--fg-rose-soft)] text-[var(--fg-rose-text)]">
                <CardGiftcardOutlinedIcon style={{ fontSize: 16 }} aria-hidden="true" />
              </div>
              <h2 className="mt-3 text-[length:var(--text-body)] font-semibold text-ink-12">
                Nota &amp; Update Real-time
              </h2>
              <p className="mt-1 text-[length:var(--text-meta)] leading-relaxed text-ink-11">
                Pantau proses verifikasi pembayaran transfer dan progres rangkaian kado secara langsung.
              </p>
            </div>
          </div>
        </div>

        {/* Footer Support Notice */}
        <p className="mt-8 text-center text-[length:var(--text-meta)] text-ink-10">
          Butuh bantuan mengenai pesanan Anda? Hubungi tim kami langsung via WhatsApp untuk respon cepat.
        </p>
      </div>
    </div>
  );
}

export default function TrackOrderPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[760px] px-4 py-12 md:px-6">
          <div className="h-72 animate-pulse rounded-[var(--radius-feature)] bg-ink-3" />
        </div>
      }
    >
      <TrackOrderGateContent />
    </Suspense>
  );
}
