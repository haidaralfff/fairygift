import Link from "next/link";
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
      className="group block rounded-[var(--radius-container)]"
    >
      <div className="relative aspect-[4/5] overflow-hidden rounded-[var(--radius-container)] bg-ink-3">
        <ResilientImage
          src={product.imageUrl}
          alt=""
          priority={priority}
          className={`size-full transition-transform duration-300 ease-[var(--ease-out)] group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100 ${
            product.isAvailable ? "" : "opacity-55"
          }`}
        />
        {!product.isAvailable ? (
          <PillBadge className="absolute top-2.5 left-2.5">Habis</PillBadge>
        ) : null}
      </div>

      <div className="mt-3 flex flex-col gap-y-1">
        <h3 className="line-clamp-2 text-[length:var(--text-body)] font-medium leading-[var(--leading-body)] text-ink-12 transition-colors group-hover:text-[var(--fg-rose-text)]">
          {product.name}
        </h3>
        <p className="tabular-nums shrink-0 text-[length:var(--text-body)] text-ink-11">
          {formatRupiah(product.price)}
        </p>
      </div>
    </Link>
  );
}
