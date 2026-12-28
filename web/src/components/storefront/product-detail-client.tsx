"use client";

import { useState } from "react";
import Link from "next/link";
import ArrowBackRoundedIcon from "@mui/icons-material/ArrowBackRounded";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import ShoppingBagOutlinedIcon from "@mui/icons-material/ShoppingBagOutlined";
import { useCart } from "@/components/cart/cart-provider";

import { QuantityStepper } from "@/components/ui/quantity-stepper";
import { ResilientImage } from "@/components/ui/resilient-image";
import { StatusDot } from "@/components/ui/status-dot";
import { useToast } from "@/components/ui/toast";
import { MAKE_TO_ORDER_LEAD_DAYS } from "@/lib/constants";
import { formatDateId, formatRupiah, getMinDeliveryDate } from "@/lib/format";
import type { Product } from "@/types/domain";

export function ProductDetailClient({ product }: { product: Product }) {
  const { addReadyMade } = useCart();
  const { showToast } = useToast();
  const [quantity, setQuantity] = useState(1);
  const [justAdded, setJustAdded] = useState(false);

  const hasNumericStock = typeof product.stock === "number";
  const stockCount = hasNumericStock ? product.stock! : 50;
  const isOrderable = product.isAvailable && (!hasNumericStock || stockCount > 0);
  const maxOrderable = Math.max(1, Math.min(50, stockCount));

  function handleAddToCart() {
    if (!isOrderable) return;
    addReadyMade(product, Math.min(quantity, maxOrderable));
    setJustAdded(true);
    showToast(`${product.name} (${Math.min(quantity, maxOrderable)}x) ditambahkan ke keranjang.`, "green");
    window.setTimeout(() => setJustAdded(false), 1600);
  }

  return (
    <div className="mx-auto max-w-[1100px] px-4 py-6 md:px-6 md:py-8">
      <Link
        href="/katalog"
        className="touch-target inline-flex h-[var(--control-h-compact)] items-center gap-1.5 text-[length:var(--text-body)] text-ink-11 transition-colors hover:text-ink-12"
      >
        <ArrowBackRoundedIcon style={{ fontSize: 16 }} aria-hidden="true" />
        <span>Katalog</span>
      </Link>

      <div className="mt-4 grid grid-cols-1 gap-7 md:grid-cols-12 md:gap-12">
        <div className="md:col-span-7">
          <div className="aspect-square overflow-hidden rounded-[var(--radius-feature)] bg-ink-2">
            <ResilientImage
              src={product.imageUrl}
              alt={product.name}
              priority
              className="size-full"
            />
          </div>
        </div>

        <div className="md:col-span-5">
          <div>
            <h1 className="font-display text-[28px] font-medium leading-[1.16] tracking-[-0.02em] text-ink-12 md:text-[36px]">
              {product.name}
            </h1>

            <p className="tabular-nums mt-3 text-[length:var(--text-figure)] font-semibold leading-[var(--leading-figure)] text-ink-12">
              {formatRupiah(product.price)}
            </p>

            {isOrderable && hasNumericStock && stockCount <= 5 ? (
              <div className="mt-2">
                <StatusDot tone="amber" label={`Tersisa ${stockCount} paket`} />
              </div>
            ) : null}

            <p className="mt-4 text-[length:var(--text-body)] leading-[var(--leading-body)] text-ink-11">
              {product.description}
            </p>

            {product.contents && product.contents.length > 0 ? (
              <div className="mt-6">
                <h2 className="text-[length:var(--text-body)] font-medium text-ink-12">
                  Isi paket
                </h2>
                <ul className="mt-1.5 divide-y-[0.5px] divide-[var(--line)] text-[length:var(--text-body)] text-ink-11">
                  {product.contents.map((item, idx) => (
                    <li key={idx} className="py-2">
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>

          <div className="mt-6 space-y-4">
            <div className="flex items-center gap-3">
              <QuantityStepper
                value={Math.min(quantity, maxOrderable)}
                max={maxOrderable}
                disabled={!isOrderable}
                onChange={setQuantity}
              />

              <button
                type="button"
                disabled={!isOrderable}
                onClick={handleAddToCart}
                className="inline-flex h-[var(--control-h)] flex-1 items-center justify-center gap-2 rounded-[var(--radius-control)] bg-[var(--fg-rose)] px-4 text-[length:var(--text-body)] text-[var(--fg-rose-fg)] shadow-[var(--fg-cta-shadow)] transition-colors duration-[var(--dur-hover)] ease-[var(--ease-out)] hover:bg-[var(--fg-rose-hover)] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none"
              >
                {justAdded ? (
                  <>
                    <CheckRoundedIcon style={{ fontSize: 17 }} aria-hidden="true" />
                    <span>Ditambahkan</span>
                  </>
                ) : (
                  <>
                    <ShoppingBagOutlinedIcon style={{ fontSize: 17 }} aria-hidden="true" />
                    <span>{isOrderable ? "Tambah ke keranjang" : "Stok habis"}</span>
                  </>
                )}
              </button>
            </div>

            <p className="text-[length:var(--text-body)] leading-[var(--leading-body)] text-ink-11">
              {isOrderable
                ? `Bisa dikirim mulai ${formatDateId(getMinDeliveryDate(MAKE_TO_ORDER_LEAD_DAYS))}. Mau isi berbeda? `
                : "Paket ini sedang tidak tersedia. "}
              <Link
                href="/custom-gift"
                className="font-medium text-[var(--fg-rose-text)] underline decoration-[var(--fg-rose-border)] underline-offset-4 hover:decoration-current"
              >
                Rangkai sendiri
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

