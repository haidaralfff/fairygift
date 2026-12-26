import type { Metadata } from "next";
import { StorefrontFooter } from "@/components/layout/storefront-footer";
import { StorefrontHeader } from "@/components/layout/storefront-header";
import { NotFoundNotice } from "@/components/storefront/not-found-notice";

export const metadata: Metadata = {
  title: "Halaman tidak ditemukan",
};

export default function NotFound() {
  return (
    <div className="storefront-theme flex min-h-dvh flex-col bg-[var(--ground)]">
      <StorefrontHeader />
      <main id="main-content" className="flex-1">
        <NotFoundNotice />
      </main>
      <StorefrontFooter />
    </div>
  );
}
