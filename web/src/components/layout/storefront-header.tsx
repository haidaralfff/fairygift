"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import MenuRoundedIcon from "@mui/icons-material/MenuRounded";
import PersonOutlinedIcon from "@mui/icons-material/PersonOutlined";
import ShoppingBagOutlinedIcon from "@mui/icons-material/ShoppingBagOutlined";
import { useAuth } from "@/components/auth/auth-provider";
import { useCart } from "@/components/cart/cart-provider";
import { BrandLogo } from "@/components/ui/brand-logo";
import { ThemeToggle } from "@/components/ui/theme-toggle";

export function StorefrontHeader() {
  const pathname = usePathname();
  const { profile, loading: authLoading } = useAuth();
  const { totalItems, hydrated } = useCart();
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    function onScroll() {
      setScrolled(window.scrollY > 8);
    }
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  const orderNavHref = profile ? "/akun" : "/cek-pesanan";
  const orderNavLabel = profile ? "Pesanan Saya" : "Cek Pesanan";

  const navItems = [
    { href: "/", label: "Beranda", exact: true },
    { href: "/katalog", label: "Katalog", exact: false },
    { href: "/custom-gift", label: "Kado Custom", exact: false },
    { href: orderNavHref, label: orderNavLabel, exact: false },
  ];

  const activeItemsCount = hydrated ? totalItems : 0;
  const firstName = profile?.name?.trim().split(/\s+/)[0] || "Akun";

  return (
    <header
      className={`surface-panel sticky top-0 z-[var(--z-portal)] transition-[background-color,border-color,box-shadow] duration-150 ${
        scrolled
          ? "hairline-b bg-[color-mix(in_oklab,var(--panel)_86%,transparent)] shadow-[0_6px_18px_-14px_rgb(var(--shadow-ink)/0.22)] backdrop-blur-md"
          : "border-b-[0.5px] border-[var(--line)] bg-[var(--panel)]"
      }`}
    >
      <div className="mx-auto flex h-15 max-w-[1200px] items-center justify-between gap-2 px-4 md:gap-3 md:px-6">
        <div className="flex min-w-0 items-center gap-4 md:gap-7">
          <Link
            href="/"
            className="touch-target inline-flex shrink-0 items-center rounded-[var(--radius-control)]"
            aria-label="Beranda FairyGift"
          >
            <BrandLogo height={26} />
          </Link>

          <nav aria-label="Navigasi utama" className="hidden items-center gap-1 md:flex">
            {navItems.map((item) => {
              const active = item.exact
                ? pathname === item.href
                : pathname === item.href ||
                  pathname.startsWith(`${item.href}/`) ||
                  ((item.href === "/cek-pesanan" || item.href === "/akun") &&
                    pathname.startsWith("/pesanan/"));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex h-[var(--control-h-compact)] shrink-0 items-center whitespace-nowrap rounded-full px-3 text-[length:var(--text-body)] font-medium transition-colors duration-[var(--dur-hover)] ease-[var(--ease-out)] ${
                    active
                      ? "bg-[var(--fg-rose-soft)] text-[var(--fg-rose-text)] shadow-[0_0_0_0.5px_var(--fg-rose-border)]"
                      : "text-ink-11 hover:bg-ink-2 hover:text-ink-12"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <ThemeToggle />

          {!authLoading ? (
            profile ? (
              <Link
                href={profile.role === "admin" ? "/admin" : "/akun"}
                aria-label={
                  profile.role === "admin" ? "Dashboard Admin" : "Akun Saya"
                }
                className={`touch-target hidden h-[var(--control-h-pill)] items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[length:var(--text-meta)] font-medium transition-colors duration-[var(--dur-hover)] ease-[var(--ease-out)] sm:inline-flex ${
                  pathname.startsWith("/akun")
                    ? "bg-[var(--fg-rose-soft)] text-[var(--fg-rose-text)] shadow-[0_0_0_0.5px_var(--fg-rose-border)]"
                    : "bg-[var(--raised)] text-ink-12 shadow-[var(--shadow-toggle)] hover:bg-ink-3"
                }`}
              >
                <PersonOutlinedIcon
                  className="shrink-0 text-[var(--fg-rose-text)]"
                  style={{ fontSize: 15 }}
                  aria-hidden="true"
                />
                <span className="max-w-[100px] truncate">
                  {profile.role === "admin" ? "Admin" : firstName}
                </span>
              </Link>
            ) : (
              <Link
                href="/login"
                className="touch-target hidden h-[var(--control-h-pill)] items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--raised)] px-3 text-[length:var(--text-meta)] font-medium text-ink-12 shadow-[var(--shadow-toggle)] transition-colors duration-[var(--dur-hover)] hover:bg-ink-3 sm:inline-flex"
              >
                <PersonOutlinedIcon
                  className="shrink-0 text-ink-10"
                  style={{ fontSize: 15 }}
                  aria-hidden="true"
                />
                <span>Masuk</span>
              </Link>
            )
          ) : null}

          <Link
            href="/keranjang"
            aria-label={`Keranjang belanja, ${activeItemsCount} item`}
            className={`touch-target inline-flex h-[var(--control-h-pill)] items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[length:var(--text-meta)] font-medium transition-colors duration-[var(--dur-hover)] ease-[var(--ease-out)] active:scale-[0.97] sm:px-3 ${
              activeItemsCount > 0
                ? "bg-[var(--fg-rose-soft)] text-[var(--fg-rose-text)] shadow-[0_0_0_0.5px_var(--fg-rose-border)] hover:bg-[var(--fg-rose-tint)]"
                : "bg-[var(--raised)] text-ink-12 shadow-[var(--shadow-toggle)] hover:bg-ink-3"
            }`}
          >
            <ShoppingBagOutlinedIcon className="shrink-0" style={{ fontSize: 15 }} aria-hidden="true" />
            <span className="hidden sm:inline">Keranjang</span>
            <span className="tabular-nums">· {activeItemsCount}</span>
          </Link>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
            aria-expanded={mobileMenuOpen}
            className="touch-target inline-flex h-[var(--control-h-pill)] w-9 items-center justify-center rounded-full bg-[var(--raised)] text-ink-12 shadow-[var(--shadow-button)] transition-colors hover:bg-ink-2 md:hidden"
          >
            {mobileMenuOpen ? (
              <CloseRoundedIcon style={{ fontSize: 18 }} aria-hidden="true" />
            ) : (
              <MenuRoundedIcon style={{ fontSize: 18 }} aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {mobileMenuOpen ? (
        <nav
          aria-label="Navigasi seluler"
          className="hairline-t bg-[var(--panel)] px-4 py-3 md:hidden"
        >
          <div className="flex flex-col gap-1">
            {navItems.map((item) => {
              const active = item.exact
                ? pathname === item.href
                : pathname === item.href ||
                  pathname.startsWith(`${item.href}/`) ||
                  ((item.href === "/cek-pesanan" || item.href === "/akun") &&
                    pathname.startsWith("/pesanan/"));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`inline-flex h-10 items-center rounded-[var(--radius-control)] px-3 text-[length:var(--text-body)] ${
                    active
                      ? "bg-[var(--fg-rose-soft)] text-[var(--fg-rose-text)] shadow-[0_0_0_0.5px_var(--fg-rose-border)]"
                      : "text-ink-11 hover:bg-ink-2 hover:text-ink-12"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}

            <div className="hairline-t mt-1.5 pt-2 flex flex-col gap-1">
              {profile ? (
                <Link
                  href={profile.role === "admin" ? "/admin" : "/akun"}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`inline-flex h-10 items-center gap-2 rounded-[var(--radius-control)] px-3 text-[length:var(--text-body)] ${
                    pathname.startsWith("/akun")
                      ? "bg-[var(--fg-rose-soft)] text-[var(--fg-rose-text)] shadow-[0_0_0_0.5px_var(--fg-rose-border)]"
                      : "text-ink-12 hover:bg-ink-2"
                  }`}
                >
                  <PersonOutlinedIcon style={{ fontSize: 17 }} aria-hidden="true" />
                  <span>
                    {profile.role === "admin"
                      ? "Dashboard Admin"
                      : `Akun Saya (${firstName})`}
                  </span>
                </Link>
              ) : (
                <>
                  <Link
                    href="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="inline-flex h-10 items-center rounded-[var(--radius-control)] px-3 text-[length:var(--text-body)] text-ink-12 hover:bg-ink-2"
                  >
                    Masuk ke akun
                  </Link>
                  <Link
                    href="/daftar"
                    onClick={() => setMobileMenuOpen(false)}
                    className="inline-flex h-10 items-center rounded-[var(--radius-control)] bg-[var(--fg-rose-soft)] px-3 text-[length:var(--text-body)] font-medium text-[var(--fg-rose-text)]"
                  >
                    Buat akun baru
                  </Link>
                </>
              )}
            </div>
          </div>
        </nav>
      ) : null}
    </header>
  );
}
