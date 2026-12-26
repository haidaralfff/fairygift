import { Petit_Formal_Script } from "next/font/google";
import Link from "next/link";
import {
  RibbonGarland,
  RibbonWave,
  ScallopEdge,
} from "@/components/storefront/gift-decor";
import { ProductCard } from "@/components/storefront/product-card";
import { ResilientImage } from "@/components/ui/resilient-image";
import {
  getBuilderCatalog,
  getStorefrontCategories,
  getStorefrontProducts,
} from "@/lib/data/catalog-service";
import { formatRupiah } from "@/lib/format";

export const dynamic = "force-dynamic";

const giftScript = Petit_Formal_Script({ subsets: ["latin"], weight: "400", display: "swap" });

const HERO_PHOTOS = [
  {
    src: "/images/paketgift/wadahgift/hardbox-blush-magnetic.jpg",
    alt: "Hardbox merah muda yang terbuka, siap diisi",
  },
  {
    src: "/images/paketgift/wadahgift/tote-birthday-burgundy.jpg",
    alt: "Tas transparan bertuliskan Happy Birthday dengan pita marun",
  },
];

const HOME_PRODUCT_COUNT = 8;

const PRIMARY_LINK_CLASS =
  "inline-flex h-12 items-center justify-center rounded-[var(--radius-control)] bg-[var(--fg-rose)] px-6 text-[16px] font-medium text-[var(--fg-rose-fg)] shadow-[var(--fg-cta-shadow)] transition-colors duration-[var(--dur-hover)] hover:bg-[var(--fg-rose-hover)] active:scale-[0.97]";

const TEXT_LINK_CLASS =
  "touch-target inline-flex shrink-0 items-center text-[16px] font-medium text-ink-12 underline decoration-[var(--ink-7)] decoration-1 underline-offset-[6px] transition-colors hover:decoration-current";

const CONTAINER_CLASS = "mx-auto max-w-[1200px] px-4 md:px-6";

const SECTION_HEADING_CLASS =
  "font-display text-[32px] font-semibold leading-[1.1] tracking-[-0.025em] text-ink-12 md:text-[44px]";

const CUSTOM_STEPS = ["Kemasan", "Isi", "Kartu ucapan"];

export default async function HomePage() {
  const [categories, products, builderCatalog] = await Promise.all([
    getStorefrontCategories(),
    getStorefrontProducts(),
    getBuilderCatalog(),
  ]);

  const orderable = products.filter((p) => p.isAvailable);
  const homeProducts = [
    ...orderable.filter((p) => p.isFeatured),
    ...orderable.filter((p) => !p.isFeatured),
  ].slice(0, HOME_PRODUCT_COUNT);

  const customStartPrice =
    builderCatalog.packagings.length > 0 && builderCatalog.components.length > 0
      ? Math.min(...builderCatalog.packagings.map((p) => p.price)) +
        Math.min(...builderCatalog.components.map((c) => c.price))
      : 0;

  const categoryLinks = categories.flatMap((cat) => {
    const cover = products.findLast((p) => p.categoryId === cat.id);
    return cover ? [{ ...cat, imageUrl: cover.imageUrl }] : [];
  });

  return (
    <div className="-mb-20 overflow-x-clip bg-[var(--panel)]">
      <section className="relative bg-[var(--fg-rose-soft)]">
        <div aria-hidden="true" className="fg-wrap-pattern pointer-events-none absolute inset-0" />
        <ScallopEdge className="absolute inset-x-0 -bottom-px text-[var(--panel)]" />

        <div
          className={`${CONTAINER_CLASS} relative grid grid-cols-1 items-center gap-12 pt-10 lg:grid-cols-2 lg:gap-5 lg:pt-12`}
        >
          {/* Bayangan sewarna latar menjauhkan motif dari teks. */}
          <div className="bg-[var(--fg-rose-soft)] shadow-[0_0_28px_28px_var(--fg-rose-soft)] lg:mb-16 lg:mr-8">
            <h1 className="text-ink-12">
              <span className="font-display block text-[11.4vw] font-semibold leading-[1.04] tracking-[-0.035em] sm:text-[64px] lg:text-[clamp(3.25rem,5.2vw,4.25rem)]">
                Kado yang <br />
                dirangkai khusus
              </span>{" "}
              <span
                className={`${giftScript.className} mt-2 block text-[12vw] leading-[1.35] text-[var(--fg-rose-text)] sm:text-[64px] lg:text-[clamp(3.25rem,5.2vw,4.25rem)]`}
              >
                untuk dia
              </span>
            </h1>
            <p className="mt-4 max-w-[34ch] text-[17px] leading-[1.5] text-ink-12 md:text-[18px]">
              Pilih paket yang sudah jadi, atau tentukan sendiri kemasan, isi, dan kartunya.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-x-7 gap-y-4">
              <Link href="/custom-gift" className={PRIMARY_LINK_CLASS}>
                Rangkai kado
              </Link>
              <Link href="/katalog" className={TEXT_LINK_CLASS}>
                Lihat katalog
              </Link>
            </div>
          </div>

          <div className="relative -mb-14 grid grid-cols-2 gap-3 md:-mb-24 md:gap-5">
            {HERO_PHOTOS.map((photo, index) => (
              <div
                key={photo.src}
                className={`fg-arch aspect-[5/8] overflow-hidden bg-ink-3 ring-[6px] ring-[var(--panel)] ${
                  index === 0 ? "mb-10 md:mb-16" : "mt-10 md:mt-16"
                }`}
              >
                <ResilientImage src={photo.src} alt={photo.alt} priority className="size-full" />
              </div>
            ))}
          </div>
        </div>
      </section>

      {categoryLinks.length > 0 ? (
        <section aria-labelledby="categories-heading" className="relative pt-28 md:pt-40">
          <div className={CONTAINER_CLASS}>
            <h2 id="categories-heading" className={`${SECTION_HEADING_CLASS} text-center`}>
              Kadonya untuk momen apa?
            </h2>
          </div>
          <div className="relative mt-8 md:mt-10">
            <RibbonGarland className="absolute inset-x-0 top-8 hidden h-24 w-full lg:block" />
            <ul
              className={`${CONTAINER_CLASS} relative flex flex-wrap justify-center gap-x-3 gap-y-6 sm:gap-x-5`}
            >
              {categoryLinks.map((cat, index) => (
                <li
                  key={cat.id}
                  className={`w-[calc((100%-24px)/3)] sm:w-[calc((100%-80px)/5)] ${
                    index % 2 === 1 ? "lg:mt-8" : ""
                  }`}
                >
                  <Link
                    href={`/katalog?kategori=${encodeURIComponent(cat.slug)}`}
                    className="group flex flex-col items-center rounded-[var(--radius-container)] text-center"
                  >
                    <span className="fg-seal block aspect-square w-full overflow-hidden max-w-[172px] bg-[var(--fg-ribbon)] p-[7px] transition-colors group-hover:bg-[var(--fg-ribbon-deep)] md:p-2.5">
                      <span className="fg-seal block size-full overflow-hidden bg-ink-3">
                        <ResilientImage src={cat.imageUrl} alt="" className="size-full" />
                      </span>
                    </span>
                    <span className="font-display mt-3 text-[17px] font-semibold leading-[1.25] text-ink-12 underline decoration-transparent decoration-1 underline-offset-4 transition-colors group-hover:decoration-current md:text-[22px]">
                      {cat.name.replace(/\s+gift$/i, "")}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      <RibbonWave className="pointer-events-none z-10 mt-12 md:mt-16" />

      <section
        aria-labelledby="featured-heading"
        className="relative bg-[var(--fg-rose-soft)] pt-8 pb-20 md:pt-10 md:pb-28"
      >
        <div className={CONTAINER_CLASS}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
            <h2 id="featured-heading" className={SECTION_HEADING_CLASS}>
              Paket siap pesan
            </h2>
            <Link href="/katalog" className={TEXT_LINK_CLASS}>
              Lihat semua
            </Link>
          </div>

          {homeProducts.length > 0 ? (
            <div className="mt-6 grid grid-cols-2 gap-x-3 gap-y-8 md:mt-8 md:gap-x-5 md:gap-y-10 lg:grid-cols-4">
              {homeProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          ) : (
            <p className="mt-6 text-[16px] text-ink-11">
              Belum ada paket yang tersedia. Anda tetap bisa merangkai kado sendiri.
            </p>
          )}
        </div>
        <ScallopEdge className="absolute inset-x-0 -bottom-px text-[var(--fg-footer)]" />
      </section>

      {/* Warnanya sama dengan footer supaya keduanya menyatu. */}
      <section
        aria-labelledby="custom-heading"
        className="relative bg-[var(--fg-footer)] text-[var(--fg-footer-text)] [--focus-ring:var(--fg-footer-text)] [--fg-pattern:rgb(253_238_243/0.07)]"
      >
        <div aria-hidden="true" className="fg-wrap-pattern pointer-events-none absolute inset-0" />
        <div
          className={`${CONTAINER_CLASS} relative grid items-center gap-10 py-14 md:py-20 lg:grid-cols-2 lg:gap-5`}
        >
          <div className="mx-auto aspect-square w-full max-w-[460px] overflow-hidden rounded-[50%_50%_var(--radius-feature)_var(--radius-feature)] bg-ink-3 ring-[6px] ring-[var(--fg-ribbon)] lg:mx-0">
            <ResilientImage
              src="/images/paketgift/wadahgift/trunk-vintage-pink.jpg"
              alt="Koper kado merah muda yang terbuka dan masih kosong"
              className="size-full"
            />
          </div>
          <div>
            <h2 id="custom-heading">
              <span className="font-display block text-[44px] font-semibold leading-[1.05] tracking-[-0.03em] md:text-[64px]">
                Rangkai
              </span>{" "}
              <span
                className={`${giftScript.className} block text-[44px] leading-[1.35] text-[var(--fg-footer-muted)] md:text-[64px]`}
              >
                sendiri
              </span>
            </h2>
            <ol className="mt-6 flex max-w-[440px]">
              {CUSTOM_STEPS.map((step, index) => (
                <li
                  key={step}
                  className="relative flex-1 text-[15px] before:absolute before:left-0 before:right-0 before:top-[17px] before:h-[3px] before:bg-[var(--fg-ribbon)] last:flex-none last:before:hidden md:text-[16px]"
                >
                  <span className="relative flex size-9 items-center justify-center rounded-full bg-[var(--fg-footer-text)] text-[16px] font-semibold text-[var(--fg-footer)]">
                    {index + 1}
                  </span>
                  <span className="mt-2 block">{step}</span>
                </li>
              ))}
            </ol>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Link
                href="/custom-gift"
                className="inline-flex h-12 items-center justify-center rounded-[var(--radius-control)] bg-[var(--fg-footer-text)] px-6 text-[16px] font-semibold text-[var(--fg-footer)] transition-colors duration-[var(--dur-hover)] hover:bg-white active:scale-[0.97]"
              >
                Pilih kemasan
              </Link>
              {customStartPrice > 0 ? (
                <p className="tabular-nums text-[17px]">Mulai {formatRupiah(customStartPrice)}</p>
              ) : null}
            </div>
          </div>
        </div>
        <div className={`${CONTAINER_CLASS} relative`}>
          <div aria-hidden="true" className="h-[3px] bg-[var(--fg-ribbon)]" />
        </div>
      </section>
    </div>
  );
}
