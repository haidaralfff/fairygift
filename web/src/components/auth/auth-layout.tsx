import Link from "next/link";
import { BrandLogo } from "@/components/ui/brand-logo";
import { ResilientImage } from "@/components/ui/resilient-image";

interface AuthLayoutProps {
  title: string;
  note?: string;
  imageSrc: string;
  children: React.ReactNode;
}

export function AuthLayout({ title, note, imageSrc, children }: AuthLayoutProps) {
  return (
    <main
      id="main-content"
      className="storefront-theme grid min-h-dvh bg-[var(--panel)] lg:grid-cols-2"
    >
      <div className="flex flex-col px-4 py-6 sm:px-8 lg:px-12 lg:py-8">
        <Link href="/" aria-label="Beranda FairyGift" className="touch-target inline-flex self-start">
          <BrandLogo height={28} />
        </Link>

        <div className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center py-10">
          <h1 className="font-display text-[34px] font-medium leading-[1.12] tracking-[-0.02em] text-ink-12 md:text-[42px]">
            {title}
          </h1>
          {note ? (
            <p className="mt-2 text-[length:var(--text-body)] text-ink-11">{note}</p>
          ) : null}
          {children}
        </div>
      </div>

      <div className="relative hidden overflow-hidden bg-ink-3 lg:block">
        <ResilientImage src={imageSrc} alt="" priority className="absolute inset-0 size-full" />
      </div>
    </main>
  );
}

export function AuthLayoutFallback() {
  return (
    <main
      id="main-content"
      aria-busy="true"
      className="storefront-theme grid min-h-dvh bg-[var(--panel)] lg:grid-cols-2"
    >
      <div className="mx-auto flex w-full max-w-[400px] flex-col justify-center gap-4 px-4">
        <div className="h-10 w-40 animate-pulse rounded-[var(--radius-control)] bg-ink-3" />
        <div className="h-64 animate-pulse rounded-[var(--radius-container)] bg-ink-3" />
      </div>
      <div className="hidden bg-ink-3 lg:block" />
    </main>
  );
}
