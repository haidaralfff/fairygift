import { PhotoNotice } from "@/components/storefront/photo-notice";

export function NotFoundNotice() {
  return (
    <PhotoNotice
      title="Halaman ini tidak ada"
      description="Tautannya mungkin salah ketik atau sudah dihapus."
      imageSrc="/images/paketgift/wadahgift/hardbox-blush-magnetic.jpg"
      primary={{ href: "/katalog", label: "Lihat katalog" }}
      secondary={{ href: "/", label: "Ke beranda" }}
    />
  );
}
