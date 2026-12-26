import Link from "next/link";
import { ResilientImage } from "@/components/ui/resilient-image";

interface NoticeLink {
  href: string;
  label: string;
}

interface PhotoNoticeProps {
  title: string;
  description: string;
  imageSrc: string;
  primary: NoticeLink;
  secondary?: NoticeLink;
  tertiary?: NoticeLink;
}

/** Halaman dengan satu pesan dan satu tindakan: perlu masuk, keranjang kosong, tidak ditemukan. */
export function PhotoNotice({
  title,
  description,
  imageSrc,
  primary,
  secondary,
  tertiary,
}: PhotoNoticeProps) {
  return (
    <div className="mx-auto grid max-w-[1040px] grid-cols-1 items-center gap-8 px-4 py-8 md:grid-cols-2 md:gap-14 md:px-6 md:py-16">
      <div className="aspect-[4/3] overflow-hidden rounded-[var(--radius-feature)] bg-ink-3 md:order-last md:aspect-[4/5]">
        <ResilientImage src={imageSrc} alt="" priority className="size-full" />
      </div>

      <div>
        <h1 className="font-display max-w-[14ch] text-[34px] font-medium leading-[1.12] tracking-[-0.02em] text-ink-12 md:text-[46px]">
          {title}
        </h1>
        <p className="mt-4 max-w-[40ch] text-[16px] leading-[1.6] text-ink-11">{description}</p>

        <div className="mt-7 flex flex-col gap-3 sm:flex-row">
          <Link
            href={primary.href}
            className="inline-flex h-[var(--control-h)] items-center justify-center rounded-[var(--radius-control)] bg-[var(--fg-rose)] px-5 text-[length:var(--text-body)] font-medium text-[var(--fg-rose-fg)] shadow-[var(--fg-cta-shadow)] transition-colors duration-[var(--dur-hover)] hover:bg-[var(--fg-rose-hover)] active:scale-[0.97]"
          >
            {primary.label}
          </Link>
          {secondary ? (
            <Link
              href={secondary.href}
              className="inline-flex h-[var(--control-h)] items-center justify-center rounded-[var(--radius-control)] bg-[var(--raised)] px-5 text-[length:var(--text-body)] font-medium text-ink-12 shadow-[var(--shadow-button)] transition-colors duration-[var(--dur-hover)] hover:bg-ink-3 active:scale-[0.97]"
            >
              {secondary.label}
            </Link>
          ) : null}
        </div>

        {tertiary ? (
          <Link
            href={tertiary.href}
            className="touch-target mt-5 inline-flex text-[length:var(--text-body)] text-ink-11 underline decoration-[var(--ink-7)] underline-offset-4 transition-colors hover:text-ink-12"
          >
            {tertiary.label}
          </Link>
        ) : null}
      </div>
    </div>
  );
}
