import { DELIVERY_TIME_SLOT_META } from "@/lib/constants";
import type { DeliveryTimeSlot, Order } from "@/types/domain";

const rupiahFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export function formatRupiah(amount: number): string {
  return rupiahFormatter.format(amount).replace(/\s+/g, "");
}

export function formatDateId(isoOrDate: string): string {
  const date = new Date(isoOrDate);
  if (Number.isNaN(date.getTime())) return isoOrDate;
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

/** Rentang tanggal. Spasi di dalam tiap tanggal dikunci supaya tidak terpotong baris. */
export function formatDateRangeId(start: string, end: string): string {
  const from = formatDateId(start).replace(/ /g, "\u00a0");
  const to = formatDateId(end).replace(/ /g, "\u00a0");
  return start === end ? from : `${from} sampai ${to}`;
}

export function formatDateTimeId(isoOrDate: string): string {
  const date = new Date(isoOrDate);
  if (Number.isNaN(date.getTime())) return isoOrDate;
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function getMinDeliveryDate(leadDays = 2): string {
  const target = new Date(Date.now() + leadDays * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(target);
}

export function getMaxDeliveryDate(maxDays = 60): string {
  const target = new Date(Date.now() + maxDays * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(target);
}

export function formatTimeSlotLabel(slot?: DeliveryTimeSlot): string {
  if (!slot || !(slot in DELIVERY_TIME_SLOT_META)) {
    return "Siang (12.00 – 15.00 WIB)";
  }
  const meta = DELIVERY_TIME_SLOT_META[slot];
  return `${meta.label} (${meta.window})`;
}

export function normalizeWhatsAppNumber(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("0")) {
    return `62${digits.slice(1)}`;
  }
  if (digits.startsWith("62")) {
    return digits;
  }
  return `62${digits}`;
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

export function buildWhatsAppOrderMessage(
  order: Pick<
    Order,
    "orderNumber" | "customer" | "items" | "totalPrice" | "shippingFee" | "paymentExpiresAt"
  >
): string {
  const itemLines = order.items.map((item, idx) => {
    if (item.type === "ready_made") {
      return `${idx + 1}. ${item.name} (${item.quantity}x) - ${formatRupiah(item.subtotal)}`;
    }
    const c = item.customization;
    const componentNames = c.components
      .map((comp) => `${comp.name}${comp.quantity > 1 ? ` (${comp.quantity}x)` : ""}`)
      .join(", ");
    const greetingLine = c.greetingMessage
      ? `\n   Kartu Ucapan (${c.cardDesignName}): "${c.greetingMessage}"`
      : `\n   Kartu Ucapan: ${c.cardDesignName} (tanpa pesan)`;
    return `${idx + 1}. Kado Custom (${item.quantity}x) - ${formatRupiah(item.subtotal)}\n   Kemasan: ${c.packagingName} (${c.selectedColor.name}, ${c.selectedDesign})\n   Isi: ${componentNames}${greetingLine}`;
  });

  const isPickup = order.customer.deliveryMethod === "pickup";
  const deliveryLabel = isPickup
    ? "Ambil sendiri di studio FairyGift (Bebas Ongkir)"
    : `Pengiriman ke ${order.customer.address}`;

  const timeSlotLabel = formatTimeSlotLabel(order.customer.deliveryTimeSlot);

  const hasConfirmedShipping =
    !isPickup && typeof order.shippingFee === "number" && order.shippingFee > 0;
  const priceLines = isPickup
    ? [`Total Tagihan: ${formatRupiah(order.totalPrice)} (Bebas ongkir, ambil di studio)`]
    : hasConfirmedShipping
      ? [
          `Subtotal Produk: ${formatRupiah(order.totalPrice)}`,
          `Ongkos Kirim: ${formatRupiah(order.shippingFee!)}`,
          `Total Tagihan: ${formatRupiah(order.totalPrice + order.shippingFee!)}`,
        ]
      : [
          `Subtotal Produk: ${formatRupiah(order.totalPrice)}`,
          `Ongkos Kirim: Menunggu konfirmasi admin sesuai alamat`,
        ];

  return [
    `Halo FairyGift, saya ingin konfirmasi pesanan saya.`,
    ``,
    `No. Pesanan: ${order.orderNumber}`,
    `Pemesan: ${order.customer.buyerName}`,
    `Penerima: ${order.customer.recipientName}`,
    `Metode: ${deliveryLabel}`,
    `${isPickup ? "Tanggal ambil" : "Tanggal kirim"}: ${formatDateId(order.customer.deliveryDate)}, ${timeSlotLabel}`,
    order.customer.neededBy
      ? `Dibutuhkan paling lambat: ${formatDateId(order.customer.neededBy)}`
      : null,
    ``,
    `Rincian Pesanan:`,
    ...itemLines,
    ``,
    ...priceLines,
    order.customer.notes ? `Catatan: ${order.customer.notes}` : null,
    order.paymentExpiresAt
      ? `Batas Pembayaran: ${formatDateTimeId(order.paymentExpiresAt)} WIB`
      : null,
    ``,
    isPickup
      ? `Mohon info rekening pembayaran agar pesanan bisa segera diproses. Terima kasih.`
      : `Mohon info total ongkos kirim dan rekening pembayaran agar pesanan bisa segera diproses. Terima kasih.`,
  ]
    .filter((line): line is string => line !== null)
    .join("\n");
}

export function buildWhatsAppOrderUrl(
  order: Pick<
    Order,
    "orderNumber" | "customer" | "items" | "totalPrice" | "shippingFee" | "paymentExpiresAt"
  >,
  adminWhatsApp = process.env.NEXT_PUBLIC_WHATSAPP_ADMIN_NUMBER || "6281234567890"
): string {
  const cleanPhone = normalizeWhatsAppNumber(adminWhatsApp);
  const message = buildWhatsAppOrderMessage(order);
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}
