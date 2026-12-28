"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";


import ChatOutlinedIcon from "@mui/icons-material/ChatOutlined";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import CloudUploadOutlinedIcon from "@mui/icons-material/CloudUploadOutlined";

import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import { useAuth } from "@/components/auth/auth-provider";
import { CopyPill } from "@/components/ui/copy-pill";
import { ModalSheet } from "@/components/ui/modal-sheet";
import { PillBadge } from "@/components/ui/pill-badge";

import { useToast } from "@/components/ui/toast";
import { PAYMENT_STATUS_META } from "@/lib/constants";
import {
  formatDateId,
  formatDateRangeId,
  formatDateTimeId,
  formatRupiah,
  formatTimeSlotLabel,
} from "@/lib/format";
import { saveRecentOrder } from "@/lib/order-tracking";
import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_SIZE_BYTES } from "@/lib/validators";
import type { Order, PaymentProof, PublicPaymentLog } from "@/types/domain";

interface OrderLookupResponse {
  order: Omit<Order, "accessToken" | "idempotencyKey">;
  paymentLogs?: PublicPaymentLog[];
  whatsappUrl: string;
  whatsappMessage: string;
}

type StepState = "done" | "active" | "upcoming" | "error" | "muted";

interface TrackingStep {
  id: string;
  title: string;
  subtitle: string;
  state: StepState;
}

const CANCEL_REASON_PRESETS = [
  "Salah pilih jadwal atau alamat pengiriman",
  "Ingin ubah isi rangkaian kado custom",
  "Pesanan tercatat ganda",
  "Berubah pikiran",
];

/** Paket sudah diserahkan ke kurir, tetapi pesanan belum selesai. */
function isInTransit(order: OrderLookupResponse["order"]): boolean {
  return (
    Boolean(order.shipment) &&
    order.paymentStatus === "Paid" &&
    order.orderStatus !== "Completed" &&
    order.orderStatus !== "Cancelled"
  );
}

function buildTrackingSteps(
  order: OrderLookupResponse["order"]
): TrackingStep[] {
  const isCancelled = order.orderStatus === "Cancelled";
  const isRejected = order.paymentStatus === "Rejected";
  const isRefunded = order.paymentStatus === "Refunded";
  const isPaid = order.paymentStatus === "Paid";
  const isStopped = isCancelled || isRejected || isRefunded;

  const paymentStep: TrackingStep = isPaid
    ? {
        id: "payment",
        title: "Pembayaran diterima",
        subtitle: order.verifiedAt ? formatDateTimeId(order.verifiedAt) : "",
        state: "done",
      }
    : isRejected
      ? {
          id: "payment",
          title: "Pembayaran ditolak",
          subtitle: "Bukti pembayaran belum sesuai.",
          state: "error",
        }
      : isRefunded
        ? {
            id: "payment",
            title: "Dana dikembalikan",
            subtitle: order.verifiedAt
              ? formatDateTimeId(order.verifiedAt)
              : "",
            state: "muted",
          }
        : isCancelled
          ? {
              id: "payment",
              title: "Pembayaran dibatalkan",
              subtitle: "",
              state: "muted",
            }
          : order.paymentProof
            ? {
                id: "payment",
                title: "Bukti transfer sedang dicek",
                subtitle: "",
                state: "active",
              }
            : {
                id: "payment",
                title: "Menunggu pembayaran",
                subtitle: "",
                state: "active",
              };

  const inTransit = isInTransit(order);

  const processingState: StepState = isStopped
    ? "muted"
    : inTransit
      ? "done"
    : order.orderStatus === "Processing"
      ? "active"
      : order.orderStatus === "Ready" || order.orderStatus === "Completed"
        ? "done"
        : "upcoming";

  const readyState: StepState = isStopped
    ? "muted"
    : inTransit || order.orderStatus === "Ready"
      ? "active"
      : order.orderStatus === "Completed"
        ? "done"
        : "upcoming";

  const completedState: StepState = isStopped
    ? "muted"
    : order.orderStatus === "Completed"
      ? "done"
      : "upcoming";

  const slotSuffix = order.customer.deliveryTimeSlot
    ? ` · ${formatTimeSlotLabel(order.customer.deliveryTimeSlot)}`
    : "";

  return [
    {
      id: "created",
      title: "Pesanan dibuat",
      subtitle: formatDateTimeId(order.createdAt),
      state: "done",
    },
    paymentStep,
    {
      id: "processing",
      title: "Kado dirangkai",
      subtitle: "",
      state: processingState,
    },
    {
      id: "ready",
      title:
        order.customer.deliveryMethod === "pickup"
          ? "Siap diambil"
          : inTransit
            ? "Dalam pengiriman"
            : "Siap dikirim",
      subtitle:
        readyState === "done" || isStopped || inTransit
          ? ""
          : `${formatDateId(order.customer.deliveryDate)}${slotSuffix}`,
      state: readyState,
    },
    {
      id: "completed",
      title: isCancelled ? "Pesanan dibatalkan" : "Pesanan selesai",
      subtitle: "",
      state: isCancelled ? "error" : completedState,
    },
  ];
}

export default function OrderConfirmationPage() {
  const params = useParams<{ orderNumber: string }>();
  const searchParams = useSearchParams();
  const orderNumber = params.orderNumber;
  const token = searchParams.get("t") || "";

  const { profile, loading: authLoading, authFetch } = useAuth();
  const { showToast } = useToast();

  const [data, setData] = useState<OrderLookupResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [trackingShareUrl, setTrackingShareUrl] = useState("");

  // Payment proof upload state
  const [senderName, setSenderName] = useState("");
  const [uploadingProof, setUploadingProof] = useState(false);
  const [proofError, setProofError] = useState<string | null>(null);

  // Self-cancel modal state
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setTrackingShareUrl(window.location.href);
    }
  }, [orderNumber, token]);

  const fetchOrder = useCallback(
    async (mode: "initial" | "manual" | "poll") => {
      if (mode === "initial") setLoading(true);
      if (mode === "manual") setRefreshing(true);

      try {
        const queryStr = token ? `?t=${encodeURIComponent(token)}` : "";
        const res = await authFetch(
          `/api/orders/${encodeURIComponent(orderNumber)}${queryStr}`,
          { cache: "no-store" }
        );
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json.error || "Gagal memuat detail pesanan.");
        }

        const typed = json as OrderLookupResponse;
        setData(typed);
        setError(null);
        setLastCheckedAt(new Date().toISOString());

        setSenderName((prev) =>
          prev || typed.order.paymentProof?.senderName || typed.order.customer.buyerName
        );

        if (token) {
          saveRecentOrder({
            orderNumber: typed.order.orderNumber,
            accessToken: token,
            buyerName: typed.order.customer.buyerName,
            totalPrice: typed.order.totalPrice,
            orderStatus: typed.order.orderStatus,
            paymentStatus: typed.order.paymentStatus,
            createdAt: typed.order.createdAt,
            updatedAt: typed.order.updatedAt,
          });
        }
      } catch (err: unknown) {
        if (mode !== "poll") {
          setError(
            err instanceof Error ? err.message : "Gagal memuat detail pesanan."
          );
        }
      } finally {
        if (mode === "initial") setLoading(false);
        if (mode === "manual") setRefreshing(false);
      }
    },
    [orderNumber, token, authFetch]
  );

  useEffect(() => {
    if (authLoading) return;
    void fetchOrder("initial");
  }, [authLoading, fetchOrder]);

  // Gentle background polling while payment/order is still active
  const currentPaymentStatus = data?.order.paymentStatus;
  const currentOrderStatus = data?.order.orderStatus;
  useEffect(() => {
    if (!currentOrderStatus || !currentPaymentStatus) return;
    const isTerminal =
      currentOrderStatus === "Completed" ||
      currentOrderStatus === "Cancelled" ||
      currentPaymentStatus === "Refunded";
    if (isTerminal) return;

    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchOrder("poll");
      }
    }, 30000);

    return () => window.clearInterval(timer);
  }, [currentOrderStatus, currentPaymentStatus, fetchOrder]);

  async function handleUploadProof(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !data) return;

    if (
      !ALLOWED_IMAGE_TYPES.includes(
        file.type as (typeof ALLOWED_IMAGE_TYPES)[number]
      )
    ) {
      setProofError("Format gambar harus JPG, PNG, atau WebP.");
      return;
    }
    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      setProofError("Ukuran gambar maksimal 2 MB.");
      return;
    }

    setUploadingProof(true);
    setProofError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      if (senderName.trim()) {
        fd.append("senderName", senderName.trim());
      }

      const res = await authFetch(
        `/api/orders/${encodeURIComponent(data.order.orderNumber)}/payment-proof`,
        {
          method: "POST",
          body: fd,
        }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.paymentProof) {
        throw new Error(json.error || "Gagal mengunggah bukti transfer.");
      }

      const uploadedProof = json.paymentProof as PaymentProof;
      setData((prev) =>
        prev
          ? {
              ...prev,
              order: {
                ...prev.order,
                paymentProof: uploadedProof,
              },
            }
          : null
      );
      showToast(
        "Bukti transfer terkirim! Admin akan segera memverifikasi pembayaran Anda.",
        "green"
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Gagal mengunggah bukti transfer.";
      setProofError(msg);
      showToast(msg, "red");
    } finally {
      setUploadingProof(false);
    }
  }

  async function handleSelfCancel() {
    if (!data) return;
    setCancelling(true);
    try {
      const res = await authFetch(
        `/api/orders/${encodeURIComponent(data.order.orderNumber)}/cancel`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: cancelReason.trim() }),
        }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || "Gagal membatalkan pesanan.");
      }

      setCancelModalOpen(false);
      setCancelReason("");
      showToast("Pesanan dibatalkan dan stok kado telah dikembalikan.", "neutral");
      await fetchOrder("manual");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal membatalkan pesanan.",
        "red"
      );
    } finally {
      setCancelling(false);
    }
  }

  if (loading || authLoading) {
    return (
      <div className="mx-auto max-w-[560px] px-4 py-10 md:px-6">
        <div className="h-96 animate-pulse rounded-[var(--radius-feature)] bg-ink-3" />
      </div>
    );
  }

  if (error || !data) {
    const loginNext = `/pesanan/${encodeURIComponent(orderNumber)}${
      token ? `?t=${encodeURIComponent(token)}` : ""
    }`;

    return (
      <div className="mx-auto max-w-[460px] px-4 py-12 md:px-6">
        <div className="surface-raised rounded-[var(--radius-container)] bg-[var(--raised)] p-8 text-center shadow-[var(--shadow-card)]">
          <p className="text-[length:var(--text-body)] font-medium text-ink-12">
            {error || "Pesanan tidak ditemukan."}
          </p>
          <p className="mt-1.5 text-[length:var(--text-body)] text-ink-11">
            {profile
              ? "Pesanan ini tidak ada di akun Anda, atau tautannya sudah tidak berlaku."
              : "Masuk dengan akun yang dipakai saat memesan."}
          </p>
          <div className="mt-5 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            {profile ? (
              <Link
                href="/akun"
                className="inline-flex h-[var(--control-h)] items-center justify-center gap-1.5 rounded-[var(--radius-control)] bg-[var(--fg-rose)] px-4 text-[length:var(--text-body)] font-medium text-[var(--fg-rose-fg)] shadow-[var(--fg-cta-shadow)] hover:bg-[var(--fg-rose-hover)]"
              >
                <span>Lihat pesanan saya</span>
              </Link>
            ) : (
              <Link
                href={`/login?next=${encodeURIComponent(loginNext)}`}
                className="inline-flex h-[var(--control-h)] items-center justify-center gap-1.5 rounded-[var(--radius-control)] bg-[var(--fg-rose)] px-4 text-[length:var(--text-body)] font-medium text-[var(--fg-rose-fg)] shadow-[var(--fg-cta-shadow)] hover:bg-[var(--fg-rose-hover)]"
              >
                <span>Masuk</span>
              </Link>
            )}
            <Link
              href="/"
              className="inline-flex h-[var(--control-h)] items-center justify-center rounded-[var(--radius-control)] bg-ink-2 px-4 text-[length:var(--text-field)] text-ink-12 shadow-[var(--shadow-button)] hover:bg-ink-3"
            >
              Kembali ke beranda
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const { order, paymentLogs = [], whatsappUrl, whatsappMessage } = data;

  const isDelivery = order.customer.deliveryMethod === "delivery";
  const shippingFeeValue =
    typeof order.shippingFee === "number" ? order.shippingFee : null;
  const grandTotal = order.totalPrice + (shippingFeeValue ?? 0);

  const canUploadProof =
    order.orderStatus !== "Cancelled" &&
    order.paymentStatus !== "Paid" &&
    order.paymentStatus !== "Refunded";

  const canSelfCancel =
    order.orderStatus === "Pending" &&
    order.paymentStatus === "Pending" &&
    Boolean(profile);

  const topBadge: {
    tone: "plum" | "amber" | "blue" | "green" | "red" | "neutral";
    text: string;
  } =
    order.orderStatus === "Cancelled"
      ? { tone: "red", text: "Pesanan dibatalkan" }
      : order.paymentStatus === "Rejected"
        ? { tone: "red", text: "Pembayaran ditolak" }
        : order.paymentStatus === "Refunded"
          ? { tone: "neutral", text: "Dana dikembalikan" }
          : order.orderStatus === "Completed"
            ? { tone: "green", text: "Pesanan selesai" }
            : isInTransit(order)
              ? { tone: "plum", text: "Dalam pengiriman" }
            : order.orderStatus === "Ready"
              ? {
                  tone: "plum",
                  text: isDelivery ? "Siap dikirim" : "Siap diambil",
                }
              : order.orderStatus === "Processing"
                ? { tone: "blue", text: "Sedang dirangkai" }
                : order.paymentStatus === "Paid"
                  ? { tone: "green", text: "Pembayaran lunas" }
                  : order.paymentProof
                    ? { tone: "blue", text: "Bukti sedang dicek" }
                    : { tone: "amber", text: "Menunggu pembayaran" };

  const statusGuidance =
    order.orderStatus === "Cancelled"
      ? "Pesanan ini sudah dibatalkan."
      : order.paymentStatus === "Rejected"
        ? canUploadProof
          ? "Bukti transfer belum sesuai. Unggah ulang atau tanyakan ke admin."
          : "Bukti transfer belum sesuai. Tanyakan ke admin."
        : order.paymentStatus === "Refunded"
          ? "Dana sudah dikembalikan."
          : order.orderStatus === "Completed"
            ? "Terima kasih sudah memesan di FairyGift."
            : isInTransit(order)
              ? "Paket sudah diserahkan ke kurir."
            : order.orderStatus === "Ready"
              ? isDelivery
                ? "Kado sudah jadi. Admin mengabari lewat WhatsApp saat kurir menjemput."
                : "Kado sudah jadi. Tunjukkan nomor pesanan ini saat mengambil."
              : order.paymentStatus === "Paid"
                ? "Pembayaran diterima. Kado dirangkai sesuai jadwal."
                : order.paymentProof
                  ? "Admin sedang mengecek bukti transfer Anda."
                  : "Minta nomor rekening lewat WhatsApp, transfer, lalu unggah buktinya di bawah.";

  const cancelledByLabel =
    order.cancelledBy === "system"
      ? "Dibatalkan otomatis oleh sistem"
      : order.cancelledBy === "customer"
        ? "Dibatalkan oleh Anda"
        : order.cancelledBy === "admin"
          ? "Dibatalkan oleh admin"
          : "Pesanan dibatalkan";

  const trackingSteps = buildTrackingSteps(order);

  return (
    <div className="mx-auto max-w-[560px] px-4 py-8 md:px-6 md:py-12">
      <div className="surface-raised rounded-[var(--radius-feature)] bg-[var(--raised)] p-5 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <PillBadge tone={topBadge.tone} size="md">
            {topBadge.text}
          </PillBadge>

          <button
            type="button"
            onClick={() => void fetchOrder("manual")}
            disabled={refreshing}
            className="touch-target inline-flex h-[var(--control-h-pill)] items-center gap-1.5 rounded-full bg-ink-2 px-3 text-[length:var(--text-meta)] font-medium text-ink-12 shadow-[var(--shadow-button)] transition-colors hover:bg-ink-3 active:scale-[0.97] disabled:opacity-60"
          >
            <RefreshRoundedIcon
              style={{ fontSize: 15 }}
              className={
                refreshing
                  ? "animate-spin text-[var(--fg-rose-text)]"
                  : "text-ink-10"
              }
              aria-hidden="true"
            />
            <span>{refreshing ? "Memperbarui…" : "Perbarui status"}</span>
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="tabular-nums font-mono text-[length:var(--text-section)] font-semibold leading-[var(--leading-section)] text-ink-12">
              {order.orderNumber}
            </h1>
            {lastCheckedAt ? (
              <p className="mt-0.5 tabular-nums text-[length:var(--text-meta)] text-ink-10">
                Terakhir dicek {formatDateTimeId(lastCheckedAt)}
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <CopyPill
              text={order.orderNumber}
              label="Nomor"
              copiedLabel="Disalin"
              ariaLabel="Salin nomor pesanan"
            />
            {trackingShareUrl ? (
              <CopyPill
                text={trackingShareUrl}
                label="Tautan"
                copiedLabel="Disalin"
                ariaLabel="Salin tautan pantau status pesanan"
              />
            ) : null}
          </div>
        </div>

        {/* Batas Waktu Pembayaran (24 jam) */}
        {order.orderStatus === "Pending" &&
        order.paymentStatus === "Pending" &&
        order.paymentExpiresAt ? (
          <p className="mt-4 rounded-[var(--radius-control)] bg-[var(--amber-3)] px-3.5 py-2.5 text-[length:var(--text-body)] text-[var(--amber-11)]">
            Bayar sebelum{" "}
            <span className="font-semibold">{formatDateTimeId(order.paymentExpiresAt)}</span>, atau pesanan batal otomatis.
          </p>
        ) : null}

        {/* Alasan Pembatalan */}
        {order.orderStatus === "Cancelled" ? (
          <div className="mt-4 rounded-[var(--radius-container)] bg-[var(--red-3)] px-3.5 py-3 text-[length:var(--text-meta)] leading-relaxed text-[var(--red-11)]">
            <p className="font-semibold">
              {cancelledByLabel}
              {order.cancelledAt ? ` · ${formatDateTimeId(order.cancelledAt)}` : ""}
            </p>
            {order.cancelReason ? (
              <p className="mt-0.5">{order.cancelReason}</p>
            ) : null}
          </div>
        ) : null}

        {/* Langkah berikutnya */}
        <p className="mt-4 text-[length:var(--text-body)] leading-[var(--leading-body)] text-ink-11">
          {statusGuidance}
        </p>
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-flex h-[var(--control-h)] w-full items-center justify-center gap-2 rounded-[var(--radius-control)] bg-[var(--fg-rose)] px-4 text-[length:var(--text-body)] font-medium text-[var(--fg-rose-fg)] shadow-[var(--fg-cta-shadow)] transition-colors duration-[var(--dur-hover)] hover:bg-[var(--fg-rose-hover)] active:scale-[0.97]"
        >
          <ChatOutlinedIcon style={{ fontSize: 17 }} aria-hidden="true" />
          <span>
            {order.paymentStatus === "Pending" && order.orderStatus !== "Cancelled"
              ? "Konfirmasi lewat WhatsApp"
              : "Chat admin di WhatsApp"}
          </span>
        </a>

        {/* Ringkasan Tersimpan */}
        <div className="hairline-t mt-6 divide-y-[0.5px] divide-[var(--line)]">
          <div className="flex items-center justify-between gap-3 py-2.5 text-[length:var(--text-body)]">
            <span className="text-ink-11">Pemesan</span>
            <span className="text-ink-12">{order.customer.buyerName}</span>
          </div>

          <div className="flex items-start justify-between gap-6 py-2.5 text-[length:var(--text-body)]">
            <span className="text-ink-11">Jadwal</span>
            <span className="tabular-nums text-right text-ink-12">
              {isDelivery ? "Dikirim" : "Ambil di toko"} ·{" "}
              {formatDateId(order.customer.deliveryDate)}
              {order.customer.deliveryTimeSlot
                ? ` · ${formatTimeSlotLabel(order.customer.deliveryTimeSlot)}`
                : ""}
            </span>
          </div>

          {order.customer.neededBy ? (
            <div className="flex items-start justify-between gap-6 py-2.5 text-[length:var(--text-body)]">
              <span className="text-ink-11">Dibutuhkan paling lambat</span>
              <span className="tabular-nums text-right text-ink-12">
                {formatDateId(order.customer.neededBy)}
              </span>
            </div>
          ) : null}

          <div className="py-3 text-[length:var(--text-body)]">
            <ul className="space-y-1.5">
              {order.items.map((item, idx) => (
                <li key={idx} className="text-ink-12">
                  <div className="flex items-start justify-between gap-2">
                    <span>
                      {item.name} ({item.quantity}x)
                    </span>
                    <span className="tabular-nums shrink-0">
                      {formatRupiah(item.subtotal)}
                    </span>
                  </div>
                  {item.type === "custom_gift" ? (
                    <p className="mt-0.5 break-words text-[length:var(--text-meta)] text-ink-11">
                      {item.customization.selectedColor.name}
                      {item.customization.selectedDesign
                        ? ` (${item.customization.selectedDesign})`
                        : ""}{" "}
                      · {item.customization.components.map((c) => c.name).join(", ")}
                      {item.customization.greetingMessage
                        ? ` · Kartu: "${item.customization.greetingMessage}"`
                        : ""}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>

          {/* Rincian Biaya Transparan */}
          <div className="space-y-2 pt-3 text-[length:var(--text-body)]">
            <div className="flex items-center justify-between gap-3">
              <span className="text-ink-11">Ongkir</span>
              <span className="tabular-nums text-ink-12">
                {!isDelivery
                  ? "Gratis"
                  : shippingFeeValue !== null
                    ? shippingFeeValue === 0
                      ? "Gratis"
                      : formatRupiah(shippingFeeValue)
                    : "Menyusul lewat WhatsApp"}
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-medium text-ink-12">
                {isDelivery && shippingFeeValue === null ? "Total sebelum ongkir" : "Total"}
              </span>
              <span className="tabular-nums text-[length:var(--text-section)] font-semibold text-ink-12">
                {formatRupiah(grandTotal)}
              </span>
            </div>
          </div>
        </div>

        {/* Pengiriman, terisi setelah admin memasukkan resi */}
        {order.shipment ? (
          <section aria-labelledby="shipment-heading" className="hairline-t mt-6 pt-5">
            <h2
              id="shipment-heading"
              className="text-[length:var(--text-body)] font-semibold text-ink-12"
            >
              Pengiriman
            </h2>
            <dl className="mt-3 space-y-2.5 text-[length:var(--text-body)]">
              <div className="flex items-start justify-between gap-6">
                <dt className="shrink-0 text-ink-11">Perkiraan tiba</dt>
                <dd className="tabular-nums text-right font-medium text-ink-12">
                  {formatDateRangeId(order.shipment.etaStart, order.shipment.etaEnd)}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-6">
                <dt className="shrink-0 text-ink-11">Kurir</dt>
                <dd className="min-w-0 break-words text-right text-ink-12">
                  {order.shipment.courier}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-6">
                <dt className="shrink-0 text-ink-11">Nomor resi</dt>
                <dd className="flex min-w-0 flex-wrap items-center justify-end gap-2">
                  <span className="min-w-0 break-all font-mono text-ink-12">
                    {order.shipment.trackingNumber}
                  </span>
                  <CopyPill text={order.shipment.trackingNumber} label="Salin" />
                </dd>
              </div>
            </dl>
          </section>
        ) : null}

        {/* Upload / Preview Bukti Transfer */}
        {(canUploadProof || order.paymentProof) ? (
          <section
            aria-labelledby="payment-proof-heading"
            className="hairline-t mt-6 pt-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2
                id="payment-proof-heading"
                className="text-[length:var(--text-body)] font-semibold text-ink-12"
              >
                Bukti transfer
              </h2>
              {order.paymentProof ? (
                <PillBadge
                  tone={order.paymentStatus === "Paid" ? "green" : "blue"}
                >
                  {order.paymentStatus === "Paid"
                    ? "Terverifikasi"
                    : "Sedang dicek"}
                </PillBadge>
              ) : null}
            </div>

            {order.paymentProof ? (
              <div className="mt-3 flex items-start gap-3">
                <a
                  href={order.paymentProof.imageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 overflow-hidden rounded-[8px] border-[0.5px] border-[var(--line)] bg-ink-3"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={order.paymentProof.imageUrl}
                    alt="Bukti transfer pelanggan"
                    className="size-16 object-cover"
                  />
                </a>
                <div className="min-w-0 flex-1 text-[length:var(--text-meta)]">
                  <p className="font-medium text-ink-12">
                    {order.paymentProof.senderName
                      ? `Pengirim: ${order.paymentProof.senderName}`
                      : "Bukti transfer terlampir"}
                  </p>
                  <p className="mt-0.5 tabular-nums text-ink-10">
                    Diunggah {formatDateTimeId(order.paymentProof.uploadedAt)}
                  </p>
                  <a
                    href={order.paymentProof.imageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-block font-medium text-[var(--fg-rose-text)] hover:underline"
                  >
                    Lihat gambar penuh
                  </a>
                </div>
              </div>
            ) : null}

            {canUploadProof ? (
              profile ? (
                <div className="mt-3 space-y-2.5">

                  <div>
                    <label
                      htmlFor="proof-sender-name"
                      className="block text-[length:var(--text-meta)] text-ink-11"
                    >
                      Nama pengirim{" "}
                      <span className="text-ink-10">(opsional)</span>
                    </label>
                    <input
                      id="proof-sender-name"
                      type="text"
                      value={senderName}
                      onChange={(e) => setSenderName(e.target.value)}
                      placeholder="Sesuai nama rekening atau e-wallet"
                      maxLength={80}
                      className="mt-1 h-[var(--control-h-compact)] w-full rounded-[var(--radius-control)] border-0 bg-ink-3 px-3 text-[length:var(--text-meta)] text-ink-12 placeholder:text-ink-10 focus:bg-ink-4 focus:outline-none"
                    />
                  </div>

                  {proofError ? (
                    <p
                      role="alert"
                      className="rounded-[var(--radius-control)] bg-[var(--red-3)] px-3 py-2 text-[length:var(--text-meta)] text-[var(--red-11)]"
                    >
                      {proofError}
                    </p>
                  ) : null}

                  <label className="touch-target inline-flex h-[var(--control-h)] w-full cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-control)] bg-[var(--raised)] px-3.5 text-[length:var(--text-field)] font-medium text-ink-12 shadow-[var(--shadow-button)] transition-colors hover:bg-ink-3">
                    <CloudUploadOutlinedIcon
                      style={{ fontSize: 18 }}
                      aria-hidden="true"
                    />
                    <span>
                      {uploadingProof
                        ? "Mengunggah bukti transfer…"
                        : order.paymentProof
                          ? "Ganti bukti"
                          : "Unggah bukti transfer"}
                    </span>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                      onChange={handleUploadProof}
                      disabled={uploadingProof}
                      className="sr-only"
                    />
                  </label>
                  <p className="text-[length:var(--text-meta)] text-ink-10">
                    JPG, PNG, atau WebP.
                  </p>
                </div>
              ) : (
                <p className="mt-2.5 text-[length:var(--text-meta)] text-ink-11">
                  <Link
                    href={`/login?next=${encodeURIComponent(
                      `/pesanan/${encodeURIComponent(order.orderNumber)}`
                    )}`}
                    className="font-medium text-[var(--fg-rose-text)] hover:underline"
                  >
                    Masuk
                  </Link>{" "}
                  untuk mengunggah bukti, atau kirim lewat WhatsApp.
                </p>
              )
            ) : null}
          </section>
        ) : null}

        {/* Tracking Alur Pembayaran & Pesanan */}
        <section
          aria-labelledby="tracking-timeline-heading"
          className="hairline-t mt-6 pt-5"
        >
          <h2
            id="tracking-timeline-heading"
            className="text-[length:var(--text-body)] font-semibold text-ink-12"
          >
            Status
          </h2>

          <ol className="mt-3.5 space-y-3.5">
            {trackingSteps.map((step, index) => {
              const isLast = index === trackingSteps.length - 1;
              return (
                <li key={step.id} className="relative flex gap-3">
                  {!isLast ? (
                    <span
                      aria-hidden="true"
                      className={`absolute left-[11px] top-6 bottom-[-14px] w-[1px] ${
                        step.state === "done"
                          ? "bg-[var(--green-9)]"
                          : "bg-[var(--line)]"
                      }`}
                    />
                  ) : null}

                  <span
                    aria-hidden="true"
                    className={`relative mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full ${
                      step.state === "done"
                        ? "bg-[var(--green-3)] text-[var(--green-11)]"
                        : step.state === "active"
                          ? "bg-[var(--fg-rose-soft)] text-[var(--fg-rose-text)] shadow-[0_0_0_1px_var(--fg-rose-border)]"
                          : step.state === "error"
                            ? "bg-[var(--red-3)] text-[var(--red-11)]"
                            : "bg-ink-3 text-ink-10"
                    }`}
                  >
                    {step.state === "done" ? (
                      <CheckRoundedIcon style={{ fontSize: 14 }} />
                    ) : step.state === "error" ? (
                      <CloseRoundedIcon style={{ fontSize: 14 }} />
                    ) : step.state === "active" ? (
                      <span className="size-2 rounded-full bg-[var(--fg-rose)]" />
                    ) : (
                      <span className="size-1.5 rounded-full bg-ink-8" />
                    )}
                  </span>

                  <div className="min-w-0 flex-1 pb-0.5">
                    <p
                      className={`text-[length:var(--text-body)] font-medium leading-snug ${
                        step.state === "upcoming" || step.state === "muted"
                          ? "text-ink-10"
                          : step.state === "error"
                            ? "text-[var(--red-11)]"
                            : "text-ink-12"
                      }`}
                    >
                      {step.title}
                    </p>
                    {step.subtitle ? (
                      <p className="mt-0.5 text-[length:var(--text-meta)] leading-relaxed text-ink-11">
                        {step.subtitle}
                      </p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        {/* Riwayat Verifikasi Pembayaran */}
        {paymentLogs.length > 0 ? (
          <section
            aria-labelledby="payment-logs-heading"
            className="hairline-t mt-6 pt-5"
          >
            <h2
              id="payment-logs-heading"
              className="text-[length:var(--text-body)] font-semibold text-ink-12"
            >
              Riwayat pembayaran
            </h2>
            <ul className="mt-2.5 divide-y-[0.5px] divide-[var(--line)]">
              {paymentLogs.map((log) => {
                const fromLabel =
                  PAYMENT_STATUS_META[log.fromStatus]?.label ?? log.fromStatus;
                const toMeta =
                  PAYMENT_STATUS_META[log.toStatus] ?? PAYMENT_STATUS_META.Pending;
                return (
                  <li key={log.id} className="py-2 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-[length:var(--text-meta)]">
                        <span className="text-ink-10">{fromLabel}</span>
                        <span aria-hidden="true" className="text-ink-10">
                          →
                        </span>
                        <PillBadge tone={toMeta.tone}>{toMeta.label}</PillBadge>
                      </div>
                      <span className="tabular-nums text-[length:var(--text-meta)] text-ink-10">
                        {formatDateTimeId(log.verifiedAt)}
                      </span>
                    </div>
                    {log.note ? (
                      <p className="mt-1 text-[length:var(--text-meta)] text-ink-11">
                        Catatan admin: {log.note}
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        {/* Secondary actions */}
        <div className="hairline-t mt-6 pt-5 flex flex-wrap items-center justify-between gap-2">
          <CopyPill
            text={whatsappMessage}
            label="Salin pesan WhatsApp"
            copiedLabel="Pesan disalin"
          />

          <div className="flex flex-wrap items-center gap-2">
            {canSelfCancel ? (
              <button
                type="button"
                onClick={() => setCancelModalOpen(true)}
                className="inline-flex h-[var(--control-h-compact)] items-center gap-1 rounded-[var(--radius-control)] bg-[var(--red-3)] px-3 text-[length:var(--text-meta)] font-medium text-[var(--red-11)] transition-colors hover:opacity-90"
              >
                <span>Batalkan pesanan</span>
              </button>
            ) : null}
            <Link
              href="/akun"
              className="inline-flex h-[var(--control-h-compact)] items-center rounded-[var(--radius-control)] bg-ink-2 px-3 text-[length:var(--text-meta)] text-ink-12 shadow-[var(--shadow-button)] hover:bg-ink-3"
            >
              Pesanan saya
            </Link>

          </div>
        </div>
      </div>

      {/* Modal Batalkan Pesanan Mandiri */}
      <ModalSheet
        open={cancelModalOpen}
        onClose={() => !cancelling && setCancelModalOpen(false)}
        title="Batalkan pesanan ini?"
        size="confirm"
        footer={
          <>
            <button
              type="button"
              disabled={cancelling}
              onClick={() => setCancelModalOpen(false)}
              className="inline-flex h-[var(--control-h)] items-center rounded-[var(--radius-control)] bg-[var(--raised)] px-4 text-[length:var(--text-body)] text-ink-12 shadow-[var(--shadow-button)]"
            >
              Kembali
            </button>
            <button
              type="button"
              disabled={cancelling}
              onClick={() => void handleSelfCancel()}
              className="inline-flex h-[var(--control-h)] items-center rounded-[var(--radius-control)] bg-[var(--red-9)] px-4 text-[length:var(--text-body)] font-medium text-[var(--red-contrast)] disabled:opacity-50"
            >
              {cancelling ? "Membatalkan…" : "Ya, batalkan pesanan"}
            </button>
          </>
        }
      >
        <div className="space-y-3.5">
          <p className="text-[length:var(--text-body)] leading-relaxed text-ink-11">
            Pesanan <strong className="font-mono text-ink-12">{order.orderNumber}</strong> akan dibatalkan.
          </p>

          <div>
            <p className="text-[length:var(--text-meta)] font-medium text-ink-12">
              Alasan pembatalan <span className="font-normal text-ink-10">(opsional)</span>
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {CANCEL_REASON_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setCancelReason(preset)}
                  className={`inline-flex h-[var(--control-h-inline)] items-center rounded-full border-[0.5px] px-2.5 text-[length:var(--text-meta)] transition-colors ${
                    cancelReason === preset
                      ? "border-[var(--fg-rose-border)] bg-[var(--fg-rose-soft)] text-[var(--fg-rose-text)]"
                      : "border-[var(--line)] bg-ink-2 text-ink-11 hover:bg-ink-3 hover:text-ink-12"
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <textarea
              rows={2}
              maxLength={250}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Atau tulis alasan lain…"
              aria-label="Alasan pembatalan pesanan"
              className="mt-2 min-h-16 w-full rounded-[var(--radius-control)] border-0 bg-ink-3 px-3 py-2 text-[length:var(--text-field)] text-ink-12 placeholder:text-ink-10 focus:bg-ink-4 focus:outline-none"
            />
          </div>
        </div>
      </ModalSheet>
    </div>
  );
}

