import { NextResponse } from "next/server";
import { DEFAULT_PACKAGING_MAX_COMPONENTS } from "@/lib/constants";
import { getBuilderCatalog, getStorefrontProducts } from "@/lib/data/catalog-service";
import type { CartItem } from "@/types/domain";

export async function POST(request: Request) {
  let body: { items?: CartItem[] };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Data keranjang belum terbaca. Muat ulang halaman lalu coba lagi." },
      { status: 400 }
    );
  }

  const items = Array.isArray(body.items) ? body.items : [];
  const [products, builderCatalog] = await Promise.all([
    getStorefrontProducts(),
    getBuilderCatalog(),
  ]);

  const productMap = new Map(products.map((p) => [p.id, p]));
  const packagingMap = new Map(builderCatalog.packagings.map((p) => [p.id, p]));
  const componentMap = new Map(builderCatalog.components.map((c) => [c.id, c]));
  const cardMap = new Map(builderCatalog.cardDesigns.map((d) => [d.id, d]));

  // Aggregate usage across the whole cart so multiple cart entries cannot bypass total stock
  const totalProductQty = new Map<string, number>();
  const totalPackagingQty = new Map<string, number>();
  const totalComponentQty = new Map<string, number>();

  for (const item of items) {
    if (item.type === "ready_made") {
      totalProductQty.set(
        item.productId,
        (totalProductQty.get(item.productId) || 0) + item.quantity
      );
    } else {
      totalPackagingQty.set(
        item.customization.packagingId,
        (totalPackagingQty.get(item.customization.packagingId) || 0) + item.quantity
      );
      for (const comp of item.customization.components) {
        const qty = (comp.quantity || 1) * item.quantity;
        totalComponentQty.set(
          comp.componentId,
          (totalComponentQty.get(comp.componentId) || 0) + qty
        );
      }
    }
  }

  const issues: Record<string, string> = {};

  for (const item of items) {
    if (item.type === "ready_made") {
      const prod = productMap.get(item.productId);
      if (!prod || !prod.isAvailable) {
        issues[item.cartItemId] =
          "Maaf, paket kado ini sedang habis atau tidak tersedia. Hapus item ini untuk melanjutkan.";
        continue;
      }
      if (typeof prod.stock === "number") {
        const needed = totalProductQty.get(item.productId) || item.quantity;
        if (prod.stock < needed) {
          issues[item.cartItemId] =
            `Stok "${prod.name}" tinggal ${prod.stock} paket (di keranjang ${needed}). Kurangi jumlah untuk melanjutkan.`;
        }
      }
    } else {
      const pack = packagingMap.get(item.customization.packagingId);
      const card = cardMap.get(item.customization.cardDesignId);
      if (!pack || !pack.isAvailable) {
        issues[item.cartItemId] =
          "Kemasan pada kado custom ini sedang habis atau tidak tersedia. Ubah pilihan kemasan untuk melanjutkan.";
        continue;
      }
      if (typeof pack.stock === "number") {
        const neededPack =
          totalPackagingQty.get(item.customization.packagingId) || item.quantity;
        if (pack.stock < neededPack) {
          issues[item.cartItemId] =
            `Stok kemasan "${pack.name}" tinggal ${pack.stock} buah (dibutuhkan ${neededPack}). Kurangi jumlah paket atau pilih kemasan lain.`;
          continue;
        }
      }

      const maxCap = pack.maxComponents ?? DEFAULT_PACKAGING_MAX_COMPONENTS;
      const totalItemsInBox = item.customization.components.reduce(
        (sum, c) => sum + (c.quantity || 1),
        0
      );
      if (totalItemsInBox > maxCap) {
        issues[item.cartItemId] =
          `Isi kado (${totalItemsInBox} item) melebihi kapasitas maksimal "${pack.name}" (${maxCap} item). Ubah isi atau pilih kemasan yang lebih besar.`;
        continue;
      }

      if (!card || !card.isAvailable) {
        issues[item.cartItemId] =
          "Desain kartu ucapan pada kado custom ini sedang tidak tersedia. Ubah pilihan kartu untuk melanjutkan.";
        continue;
      }

      const unavailableComp = item.customization.components.find((comp) => {
        const live = componentMap.get(comp.componentId);
        const neededComp = totalComponentQty.get(comp.componentId) || 0;
        return !live || !live.isAvailable || live.stock < neededComp;
      });

      if (unavailableComp) {
        const live = componentMap.get(unavailableComp.componentId);
        issues[item.cartItemId] = live
          ? `Stok "${unavailableComp.name}" tinggal ${live.stock} buah (total dibutuhkan ${totalComponentQty.get(unavailableComp.componentId)}). Kurangi jumlah atau ganti isi kado.`
          : `Isi hadiah "${unavailableComp.name}" sedang habis. Ubah isi kado atau hapus item ini untuk melanjutkan.`;
      }
    }
  }

  return NextResponse.json({
    valid: Object.keys(issues).length === 0,
    issues,
  });
}
