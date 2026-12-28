"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";

import { useAuth } from "@/components/auth/auth-provider";
import { PhotoNotice } from "@/components/storefront/photo-notice";
import { useCart } from "@/components/cart/cart-provider";
import { SegmentedToggle } from "@/components/ui/segmented-toggle";
import {

  DELIVERY_TIME_SLOT_META,
  DELIVERY_TIME_SLOTS,
  MAKE_TO_ORDER_LEAD_DAYS,
  MAX_ORDER_ADVANCE_DAYS,
  PAYMENT_EXPIRY_HOURS,
} from "@/lib/constants";
import { formatDateId, formatRupiah, getMaxDeliveryDate, getMinDeliveryDate } from "@/lib/format";
import { saveRecentOrder } from "@/lib/order-tracking";
import { checkoutCustomerSchema } from "@/lib/validators";
import type { DeliveryMethod, DeliveryTimeSlot } from "@/types/domain";

type FieldName =
  | "buyerName"
  | "recipientName"
  | "whatsapp"
  | "address"
  | "deliveryDate"
  | "notes";

interface DateAvailability {
  date: string;
  quota: number;
  activeOrders: number;
  remaining: number;
  isFull: boolean;
  outOfRange?: boolean;
}

export default function CheckoutPage() {
  const router = useRouter();
  const { profile, loading: authLoading, authFetch } = useAuth();
  const { items, hydrated, totalPrice, clearCart } = useCart();

  const minDate = getMinDeliveryDate(MAKE_TO_ORDER_LEAD_DAYS);
  const maxDate = getMaxDeliveryDate(MAX_ORDER_ADVANCE_DAYS);

  const [buyerName, setBuyerName] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>("delivery");
  const [address, setAddress] = useState("");
  const [deliveryDate, setDeliveryDate] = useState(minDate);
  const [deliveryTimeSlot, setDeliveryTimeSlot] = useState<DeliveryTimeSlot>("siang");
  const [neededBy, setNeededBy] = useState("");
  const [notes, setNotes] = useState("");

  const [dateAvailability, setDateAvailability] = useState<DateAvailability | null>(null);
  const [checkingDate, setCheckingDate] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldName, string>>>({});
  const [submittedWithErrors, setSubmittedWithErrors] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const errorSummaryRef = useRef<HTMLDivElement | null>(null);

  // Auto-fill customer fields once signed-in profile loads (without overwriting user edits)
  useEffect(() => {
    if (!profile) return;
    if (profile.name) {
      setBuyerName((prev) => prev || profile.name);
    }
    if (profile.whatsapp) {
      setWhatsapp((prev) => prev || profile.whatsapp || "");
    }
    if (profile.defaultAddress) {
      setAddress((prev) => prev || profile.defaultAddress || "");
    }
  }, [profile]);

  // Check daily studio quota whenever deliveryDate changes
  useEffect(() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(deliveryDate)) {
      setDateAvailability(null);
      return;
    }
    let cancelled = false;
    setCheckingDate(true);
    fetch(`/api/checkout/availability?date=${encodeURIComponent(deliveryDate)}`, {
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data && typeof data.remaining === "number") {
          setDateAvailability(data as DateAvailability);
        }
      })
      .catch(() => {
        if (!cancelled) setDateAvailability(null);
      })
      .finally(() => {
        if (!cancelled) setCheckingDate(false);
      });

    return () => {
      cancelled = true;
    };
  }, [deliveryDate]);

  // One stable idempotency token per checkout session
  const idempotencyKeyRef = useRef<string>("");
  useEffect(() => {
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `fg-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    }
  }, []);

  const neededByTooLate =
    neededBy !== "" &&
    (deliveryMethod === "delivery" ? neededBy <= deliveryDate : neededBy < deliveryDate);

  function validateSingleField(field: FieldName) {
    const result = checkoutCustomerSchema.safeParse({
      buyerName,
      recipientName,
      whatsapp,
      deliveryMethod,
      address,
      deliveryDate,
      deliveryTimeSlot,
      neededBy,
      notes,
    });

    if (result.success) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
      return;
    }

    const flattened = result.error.flatten().fieldErrors;
    const errMsg = flattened[field]?.[0];
    setFieldErrors((prev) => ({ ...prev, [field]: errMsg }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setServerError(null);

    if (dateAvailability?.isFull && !dateAvailability.outOfRange) {
      setFieldErrors((prev) => ({
        ...prev,
        deliveryDate: `Kuota perangkaian di tanggal ini sudah penuh (${dateAvailability.quota}/${dateAvailability.quota}). Pilih tanggal berikutnya.`,
      }));
      setSubmittedWithErrors(true);
      requestAnimationFrame(() => {
        errorSummaryRef.current?.focus();
      });
      return;
    }

    const parsed = checkoutCustomerSchema.safeParse({
      buyerName,
      recipientName,
      whatsapp,
      deliveryMethod,
      address,
      deliveryDate,
      deliveryTimeSlot,
      neededBy,
      notes,
    });

    if (!parsed.success) {
      const flattened = parsed.error.flatten().fieldErrors;
      const nextErrors: Partial<Record<FieldName, string>> = {
        buyerName: flattened.buyerName?.[0],
        recipientName: flattened.recipientName?.[0],
        whatsapp: flattened.whatsapp?.[0],
        address: flattened.address?.[0],
        deliveryDate: flattened.deliveryDate?.[0],
        notes: flattened.notes?.[0],
      };
      setFieldErrors(nextErrors);
      setSubmittedWithErrors(true);

      requestAnimationFrame(() => {
        errorSummaryRef.current?.focus();
      });
      return;
    }

    setSubmittedWithErrors(false);
    setFieldErrors({});
    setSubmitting(true);

    try {
      const payloadItems = items.map((item) => {
        if (item.type === "ready_made") {
          return {
            type: "ready_made" as const,
            productId: item.productId,
            quantity: item.quantity,
          };
        }
        return {
          type: "custom_gift" as const,
          quantity: item.quantity,
          packagingId: item.customization.packagingId,
          selectedColor: item.customization.selectedColor,
          selectedDesign: item.customization.selectedDesign,
          components: item.customization.components.map((c) => ({
            componentId: c.componentId,
            quantity: c.quantity,
          })),
          cardDesignId: item.customization.cardDesignId,
          greetingMessage: item.customization.greetingMessage,
        };
      });

      const res = await authFetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotencyKey: idempotencyKeyRef.current,
          customer: parsed.data,
          items: payloadItems,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setServerError(data.error || "Gagal membuat pesanan. Silakan coba lagi.");
        setSubmitting(false);
        return;
      }

      saveRecentOrder({
        orderNumber: data.orderNumber,
        accessToken: data.accessToken,
        buyerName: data.order?.customer?.buyerName ?? parsed.data.buyerName,
        totalPrice: data.order?.totalPrice ?? totalPrice,
        orderStatus: data.order?.orderStatus ?? "Pending",
        paymentStatus: data.order?.paymentStatus ?? "Pending",
        createdAt: data.order?.createdAt ?? new Date().toISOString(),
        updatedAt: data.order?.updatedAt ?? new Date().toISOString(),
      });

      clearCart();
      router.push(
        `/pesanan/${encodeURIComponent(data.orderNumber)}?t=${encodeURIComponent(
          data.accessToken
        )}`
      );
    } catch {
      setServerError("Koneksi terganggu. Data Anda tetap aman, silakan coba lagi.");
      setSubmitting(false);
    }
  }

  const activeErrorEntries = (
    [
      ["buyerName", "Nama pemesan", fieldErrors.buyerName],
      ["recipientName", "Nama penerima", fieldErrors.recipientName],
      ["whatsapp", "Nomor WhatsApp", fieldErrors.whatsapp],
      ["address", "Alamat pengiriman", fieldErrors.address],
      ["deliveryDate", "Tanggal kirim/ambil", fieldErrors.deliveryDate],
      ["notes", "Catatan tambahan", fieldErrors.notes],
    ] as Array<[FieldName, string, string | undefined]>
  ).filter((entry): entry is [FieldName, string, string] => Boolean(entry[2]));

  if (!hydrated || authLoading) {
    return (
      <div className="mx-auto max-w-[800px] px-4 py-8 md:px-6">
        <div className="h-7 w-40 animate-pulse rounded-[var(--radius-control)] bg-ink-4" />
        <div className="mt-6 h-64 animate-pulse rounded-[var(--radius-container)] bg-ink-2" />
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <PhotoNotice
        title="Keranjang masih kosong"
        description="Tambahkan kado dulu, lalu isi data pengirimannya di sini."
        imageSrc="/images/paketgift/wadahgift/trunk-vintage-pink.jpg"
        primary={{ href: "/custom-gift", label: "Rangkai kado" }}
        secondary={{ href: "/katalog", label: "Lihat katalog" }}
      />
    );
  }

  if (!profile) {
    return (
      <PhotoNotice
        title="Masuk untuk checkout"
        description="Nota dan status pesanan disimpan di akun Anda. Isi keranjang tidak akan hilang."
        imageSrc="/images/paketgift/wadahgift/tote-frosted-olive-ribbon.jpg"
        primary={{ href: "/login?next=/checkout", label: "Masuk" }}
        secondary={{ href: "/daftar?next=/checkout", label: "Buat akun" }}
        tertiary={{ href: "/keranjang", label: "Kembali ke keranjang" }}
      />
    );
  }

  return (
    <div className="mx-auto max-w-[920px] px-4 py-8 md:px-6">
      <h1 className="font-display text-[30px] font-medium leading-[1.2] tracking-[-0.02em] text-ink-12 md:text-[40px]">
        Data pengiriman
      </h1>
      <p className="mt-1.5 break-words text-[length:var(--text-body)] text-ink-11">
        Masuk sebagai {profile.email}
      </p>

      <div className="mt-6 grid grid-cols-1 gap-8 md:grid-cols-12">
        <form
          onSubmit={handleSubmit}
          noValidate
          className="surface-panel space-y-5 rounded-[var(--radius-feature)] bg-[var(--panel)] p-5 shadow-[var(--shadow-panel)] md:col-span-7 md:p-6"
        >
          {submittedWithErrors && activeErrorEntries.length > 0 ? (
            <div
              ref={errorSummaryRef}
              tabIndex={-1}
              role="alert"
              aria-labelledby="checkout-error-summary-title"
              className="rounded-[var(--radius-control)] bg-[var(--red-3)] p-3.5 text-[length:var(--text-body)] text-[var(--red-11)] focus:outline-none focus:ring-2 focus:ring-[var(--red-9)]"
            >
              <p id="checkout-error-summary-title">
                Mohon periksa kembali {activeErrorEntries.length} data yang perlu dilengkapi:
              </p>
              <ul className="mt-1.5 space-y-1.5 text-[length:var(--text-meta)]">
                {activeErrorEntries.map(([field, label, message]) => (
                  <li key={field} className="flex items-start gap-2">
                    <span aria-hidden="true" className="shrink-0">
                      •
                    </span>
                    <button
                      type="button"
                      onClick={() => document.getElementById(`field-${field}`)?.focus()}
                      className="text-left underline underline-offset-2 hover:text-ink-12"
                    >
                      {label}: {message}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {serverError ? (
            <div
              role="alert"
              className="rounded-[var(--radius-control)] bg-[var(--red-3)] p-3.5 text-[length:var(--text-body)] text-[var(--red-11)]"
            >
              <p>{serverError}</p>
            </div>
          ) : null}

          {/* 1. Nama pemesan */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="field-buyerName" className="text-[length:var(--text-body)] font-medium text-ink-12">
              Nama pemesan
            </label>
            <input
              id="field-buyerName"
              type="text"
              autoComplete="name"
              required
              aria-required="true"
              aria-invalid={Boolean(fieldErrors.buyerName)}
              aria-describedby={fieldErrors.buyerName ? "err-buyerName" : undefined}
              readOnly={submitting}
              value={buyerName}
              onChange={(e) => setBuyerName(e.target.value)}
              onBlur={() => validateSingleField("buyerName")}
              placeholder="Contoh: Nadia Putri"
              className={`h-[var(--control-h)] rounded-[var(--radius-control)] border-0 bg-ink-3 px-3 text-[length:var(--text-field)] text-ink-12 placeholder:text-ink-10 focus:bg-ink-4 focus:outline-none ${
                fieldErrors.buyerName ? "shadow-[0_0_0_1px_var(--red-11)]" : ""
              }`}
            />

            {fieldErrors.buyerName ? (
              <p id="err-buyerName" role="alert" className="text-[length:var(--text-meta)] text-[var(--red-11)]">
                {fieldErrors.buyerName}
              </p>
            ) : null}
          </div>

          {/* 2. Nama penerima (opsional) */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="field-recipientName" className="text-[length:var(--text-body)] font-medium text-ink-12">
              Nama penerima kado <span className="font-normal text-ink-10">(opsional)</span>
            </label>
            <input
              id="field-recipientName"
              type="text"

              readOnly={submitting}
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
              placeholder="Kosongkan jika untuk diri sendiri"
              className="h-[var(--control-h)] rounded-[var(--radius-control)] border-0 bg-ink-3 px-3 text-[length:var(--text-field)] text-ink-12 placeholder:text-ink-10 focus:bg-ink-4 focus:outline-none"
            />

          </div>

          {/* 3. Nomor WhatsApp */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="field-whatsapp" className="text-[length:var(--text-body)] font-medium text-ink-12">
              Nomor WhatsApp
            </label>
            <input
              id="field-whatsapp"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              required
              aria-required="true"
              aria-invalid={Boolean(fieldErrors.whatsapp)}
              aria-describedby={
                fieldErrors.whatsapp ? "hint-whatsapp err-whatsapp" : "hint-whatsapp"
              }
              readOnly={submitting}
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              onBlur={() => validateSingleField("whatsapp")}
              placeholder="Contoh: 081234567890"
              className={`h-[var(--control-h)] rounded-[var(--radius-control)] border-0 bg-ink-3 px-3 text-[length:var(--text-field)] text-ink-12 placeholder:text-ink-10 focus:bg-ink-4 focus:outline-none ${
                fieldErrors.whatsapp ? "shadow-[0_0_0_1px_var(--red-11)]" : ""
              }`}
            />
            <p id="hint-whatsapp" className="text-[length:var(--text-meta)] text-ink-11">
              Nomor rekening dan kabar pengiriman dikirim ke sini.
            </p>
            {fieldErrors.whatsapp ? (
              <p id="err-whatsapp" role="alert" className="text-[length:var(--text-meta)] text-[var(--red-11)]">
                {fieldErrors.whatsapp}
              </p>
            ) : null}
          </div>

          {/* 4. Metode penerimaan */}
          <div className="flex flex-col gap-1.5">
            <span className="text-[length:var(--text-body)] font-medium text-ink-12">
              Cara terima
            </span>
            <div className="pt-0.5">
              <SegmentedToggle
                ariaLabel="Cara terima pesanan"
                value={deliveryMethod}
                onChange={(val) => {
                  setDeliveryMethod(val);
                  if (val === "pickup") {
                    setFieldErrors((prev) => ({ ...prev, address: undefined }));
                  }
                }}
                options={[
                  { value: "delivery", label: "Diantar ke alamat" },
                  { value: "pickup", label: "Ambil di toko" },
                ]}
              />
            </div>
            <p className="text-[length:var(--text-meta)] text-ink-11">
              {deliveryMethod === "delivery"
                ? "Ongkir dikonfirmasi admin lewat WhatsApp."
                : "Tanpa ongkir. Alamat toko dikirim lewat WhatsApp."}
            </p>
          </div>

          {/* 5. Alamat pengiriman (conditional) */}
          <AnimatePresence initial={false}>
            {deliveryMethod === "delivery" ? (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                className="overflow-hidden"
              >
                <div className="flex flex-col gap-1.5 pt-0.5">
                  <label htmlFor="field-address" className="text-[length:var(--text-body)] font-medium text-ink-12">
                    Alamat pengiriman
                  </label>
                  <textarea
                    id="field-address"
                    rows={3}
                    required
                    aria-required="true"
                    aria-invalid={Boolean(fieldErrors.address)}
                    aria-describedby={fieldErrors.address ? "err-address" : undefined}
                    readOnly={submitting}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    onBlur={() => validateSingleField("address")}
                    placeholder="Jalan, nomor rumah, kecamatan, kota, dan patokan"
                    className={`min-h-21 rounded-[var(--radius-control)] border-0 bg-ink-3 px-3 py-2 text-[length:var(--text-field)] text-ink-12 placeholder:text-ink-10 focus:bg-ink-4 focus:outline-none [overflow-wrap:break-word] ${
                      fieldErrors.address ? "shadow-[0_0_0_1px_var(--red-11)]" : ""
                    }`}
                  />

                  {fieldErrors.address ? (
                    <p id="err-address" role="alert" className="text-[length:var(--text-meta)] text-[var(--red-11)]">
                      {fieldErrors.address}
                    </p>
                  ) : null}
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>

          {/* 6. Tanggal & slot waktu kirim/ambil */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="field-deliveryDate" className="text-[length:var(--text-body)] font-medium text-ink-12">
              {deliveryMethod === "delivery"
                ? "Tanggal kirim"
                : "Tanggal ambil"}
            </label>
            <input
              id="field-deliveryDate"
              type="date"
              min={minDate}
              max={maxDate}
              required
              aria-required="true"
              aria-invalid={Boolean(fieldErrors.deliveryDate || dateAvailability?.isFull)}
              aria-describedby={
                fieldErrors.deliveryDate
                  ? "hint-deliveryDate err-deliveryDate"
                  : "hint-deliveryDate"
              }
              readOnly={submitting}
              value={deliveryDate}
              onChange={(e) => setDeliveryDate(e.target.value)}
              onBlur={() => validateSingleField("deliveryDate")}
              className={`tabular-nums h-[var(--control-h)] rounded-[var(--radius-control)] border-0 bg-ink-3 px-3 text-[length:var(--text-field)] text-ink-12 focus:bg-ink-4 focus:outline-none ${
                fieldErrors.deliveryDate || dateAvailability?.isFull
                  ? "shadow-[0_0_0_1px_var(--red-11)]"
                  : ""
              }`}
            />
            <div id="hint-deliveryDate" className="space-y-1 text-[length:var(--text-meta)]">
              <p className="text-ink-11">
                Bisa dipilih {MAKE_TO_ORDER_LEAD_DAYS} sampai {MAX_ORDER_ADVANCE_DAYS} hari dari sekarang.
                {deliveryMethod === "delivery"
                  ? " Ini tanggal kirim, bukan tanggal tiba. Perkiraan tiba muncul di nota setelah paket dikirim."
                  : ""}
              </p>
              {checkingDate ? (
                <p className="text-ink-10">Mengecek ketersediaan…</p>
              ) : dateAvailability && !dateAvailability.outOfRange ? (
                dateAvailability.isFull ? (
                  <p role="alert" className="font-medium text-[var(--red-11)]">
                    Tanggal ini sudah penuh. Pilih tanggal lain.
                  </p>
                ) : dateAvailability.remaining <= 3 ? (
                  <p className="tabular-nums font-medium text-[var(--amber-11)]">
                    Tinggal {dateAvailability.remaining} slot di tanggal ini.
                  </p>
                ) : null
              ) : null}
            </div>
            {fieldErrors.deliveryDate ? (
              <p id="err-deliveryDate" role="alert" className="text-[length:var(--text-meta)] text-[var(--red-11)]">
                {fieldErrors.deliveryDate}
              </p>
            ) : null}
          </div>

          {/* 6b. Slot Waktu Pengiriman / Pengambilan */}
          <div className="flex flex-col gap-1.5">
            <span className="text-[length:var(--text-body)] font-medium text-ink-12">
              {deliveryMethod === "delivery"
                ? "Jam kirim"
                : "Jam ambil"}
            </span>
            <div className="pt-0.5">
              <SegmentedToggle
                ariaLabel="Sesi jam pengiriman atau pengambilan"
                value={deliveryTimeSlot}
                onChange={setDeliveryTimeSlot}
                options={DELIVERY_TIME_SLOTS.map((slot) => ({
                  value: slot,
                  label: DELIVERY_TIME_SLOT_META[slot].shortLabel,
                }))}
              />
            </div>

          </div>

          {/* 6c. Tanggal acara (opsional) */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="field-neededBy" className="text-[length:var(--text-body)] font-medium text-ink-12">
              Dibutuhkan paling lambat <span className="font-normal text-ink-10">(opsional)</span>
            </label>
            <input
              id="field-neededBy"
              type="date"
              readOnly={submitting}
              value={neededBy}
              onChange={(e) => setNeededBy(e.target.value)}
              aria-describedby="hint-neededBy"
              className="tabular-nums h-[var(--control-h)] rounded-[var(--radius-control)] border-0 bg-ink-3 px-3 text-[length:var(--text-field)] text-ink-12 focus:bg-ink-4 focus:outline-none"
            />
            <p
              id="hint-neededBy"
              aria-live="polite"
              className={`text-[length:var(--text-meta)] ${
                neededByTooLate ? "font-medium text-[var(--amber-11)]" : "text-ink-11"
              }`}
            >
              {neededByTooLate
                ? `Kado baru ${deliveryMethod === "delivery" ? "dikirim" : "bisa diambil"} ${formatDateId(deliveryDate)}, jadi bisa terlambat. ${
                    deliveryDate > minDate
                      ? `Pilih tanggal ${deliveryMethod === "delivery" ? "kirim" : "ambil"} yang lebih awal.`
                      : "Ini sudah tanggal paling cepat."
                  }`
                : "Isi kalau kadonya untuk tanggal tertentu, misalnya ulang tahun."}
            </p>
          </div>

          {/* 7. Catatan tambahan (opsional) */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="field-notes" className="text-[length:var(--text-body)] font-medium text-ink-12">
                Catatan <span className="font-normal text-ink-10">(opsional)</span>
              </label>
              <span className="tabular-nums text-[length:var(--text-meta)] text-ink-10">
                {notes.length}/300
              </span>
            </div>
            <textarea
              id="field-notes"
              rows={2}
              maxLength={300}

              readOnly={submitting}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: titip di resepsionis, jangan sebut nama pengirim"
              className="min-h-18 rounded-[var(--radius-control)] border-0 bg-ink-3 px-3 py-2 text-[length:var(--text-field)] text-ink-12 placeholder:text-ink-10 focus:bg-ink-4 focus:outline-none [overflow-wrap:break-word]"
            />

          </div>

          <div className="space-y-2 pt-1">
            <button
              type="submit"
              disabled={submitting || Boolean(dateAvailability?.isFull && !dateAvailability.outOfRange)}
              className="inline-flex h-[var(--control-h)] w-full items-center justify-center rounded-[var(--radius-control)] bg-[var(--fg-rose)] px-4 text-[length:var(--text-body)] font-medium text-[var(--fg-rose-fg)] shadow-[var(--fg-cta-shadow)] transition-colors duration-[var(--dur-hover)] hover:bg-[var(--fg-rose-hover)] active:scale-[0.97] disabled:opacity-60"
            >
              {submitting ? "Menyimpan pesanan…" : "Buat pesanan"}
            </button>
            <p className="text-center text-[length:var(--text-meta)] text-ink-11">
              Belum ada pembayaran di langkah ini. Stok ditahan {PAYMENT_EXPIRY_HOURS} jam untuk Anda.
            </p>
          </div>
        </form>

        {/* Order Summary Column */}
        <aside className="md:col-span-5">
          <div className="surface-raised sticky top-20 rounded-[var(--radius-feature)] bg-[var(--raised)] p-5 shadow-[var(--shadow-card)]">
            <h2 className="text-[length:var(--text-title)] font-semibold text-ink-12">
              Pesanan Anda
            </h2>

            <ul className="mt-4 divide-y-[0.5px] divide-[var(--line)]">
              {items.map((item) => (
                <li key={item.cartItemId} className="py-2.5 text-[length:var(--text-body)]">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-ink-12">
                      {item.name} ({item.quantity}x)
                    </span>
                    <span className="tabular-nums shrink-0 text-ink-12">
                      {formatRupiah(item.unitPrice * item.quantity)}
                    </span>
                  </div>
                  {item.type === "custom_gift" ? (
                    <p className="mt-0.5 text-[length:var(--text-meta)] text-ink-11">
                      {item.customization.selectedColor.name} ·{" "}
                      {item.customization.components.map((c) => c.name).join(", ")}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>

            <dl className="hairline-t mt-3 pt-3 text-[length:var(--text-body)]">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-ink-11">Ongkir</dt>
                <dd className="text-right text-ink-11">
                  {deliveryMethod === "pickup" ? "Gratis" : "Menyusul lewat WhatsApp"}
                </dd>
              </div>
            </dl>

            <div className="hairline-t mt-3 flex items-baseline justify-between pt-3">
              <span className="text-[length:var(--text-body)] font-medium text-ink-11">
                {deliveryMethod === "pickup" ? "Total" : "Subtotal"}
              </span>
              <span className="tabular-nums text-[length:var(--text-figure)] font-semibold leading-[var(--leading-figure)] text-ink-12">
                {formatRupiah(totalPrice)}
              </span>
            </div>


          </div>
        </aside>
      </div>
    </div>
  );
}
