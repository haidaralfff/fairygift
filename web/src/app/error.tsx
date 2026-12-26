"use client";

import { useEffect } from "react";
import Link from "next/link";

export default function ErrorPage({
  error,
}: {
  error: Error & { digest?: string };
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main
      id="main-content"
      className="storefront-theme flex min-h-dvh items-center bg-[var(--ground)] px-4"
    >
      <div role="alert" className="mx-auto w-full max-w-[480px]">
        <h1 className="font-display text-[34px] font-medium leading-[1.12] tracking-[-0.02em] text-ink-12 md:text-[42px]">
          Halaman gagal dimuat
        </h1>
        <p className="mt-3 text-[16px] leading-[1.6] text-ink-11">
          Coba muat lagi. Jika masih gagal, kembali beberapa menit lagi.
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex h-[var(--control-h)] items-center rounded-[var(--radius-control)] bg-[var(--fg-rose)] px-5 text-[length:var(--text-body)] font-medium text-[var(--fg-rose-fg)] shadow-[var(--fg-cta-shadow)] transition-colors hover:bg-[var(--fg-rose-hover)] active:scale-[0.97]"
          >
            Muat lagi
          </button>
          <Link
            href="/"
            className="inline-flex h-[var(--control-h)] items-center rounded-[var(--radius-control)] bg-[var(--raised)] px-5 text-[length:var(--text-body)] font-medium text-ink-12 shadow-[var(--shadow-button)] transition-colors hover:bg-ink-3 active:scale-[0.97]"
          >
            Ke beranda
          </Link>
        </div>
      </div>
    </main>
  );
}
