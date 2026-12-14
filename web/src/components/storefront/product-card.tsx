import Link from "next/link";
import NorthEastRoundedIcon from "@mui/icons-material/NorthEastRounded";
import { PillBadge } from "@/components/ui/pill-badge";
import { ResilientImage } from "@/components/ui/resilient-image";
import { formatRupiah } from "@/lib/format";
import type { Product } from "@/types/domain";

interface ProductCardProps {
  product: Product;
  priority?: boolean;
}

export function ProductCard({ product, priority = false }: ProductCardProps) {
  return (
    <Link
      href={`/produk/${product.slug}`}
      className={`surface-raised group flex h-full flex-col overflow-hidden rounded-[var(--radius-feature)] bg-[var(--raised)] p-2.5 shadow-[var(--shadow-card)] transition-[transform,background-color] duration-[var(--dur-hover)] ease-[var(--ease-out)] active:scale-[0.99] ${
        product.isAvailable ? "" : "opacity-65"
      }`}
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[var(--radius-container)] border-[0.5px] border-ink-5 bg-ink-2">
        <ResilientImage
          src={product.imageUrl}
          alt={product.name}
          priority={priority}
          className="size-full transition-transform duration-300 ease-[var(--ease-out)] group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
        />

        <div className="pointer-events-none absolute inset-x-2.5 top-2.5 flex items-center justify-between gap-1.5">
          <PillBadge tone={product.isFeatured ? "plum" : "neutral"} className="max-w-[110px] overflow-hidden whitespace-nowrap">
            {product.categoryName}
          </PillBadge>
          <PillBadge tone={product.isAvailable ? "green" : "red"} className="shrink-0">
            {product.isAvailable ? "Tersedia" : "Habis"}
          </PillBadge>
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-between gap-3 px-2 pt-3.5 pb-1.5">
        <div>
          <h3 className="line-clamp-2 text-[length:var(--text-title)] font-semibold leading-[var(--leading-title)] text-ink-12 transition-colors group-hover:text-[var(--fg-rose-text)]">
            {product.name}
          </h3>

          <p className="mt-1.5 line-clamp-2 text-[length:var(--text-body)] font-normal leading-[var(--leading-body)] text-ink-11">
            {product.description}
          </p>
        </div>

        <div className="hairline-t flex items-center justify-between gap-2 pt-2.5">
          <div>
            <p className="text-[length:var(--text-meta)] font-medium leading-none text-ink-10">Mulai dari</p>
            <p className="tabular-nums mt-1 text-[length:var(--text-title)] font-semibold leading-none text-ink-12">
              {formatRupiah(product.price)}
            </p>
          </div>

          <span className="inline-flex h-[var(--control-h-pill)] items-center gap-1 rounded-full bg-[var(--fg-rose-soft)] px-2.5 text-[length:var(--text-meta)] text-[var(--fg-rose-text)] transition-colors group-hover:bg-[var(--fg-rose)] group-hover:text-[var(--fg-rose-fg)]">
            <span>Detail</span>
            <NorthEastRoundedIcon style={{ fontSize: 14 }} aria-hidden="true" />
          </span>
        </div>
      </div>
    </Link>
  );
}

