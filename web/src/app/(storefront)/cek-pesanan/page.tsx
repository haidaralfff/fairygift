"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/auth-provider";
import { PhotoNotice } from "@/components/storefront/photo-notice";

export default function TrackOrderPage() {
  const router = useRouter();
  const { profile, loading: authLoading } = useAuth();

  useEffect(() => {
    if (!authLoading && profile) {
      router.replace("/akun");
    }
  }, [authLoading, profile, router]);

  if (authLoading || profile) {
    return (
      <div className="mx-auto max-w-[480px] px-4 py-16 md:py-24" role="status">
        <p className="text-[length:var(--text-body)] text-ink-11">
          {profile ? "Membuka pesanan Anda…" : "Memeriksa akun…"}
        </p>
      </div>
    );
  }

  return (
    <PhotoNotice
      title="Cek pesanan"
      description="Masuk dengan akun yang dipakai saat memesan untuk melihat status dan notanya."
      imageSrc="/images/paketgift/wadahgift/tote-frosted-pink-ribbon.jpg"
      primary={{ href: "/login?next=/akun", label: "Masuk" }}
      secondary={{ href: "/daftar?next=/akun", label: "Buat akun" }}
    />
  );
}
