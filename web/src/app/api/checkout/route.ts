import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  COLLECTIONS,
  DAILY_ORDER_QUOTA,
  DEFAULT_PACKAGING_MAX_COMPONENTS,
} from "@/lib/constants";
import { getBuilderCatalog, getStorefrontProducts } from "@/lib/data/catalog-service";
import {
  adjustDevInventory,
  countActiveDevOrdersForDate,
  findDevOrderByIdempotencyKey,
  nextDevOrderNumber,
  saveDevOrder,
} from "@/lib/data/dev-order-store";
import {
  getAdminDb,
  isFirebaseAdminConfigured,
  verifyRequestUser,
} from "@/lib/firebase/admin";
import { buildWhatsAppOrderUrl, formatDateId } from "@/lib/format";
import {
  applyInventoryAdjustment,
  computePaymentExpiryIso,
  expireOverdueOrdersInFirestore,
  extractOrderInventoryUsage,
  readInventoryInTransaction,
} from "@/lib/order-lifecycle";
import { checkoutPayloadSchema } from "@/lib/validators";
import type { Order, OrderItem } from "@/types/domain";

function resolvePackagingVariants(
  pack: { name?: unknown; colors?: unknown; designs?: unknown },
  requestedColor: { name: string; hex: string },
  requestedDesign: string
) {
  const colors = Array.isArray(pack.colors)
    ? (pack.colors as Array<{ name?: unknown; hex?: unknown }>)
    : [];
  const designs = Array.isArray(pack.designs)
    ? pack.designs.map((d) => String(d).trim()).filter(Boolean)
    : [];

  const matchedColor = colors.find(
    (c) =>
      String(c.name || "").trim().toLowerCase() ===
        requestedColor.name.trim().toLowerCase() &&
      String(c.hex || "").trim().toLowerCase() ===
        requestedColor.hex.trim().toLowerCase()
  );
  if (!matchedColor) {
    throw new Error(
      `Warna kemasan "${requestedColor.name}" tidak tersedia untuk ${String(pack.name || "kemasan ini")}.`
    );
  }

  const matchedDesign = designs.find(
    (d) => d.toLowerCase() === requestedDesign.trim().toLowerCase()
  );
  if (!matchedDesign) {
    throw new Error(
      `Desain kemasan "${requestedDesign}" tidak tersedia untuk ${String(pack.name || "kemasan ini")}.`
    );
  }

  return {
    selectedColor: {
      name: String(matchedColor.name).trim(),
      hex: String(matchedColor.hex).trim(),
    },
    selectedDesign: matchedDesign,
  };
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Data pesanan belum terbaca dengan benar. Muat ulang halaman lalu coba lagi." },
      { status: 400 }
    );
  }

  const parsed = checkoutPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Beberapa data pemesanan masih perlu diperbaiki. Periksa kolom yang ditandai.",
        issues: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const { idempotencyKey, customer, items } = parsed.data;
  const normalizedCustomer = {
    ...customer,
    recipientName: customer.recipientName?.trim() || customer.buyerName,
    address: customer.deliveryMethod === "delivery" ? customer.address.trim() : "",
    deliveryTimeSlot: customer.deliveryTimeSlot ?? "siang",
  };

  const authenticatedUser = await verifyRequestUser(request);
  if (!authenticatedUser) {
    return NextResponse.json(
      {
        error:
          "Silakan masuk ke akun Anda atau buat akun terlebih dahulu untuk menyelesaikan pesanan.",
      },
      { status: 401 }
    );
  }

  // Dev fallback when Firebase Admin env vars are not yet populated
  if (!isFirebaseAdminConfigured()) {
    if (process.env.NODE_ENV === "production") {
      return NextResponse.json(
        { error: "Sistem pemesanan sedang dalam pemeliharaan. Silakan hubungi kami via WhatsApp." },
        { status: 503 }
      );
    }

    const existing = findDevOrderByIdempotencyKey(idempotencyKey);
    if (existing) {
      return NextResponse.json(
        {
          orderId: existing.id,
          orderNumber: existing.orderNumber,
          accessToken: existing.accessToken,
          order: existing,
          whatsappUrl: buildWhatsAppOrderUrl(existing),
        },
        { status: 201 }
      );
    }

    const activeForDate = countActiveDevOrdersForDate(normalizedCustomer.deliveryDate);
    if (activeForDate >= DAILY_ORDER_QUOTA) {
      return NextResponse.json(
        {
          error: `Kuota perangkaian untuk ${formatDateId(normalizedCustomer.deliveryDate)} sudah penuh (${DAILY_ORDER_QUOTA}/${DAILY_ORDER_QUOTA} pesanan). Silakan pilih tanggal berikutnya.`,
        },
        { status: 400 }
      );
    }

    const [products, builder] = await Promise.all([
      getStorefrontProducts(),
      getBuilderCatalog(),
    ]);
    const prodMap = new Map(products.map((p) => [p.id, p]));
    const packMap = new Map(builder.packagings.map((p) => [p.id, p]));
    const compMap = new Map(builder.components.map((c) => [c.id, c]));
    const cardMap = new Map(builder.cardDesigns.map((d) => [d.id, d]));

    // Aggregate usage to validate stocks accurately across multiple items
    const prodUsage = new Map<string, number>();
    const packUsage = new Map<string, number>();
    const compUsage = new Map<string, number>();

    for (const item of items) {
      if (item.type === "ready_made") {
        prodUsage.set(item.productId, (prodUsage.get(item.productId) || 0) + item.quantity);
      } else {
        packUsage.set(item.packagingId, (packUsage.get(item.packagingId) || 0) + item.quantity);
        for (const c of item.components) {
          compUsage.set(
            c.componentId,
            (compUsage.get(c.componentId) || 0) + c.quantity * item.quantity
          );
        }
      }
    }

    const resolvedItems: OrderItem[] = [];
    let totalPrice = 0;

    try {
      for (const [prodId, needed] of prodUsage.entries()) {
        const prod = prodMap.get(prodId);
        if (!prod || !prod.isAvailable) {
          throw new Error("Salah satu paket kado di keranjang sudah habis atau tidak tersedia.");
        }
        if (typeof prod.stock === "number" && prod.stock < needed) {
          throw new Error(
            `Stok "${prod.name}" tinggal ${prod.stock} paket (dibutuhkan ${needed}). Sesuaikan jumlah di keranjang.`
          );
        }
      }

      for (const [packId, needed] of packUsage.entries()) {
        const pack = packMap.get(packId);
        if (!pack || !pack.isAvailable) {
          throw new Error("Kemasan yang dipilih sudah habis atau tidak tersedia.");
        }
        if (typeof pack.stock === "number" && pack.stock < needed) {
          throw new Error(
            `Stok kemasan "${pack.name}" tinggal ${pack.stock} buah (dibutuhkan ${needed}).`
          );
        }
      }

      for (const [compId, needed] of compUsage.entries()) {
        const comp = compMap.get(compId);
        if (!comp || !comp.isAvailable || comp.stock < needed) {
          throw new Error(
            comp
              ? `Stok "${comp.name}" tinggal ${comp.stock} buah (dibutuhkan ${needed}).`
              : "Salah satu isi hadiah tidak tersedia."
          );
        }
      }

      for (const item of items) {
        if (item.type === "ready_made") {
          const prod = prodMap.get(item.productId)!;
          const subtotal = prod.price * item.quantity;
          totalPrice += subtotal;
          resolvedItems.push({
            type: "ready_made",
            productId: prod.id,
            name: prod.name,
            imageUrl: prod.imageUrl,
            unitPrice: prod.price,
            quantity: item.quantity,
            subtotal,
          });
        } else {
          const pack = packMap.get(item.packagingId)!;
          const card = cardMap.get(item.cardDesignId);
          if (!card || !card.isAvailable) {
            throw new Error("Desain kartu ucapan yang dipilih sudah tidak tersedia.");
          }

          const maxCap = pack.maxComponents ?? DEFAULT_PACKAGING_MAX_COMPONENTS;
          const totalInBox = item.components.reduce((sum, c) => sum + c.quantity, 0);
          if (totalInBox > maxCap) {
            throw new Error(
              `Kapasitas "${pack.name}" maksimal ${maxCap} isi hadiah (terpilih ${totalInBox}). Kurangi isi atau pilih kemasan lebih besar.`
            );
          }

          const { selectedColor, selectedDesign } = resolvePackagingVariants(
            pack,
            item.selectedColor,
            item.selectedDesign
          );

          let compsSum = 0;
          const comps = item.components.map((c) => {
            const found = compMap.get(c.componentId)!;
            compsSum += found.price * c.quantity;
            return {
              componentId: found.id,
              name: found.name,
              price: found.price,
              quantity: c.quantity,
            };
          });

          const unitPrice = pack.price + compsSum + card.price;
          const subtotal = unitPrice * item.quantity;
          totalPrice += subtotal;
          resolvedItems.push({
            type: "custom_gift",
            name: `Kado Custom (${pack.name})`,
            unitPrice,
            quantity: item.quantity,
            subtotal,
            customization: {
              packagingId: pack.id,
              packagingName: pack.name,
              packagingPrice: pack.price,
              selectedColor,
              selectedDesign,
              components: comps,
              cardDesignId: card.id,
              cardDesignName: card.name,
              cardDesignPrice: card.price,
              greetingMessage: item.greetingMessage,
            },
          });
        }
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Data pesanan tidak valid.";
      return NextResponse.json({ error: message }, { status: 400 });
    }

    adjustDevInventory(resolvedItems, "reserve");

    const orderNumber = nextDevOrderNumber();
    const accessToken = crypto.randomBytes(12).toString("hex");
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const devOrder: Order = {
      id: `dev-${nowMs}`,
      orderNumber,
      accessToken,
      idempotencyKey,
      customerUid: authenticatedUser.uid,
      customer: normalizedCustomer,
      items: resolvedItems,
      totalPrice,
      shippingFee: normalizedCustomer.deliveryMethod === "pickup" ? 0 : undefined,
      orderStatus: "Pending",
      paymentStatus: "Pending",
      paymentExpiresAt: computePaymentExpiryIso(nowMs),
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    saveDevOrder(devOrder);

    return NextResponse.json(
      {
        orderId: devOrder.id,
        orderNumber: devOrder.orderNumber,
        accessToken: devOrder.accessToken,
        order: devOrder,
        whatsappUrl: buildWhatsAppOrderUrl(devOrder),
      },
      { status: 201 }
    );
  }

  // Authoritative Firestore transaction
  const db = getAdminDb();

  // Check daily studio quota (expiring overdue unpaid orders first so slots free up)
  try {
    const dateSnap = await db
      .collection(COLLECTIONS.orders)
      .where("customer.deliveryDate", "==", normalizedCustomer.deliveryDate)
      .get();
    const dateOrders: Order[] = dateSnap.docs.map((d) => ({
      ...(d.data() as Omit<Order, "id">),
      id: d.id,
    }));
    const syncedDateOrders = await expireOverdueOrdersInFirestore(db, dateOrders);
    const activeCount = syncedDateOrders.filter(
      (o) => o.orderStatus !== "Cancelled"
    ).length;

    if (activeCount >= DAILY_ORDER_QUOTA) {
      return NextResponse.json(
        {
          error: `Kuota perangkaian untuk ${formatDateId(normalizedCustomer.deliveryDate)} sudah penuh (${DAILY_ORDER_QUOTA}/${DAILY_ORDER_QUOTA} pesanan). Silakan pilih tanggal berikutnya.`,
        },
        { status: 400 }
      );
    }
  } catch {
    // Continue to transaction; quota check is best-effort if index isn't warm
  }

  try {
    const createdOrder = await db.runTransaction(async (tx) => {
      const idemRef = db.collection(COLLECTIONS.idempotencyKeys).doc(idempotencyKey);
      const idemSnap = await tx.get(idemRef);
      if (idemSnap.exists) {
        const existingOrderId = String(idemSnap.data()?.orderId || "");
        const existingSnap = await tx.get(
          db.collection(COLLECTIONS.orders).doc(existingOrderId)
        );
        if (existingSnap.exists) {
          return existingSnap.data() as Order;
        }
      }

      // Build preliminary inventory usage map for atomic reads
      const preliminaryItems: OrderItem[] = items.map((item) =>
        item.type === "ready_made"
          ? {
              type: "ready_made",
              productId: item.productId,
              name: "",
              imageUrl: "",
              unitPrice: 0,
              quantity: item.quantity,
              subtotal: 0,
            }
          : {
              type: "custom_gift",
              name: "",
              unitPrice: 0,
              quantity: item.quantity,
              subtotal: 0,
              customization: {
                packagingId: item.packagingId,
                packagingName: "",
                packagingPrice: 0,
                selectedColor: item.selectedColor,
                selectedDesign: item.selectedDesign,
                components: item.components.map((c) => ({
                  componentId: c.componentId,
                  name: "",
                  price: 0,
                  quantity: c.quantity,
                })),
                cardDesignId: item.cardDesignId,
                cardDesignName: "",
                cardDesignPrice: 0,
                greetingMessage: item.greetingMessage,
              },
            }
      );

      const usage = extractOrderInventoryUsage(preliminaryItems);
      const invSnaps = await readInventoryInTransaction(tx, db, usage);

      // Read distinct card designs
      const cardIds = Array.from(
        new Set(
          items
            .filter((i) => i.type === "custom_gift")
            .map((i) => i.cardDesignId)
        )
      );
      const cardSnapsArr = await Promise.all(
        cardIds.map((id) => tx.get(db.collection(COLLECTIONS.cardDesigns).doc(id)))
      );
      const cardSnaps = new Map<string, FirebaseFirestore.DocumentSnapshot>();
      cardIds.forEach((id, idx) => cardSnaps.set(id, cardSnapsArr[idx]!));

      // Read counter before any writes
      const year = new Date().getFullYear();
      const counterRef = db.collection(COLLECTIONS.counters).doc("orders");
      const counterSnap = await tx.get(counterRef);

      // Validate product stock
      for (const [prodId, needed] of usage.products.entries()) {
        const snap = invSnaps.products.get(prodId);
        if (!snap?.exists || !snap.data()?.isAvailable) {
          throw new Error("Salah satu paket kado di keranjang Anda baru saja habis.");
        }
        const data = snap.data()!;
        if (typeof data.stock === "number" && data.stock < needed) {
          throw new Error(
            `Maaf, stok paket "${String(data.name)}" tinggal ${data.stock}. Sesuaikan jumlah di keranjang untuk melanjutkan.`
          );
        }
      }

      // Validate packaging stock
      for (const [packId, needed] of usage.packagings.entries()) {
        const snap = invSnaps.packagings.get(packId);
        if (!snap?.exists || !snap.data()?.isAvailable) {
          throw new Error("Kemasan yang dipilih sedang tidak tersedia.");
        }
        const data = snap.data()!;
        if (typeof data.stock === "number" && data.stock < needed) {
          throw new Error(
            `Maaf, stok kemasan "${String(data.name)}" tinggal ${data.stock} buah. Kurangi jumlah atau pilih kemasan lain.`
          );
        }
      }

      // Validate component stock
      for (const [compId, needed] of usage.components.entries()) {
        const snap = invSnaps.components.get(compId);
        if (!snap?.exists) {
          throw new Error(
            "Salah satu pilihan isi kado sudah tidak tersedia. Mohon periksa kembali keranjang Anda."
          );
        }
        const data = snap.data()!;
        if (!data.isAvailable || Number(data.stock || 0) < needed) {
          throw new Error(
            `Maaf, stok "${String(data.name)}" tinggal ${Number(data.stock || 0)} buah. Sesuaikan jumlah di keranjang untuk melanjutkan.`
          );
        }
      }

      // Resolve items & authoritative server-side prices
      const resolvedItems: OrderItem[] = [];
      let totalPrice = 0;

      for (const item of items) {
        if (item.type === "ready_made") {
          const prod = invSnaps.products.get(item.productId)!.data()!;
          const unitPrice = Number(prod.price);
          const subtotal = unitPrice * item.quantity;
          totalPrice += subtotal;

          resolvedItems.push({
            type: "ready_made",
            productId: item.productId,
            name: String(prod.name),
            imageUrl: String(prod.imageUrl || ""),
            unitPrice,
            quantity: item.quantity,
            subtotal,
          });
        } else {
          const pack = invSnaps.packagings.get(item.packagingId)!.data()!;
          const cardSnap = cardSnaps.get(item.cardDesignId);
          if (!cardSnap?.exists || !cardSnap.data()?.isAvailable) {
            throw new Error("Desain kartu ucapan yang dipilih sedang tidak tersedia.");
          }
          const card = cardSnap.data()!;

          const maxCap =
            typeof pack.maxComponents === "number"
              ? pack.maxComponents
              : DEFAULT_PACKAGING_MAX_COMPONENTS;
          const totalInBox = item.components.reduce((sum, c) => sum + c.quantity, 0);
          if (totalInBox > maxCap) {
            throw new Error(
              `Kapasitas "${String(pack.name)}" maksimal ${maxCap} isi hadiah (terpilih ${totalInBox}). Kurangi isi atau pilih kemasan lebih besar.`
            );
          }

          const { selectedColor, selectedDesign } = resolvePackagingVariants(
            pack,
            item.selectedColor,
            item.selectedDesign
          );
          const packagingPrice = Number(pack.price || 0);
          const cardDesignPrice = Number(card.price || 0);

          let componentsSum = 0;
          const componentsSnapshot = item.components.map((comp) => {
            const compData = invSnaps.components.get(comp.componentId)!.data()!;
            const compPrice = Number(compData.price || 0);
            componentsSum += compPrice * comp.quantity;
            return {
              componentId: comp.componentId,
              name: String(compData.name),
              price: compPrice,
              quantity: comp.quantity,
            };
          });

          const unitPrice = packagingPrice + componentsSum + cardDesignPrice;
          const subtotal = unitPrice * item.quantity;
          totalPrice += subtotal;

          resolvedItems.push({
            type: "custom_gift",
            name: `Kado Custom (${String(pack.name)})`,
            unitPrice,
            quantity: item.quantity,
            subtotal,
            customization: {
              packagingId: item.packagingId,
              packagingName: String(pack.name),
              packagingPrice,
              selectedColor,
              selectedDesign,
              components: componentsSnapshot,
              cardDesignId: item.cardDesignId,
              cardDesignName: String(card.name),
              cardDesignPrice,
              greetingMessage: item.greetingMessage,
            },
          });
        }
      }

      // Perform all writes after all reads
      applyInventoryAdjustment(tx, usage, invSnaps, "reserve");

      const prevSeq =
        counterSnap.exists && counterSnap.data()?.year === year
          ? Number(counterSnap.data()?.seq || 0)
          : 0;
      const nextSeq = prevSeq + 1;
      const orderNumber = `FG-${year}-${String(nextSeq).padStart(4, "0")}`;

      tx.set(counterRef, { year, seq: nextSeq }, { merge: true });

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const orderRef = db.collection(COLLECTIONS.orders).doc();
      const newOrder: Order = {
        id: orderRef.id,
        orderNumber,
        accessToken: crypto.randomBytes(12).toString("hex"),
        idempotencyKey,
        customerUid: authenticatedUser.uid,
        customer: normalizedCustomer,
        items: resolvedItems,
        totalPrice,
        ...(normalizedCustomer.deliveryMethod === "pickup" ? { shippingFee: 0 } : {}),
        orderStatus: "Pending",
        paymentStatus: "Pending",
        paymentExpiresAt: computePaymentExpiryIso(nowMs),
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      tx.set(orderRef, newOrder);
      tx.set(idemRef, { orderId: orderRef.id, createdAt: nowIso });

      return newOrder;
    });

    return NextResponse.json(
      {
        orderId: createdOrder.id,
        orderNumber: createdOrder.orderNumber,
        accessToken: createdOrder.accessToken,
        order: createdOrder,
        whatsappUrl: buildWhatsAppOrderUrl(createdOrder),
      },
      { status: 201 }
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Terjadi kesalahan saat memproses pesanan.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
