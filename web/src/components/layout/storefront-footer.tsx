import Link from "next/link";
import { BrandLogo } from "@/components/ui/brand-logo";

const FOOTER_LINK_GROUPS = [
  {
    label: "Belanja",
    links: [
      { href: "/katalog", label: "Katalog" },
      { href: "/custom-gift", label: "Kado Custom" },
    ],
  },
  {
    label: "Pesanan",
    links: [
      { href: "/cek-pesanan", label: "Cek Pesanan" },
      { href: "/akun", label: "Akun" },
    ],
  },
];

export function StorefrontFooter() {
  return (
    <footer className="mt-20 bg-[var(--fg-footer)] text-[var(--fg-footer-text)] [--focus-ring:var(--fg-footer-text)]">
      <div className="mx-auto grid max-w-[1200px] grid-cols-2 gap-x-3 gap-y-10 px-4 py-12 md:gap-x-5 md:px-6 md:py-16 lg:grid-cols-4">
        <div className="col-span-2 flex flex-col justify-between gap-10">
          <Link href="/" aria-label="Beranda FairyGift" className="inline-flex self-start">
            <BrandLogo height={48} />
          </Link>
          <p className="hidden text-[14px] text-[var(--fg-footer-muted)] lg:block">
            © {new Date().getFullYear()} FairyGift
          </p>
        </div>

        <nav
          aria-label="Navigasi footer"
          className="col-span-2 grid grid-cols-2 gap-x-3 md:gap-x-5"
        >
          {FOOTER_LINK_GROUPS.map((group) => (
            <ul key={group.label} aria-label={group.label} className="space-y-2">
              {group.links.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="font-display inline-flex min-h-11 items-center text-[22px] font-medium leading-[1.2] tracking-[-0.02em] underline decoration-transparent decoration-1 underline-offset-[6px] transition-colors hover:decoration-current active:text-[var(--fg-footer-muted)] md:text-[28px]"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          ))}
        </nav>

        <p className="col-span-2 text-[14px] text-[var(--fg-footer-muted)] lg:hidden">
          © {new Date().getFullYear()} FairyGift
        </p>
      </div>
    </footer>
  );
}
