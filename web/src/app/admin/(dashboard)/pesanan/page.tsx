"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import ChatOutlinedIcon from "@mui/icons-material/ChatOutlined";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { useAdminAuth } from "@/components/admin/admin-auth-provider";
import { CopyPill } from "@/components/ui/copy-pill";
import { ModalSheet } from "@/components/ui/modal-sheet";
import { PillBadge } from "@/components/ui/pill-badge";
import { SegmentedToggle } from "@/components/ui/segmented-toggle";
import { StatusDot } from "@/components/ui/status-dot";
import { useToast } from "@/components/ui/toast";
import {
  DELIVERY_TIME_SLOT_META,
  ORDER_STATUS_LIST,
  ORDER_STATUS_META,
  PAYMENT_STATUS_LIST,
  PAYMENT_STATUS_META,
} from "@/lib/constants";
import {
  formatDateId,
  formatDateTimeId,
  formatRupiah,
  formatTimeSlotLabel,
  normalizeWhatsAppNumber,
} from "@/lib/format";
import { shipmentUpdateSchema } from "@/lib/validators";
import type {
  Order,
  OrderShipment,
  OrderStatus,
  PaymentLog,
  PaymentStatus,
} from "@/types/domain";

const PAGE_SIZE = 20;

const EMPTY_SHIPMENT = { courier: "", trackingNumber: "", etaStart: "", etaEnd: "" };

function toShipmentDraft(order: Order): typeof EMPTY_SHIPMENT {
  if (!order.shipment) return EMPTY_SHIPMENT;
  const { courier, trackingNumber, etaStart, etaEnd } = order.shipment;
  return { courier, trackingNumber, etaStart, etaEnd };
}

const SHIPMENT_FIELDS = [
  { key: "courier", label: "Kurir", type: "text", placeholder: "Contoh: JNE", maxLength: 40 },
  { key: "trackingNumber", label: "Nomor resi", type: "text", placeholder: "", maxLength: 60 },
  { key: "etaStart", label: "Tiba paling cepat", type: "date", placeholder: "", maxLength: undefined },
  { key: "etaEnd", label: "Tiba paling lambat", type: "date", placeholder: "", maxLength: undefined },
] as const;

function OrdersContent() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") || "";
  const initialOpenId = searchParams.get("open") || "";
  const initialOrderStatus = searchParams.get("orderStatus") || "Semua";
  const initialPaymentStatus = searchParams.get("paymentStatus") || "Semua";
  const initialSort = searchParams.get("sort") === "deadline" ? "deadline" : "newest";
  const handledOpenIdRef = useRef<string | null>(null);

  const { user, adminFetch } = useAdminAuth();
  const { showToast } = useToast();

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>(initialOrderStatus);
  const [paymentFilter, setPaymentFilter] = useState<string>(initialPaymentStatus);
  const [sortBy, setSortBy] = useState<"newest" | "deadline">(initialSort);
  const [query, setQuery] = useState(initialQuery);
  const [page, setPage] = useState(1);

  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [paymentLogs, setPaymentLogs] = useState<PaymentLog[]>([]);
  const [draftOrderStatus, setDraftOrderStatus] = useState<OrderStatus>("Pending");
  const [savingStatus, setSavingStatus] = useState(false);

  const [draftShippingFee, setDraftShippingFee] = useState("");
  const [savingShippingFee, setSavingShippingFee] = useState(false);

  const [draftShipment, setDraftShipment] = useState(EMPTY_SHIPMENT);
  const [savingShipment, setSavingShipment] = useState(false);
  const [shipmentError, setShipmentError] = useState<string | null>(null);

  const [verifyModalOpen, setVerifyModalOpen] = useState(false);
  const [draftPaymentStatus, setDraftPaymentStatus] = useState<PaymentStatus>("Paid");
  const [verifyNote, setVerifyNote] = useState("");
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    if (
      initialOrderStatus === "Semua" ||
      ORDER_STATUS_LIST.includes(initialOrderStatus as OrderStatus)
    ) {
      setStatusFilter(initialOrderStatus);
    }
  }, [initialOrderStatus]);

  useEffect(() => {
    if (
      initialPaymentStatus === "Semua" ||
      PAYMENT_STATUS_LIST.includes(initialPaymentStatus as PaymentStatus)
    ) {
      setPaymentFilter(initialPaymentStatus);
    }
  }, [initialPaymentStatus]);

  useEffect(() => {
    setSortBy(initialSort);
  }, [initialSort]);

  useEffect(() => {
    handledOpenIdRef.current = null;
  }, [initialOpenId]);

  const loadOrders = useCallback(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({
      orderStatus: statusFilter,
      paymentStatus: paymentFilter,
      sort: sortBy,
      q: query,
    });
    adminFetch(`/api/admin/orders?${params.toString()}`)
      .then(async (res) => {
        if (!res.ok) throw new Error("Gagal memuat daftar pesanan.");
        return res.json();
      })
      .then((data) => {
        const list: Order[] = Array.isArray(data.orders) ? data.orders : [];
        setOrders(list);
        setPage(1);
        if (initialOpenId && handledOpenIdRef.current !== initialOpenId) {
          const found = list.find((o) => o.id === initialOpenId);
          if (found) {
            handledOpenIdRef.current = initialOpenId;
            openOrderDetail(found);
          }
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Gagal memuat daftar pesanan."))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, statusFilter, paymentFilter, sortBy, query]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  function openOrderDetail(order: Order) {
    setSelectedOrder(order);
    setDraftOrderStatus(order.orderStatus);
    setDraftShippingFee(
      typeof order.shippingFee === "number" ? String(order.shippingFee) : ""
    );
    setDraftShipment(toShipmentDraft(order));
    setShipmentError(null);
    setPaymentLogs([]);
    adminFetch(`/api/admin/orders/${encodeURIComponent(order.id)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.order) {
          const fresh = data.order as Order;
          setSelectedOrder(fresh);
          setDraftOrderStatus(fresh.orderStatus);
          setDraftShippingFee(
            typeof fresh.shippingFee === "number" ? String(fresh.shippingFee) : ""
          );
          setDraftShipment(toShipmentDraft(fresh));
          setOrders((prev) => prev.map((o) => (o.id === fresh.id ? fresh : o)));
        }
        if (data?.paymentLogs) setPaymentLogs(data.paymentLogs);
      })
      .catch(() => {});
  }

  async function handleSaveOrderStatus() {
    if (!selectedOrder) return;
    setSavingStatus(true);
    try {
      const res = await adminFetch(
        `/api/admin/orders/${encodeURIComponent(selectedOrder.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ orderStatus: draftOrderStatus }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Gagal memperbarui status pesanan.");

      const patch: Partial<Order> = {
        orderStatus: data.orderStatus || draftOrderStatus,
        stockRestored: data.stockRestored,
        cancelReason: data.cancelReason,
        cancelledBy: data.cancelledBy,
        cancelledAt: data.cancelledAt,
      };
      setOrders((prev) =>
        prev.map((o) => (o.id === selectedOrder.id ? { ...o, ...patch } : o))
      );
      setSelectedOrder((prev) => (prev ? { ...prev, ...patch } : null));
      window.dispatchEvent(new Event("fairygift:admin-refresh-overview"));
      showToast(
        `Status pesanan diubah menjadi ${ORDER_STATUS_META[draftOrderStatus].label}.`,
        "green"
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal memperbarui status pesanan.",
        "red"
      );
    } finally {
      setSavingStatus(false);
    }
  }

  async function handleSaveShippingFee() {
    if (!selectedOrder) return;
    const numericFee = Number(draftShippingFee.replace(/[^\d]/g, "") || "0");
    if (!Number.isFinite(numericFee) || numericFee < 0) {
      showToast("Nominal ongkos kirim tidak valid.", "red");
      return;
    }

    setSavingShippingFee(true);
    try {
      const res = await adminFetch(
        `/api/admin/orders/${encodeURIComponent(selectedOrder.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ shippingFee: Math.round(numericFee) }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Gagal menyimpan ongkos kirim.");

      const nextFee =
        typeof data.shippingFee === "number"
          ? data.shippingFee
          : Math.round(numericFee);
      setOrders((prev) =>
        prev.map((o) =>
          o.id === selectedOrder.id ? { ...o, shippingFee: nextFee } : o
        )
      );
      setSelectedOrder((prev) => (prev ? { ...prev, shippingFee: nextFee } : null));
      setDraftShippingFee(String(nextFee));
      showToast(
        `Ongkos kirim disimpan (${nextFee === 0 ? "Gratis" : formatRupiah(nextFee)}).`,
        "green"
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal menyimpan ongkos kirim.",
        "red"
      );
    } finally {
      setSavingShippingFee(false);
    }
  }

  async function handleSaveShipment(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedOrder) return;
    const parsed = shipmentUpdateSchema.safeParse(draftShipment);
    if (!parsed.success) {
      setShipmentError(parsed.error.issues[0]?.message || "Data pengiriman belum lengkap.");
      return;
    }

    setShipmentError(null);
    setSavingShipment(true);
    try {
      const res = await adminFetch(
        `/api/admin/orders/${encodeURIComponent(selectedOrder.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ shipment: parsed.data }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.shipment) {
        throw new Error(data.error || "Gagal menyimpan data pengiriman.");
      }

      const shipment = data.shipment as OrderShipment;
      setOrders((prev) =>
        prev.map((o) => (o.id === selectedOrder.id ? { ...o, shipment } : o))
      );
      setSelectedOrder((prev) => (prev ? { ...prev, shipment } : null));
      showToast("Data pengiriman disimpan.", "green");
    } catch (err) {
      setShipmentError(
        err instanceof Error ? err.message : "Gagal menyimpan data pengiriman."
      );
    } finally {
      setSavingShipment(false);
    }
  }

  async function handleVerifyPayment(nextStatus: PaymentStatus) {
    if (!selectedOrder) return;
    setVerifying(true);
    try {
      const res = await adminFetch(
        `/api/admin/orders/${encodeURIComponent(selectedOrder.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            paymentStatus: nextStatus,
            note: verifyNote.trim(),
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Gagal memverifikasi pembayaran.");

      const updatedOrder: Order = {
        ...selectedOrder,
        paymentStatus: data.paymentStatus || nextStatus,
        orderStatus: data.orderStatus || selectedOrder.orderStatus,
        stockRestored: data.stockRestored,
        verifiedAt: data.verifiedAt,
        verifiedBy: data.verifiedBy,
        cancelReason: data.cancelReason,
        cancelledBy: data.cancelledBy,
        cancelledAt: data.cancelledAt,
      };
      setOrders((prev) =>
        prev.map((o) => (o.id === selectedOrder.id ? updatedOrder : o))
      );
      setVerifyModalOpen(false);
      setVerifyNote("");
      openOrderDetail(updatedOrder);
      window.dispatchEvent(new Event("fairygift:admin-refresh-overview"));
      showToast(
        data.autoCancelledFromPayment
          ? `Pembayaran ${PAYMENT_STATUS_META[nextStatus].label}. Pesanan otomatis dibatalkan & stok dikembalikan.`
          : `Status pembayaran diubah menjadi ${PAYMENT_STATUS_META[nextStatus].label}.`,
        "green"
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Gagal memverifikasi pembayaran.",
        "red"
      );
    } finally {
      setVerifying(false);
    }
  }

  function resetFilters() {
    setStatusFilter("Semua");
    setPaymentFilter("Semua");
    setSortBy("newest");
    setQuery("");
  }

  const hasActiveFilter =
    statusFilter !== "Semua" ||
    paymentFilter !== "Semua" ||
    sortBy !== "newest" ||
    query.trim().length > 0;

  const totalPages = Math.max(1, Math.ceil(orders.length / PAGE_SIZE));
  const pagedOrders = orders.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const isPaymentPaid = selectedOrder?.paymentStatus === "Paid";

  const receiptPath = selectedOrder?.accessToken
    ? `/pesanan/${encodeURIComponent(selectedOrder.orderNumber)}?t=${encodeURIComponent(
        selectedOrder.accessToken
      )}`
    : null;
  const receiptFullUrl =
    receiptPath && typeof window !== "undefined"
      ? `${window.location.origin}${receiptPath}`
      : receiptPath;

  return (
    <div className="mx-auto max-w-[1200px] p-4 md:p-6">
      <div className="flex flex-col gap-3">
        <div className="flex flex-col items-start gap-3">
          <SegmentedToggle
            ariaLabel="Filter status pesanan"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: "Semua", label: "Semua" },
              ...ORDER_STATUS_LIST.map((st) => ({
                value: st,
                label: ORDER_STATUS_META[st].label,
              })),
            ]}
          />

          <div className="flex w-full flex-wrap items-center gap-2">
            <select
              aria-label="Filter status pembayaran"
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
              className="h-[var(--control-h)] min-w-0 flex-1 sm:flex-none rounded-[var(--radius-control)] border-0 bg-ink-3 px-3 text-[length:var(--text-field)] text-ink-12 focus:bg-ink-4 focus:outline-none"
            >
              <option value="Semua">Semua pembayaran</option>
              {PAYMENT_STATUS_LIST.map((ps) => (
                <option key={ps} value={ps}>
                  {PAYMENT_STATUS_META[ps].label}
                </option>
              ))}
            </select>

            <select
              aria-label="Urutkan pesanan"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as "newest" | "deadline")}
              className="h-[var(--control-h)] min-w-0 flex-1 sm:flex-none rounded-[var(--radius-control)] border-0 bg-ink-3 px-3 text-[length:var(--text-field)] text-ink-12 focus:bg-ink-4 focus:outline-none"
            >
              <option value="newest">Terbaru</option>
              <option value="deadline">Jadwal terdekat</option>
            </select>

            <div className="relative min-w-full flex-1 sm:order-first sm:min-w-[200px] sm:max-w-[280px]">
              <SearchRoundedIcon
                style={{ fontSize: 15 }}
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-10"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari nomor atau nama…"
                aria-label="Cari pesanan"
                className="h-[var(--control-h)] w-full rounded-[var(--radius-control)] border-0 bg-ink-3 pr-3 pl-8 text-[length:var(--text-field)] text-ink-12 placeholder:text-ink-10 focus:bg-ink-4 focus:outline-none"
              />
            </div>

            {hasActiveFilter ? (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex h-[var(--control-h)] items-center rounded-[var(--radius-control)] bg-[var(--raised)] px-3 text-[length:var(--text-meta)] text-ink-11 shadow-[var(--shadow-button)] hover:text-ink-12"
              >
                Hapus filter
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <div className="mt-4 h-64 animate-pulse rounded-[var(--radius-container)] bg-ink-3" />
      ) : error ? (
        <div className="mt-6 rounded-[var(--radius-container)] bg-ink-2 p-10 text-center">
          <p className="text-[length:var(--text-body)] text-ink-12">{error}</p>
          <button
            type="button"
            onClick={loadOrders}
            className="mt-4 inline-flex h-[var(--control-h)] items-center rounded-[var(--radius-control)] bg-[var(--raised)] px-4 text-[length:var(--text-body)] text-ink-12 shadow-[var(--shadow-button)]"
          >
            Coba lagi
          </button>
        </div>
      ) : pagedOrders.length === 0 ? (
        <div className="mt-6 rounded-[var(--radius-container)] bg-ink-2 p-11 text-center">
          <p className="text-[length:var(--text-body)] text-ink-12">
            {hasActiveFilter ? "Tidak ada pesanan yang cocok." : "Belum ada pesanan masuk."}
          </p>
          {hasActiveFilter ? (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-4 inline-flex h-[var(--control-h)] items-center rounded-[var(--radius-control)] bg-[var(--raised)] px-4 text-[length:var(--text-body)] text-ink-12 shadow-[var(--shadow-button)]"
            >
              Tampilkan semua
            </button>
          ) : null}
        </div>
      ) : (
        <>
          <div className="relative mt-4 overflow-x-auto rounded-[var(--radius-container)] border-[0.5px] border-[var(--line)]">
            <table className="w-full min-w-[780px] border-collapse whitespace-nowrap text-left">
              <thead>
                <tr className="hairline-b h-[var(--row-h)] bg-ink-2 text-[length:var(--text-meta)] text-ink-11">
                  <th scope="col" className="sticky left-0 z-10 bg-ink-2 px-3.5">
                    Pesanan
                  </th>
                  <th scope="col" className="px-3.5">Pelanggan</th>
                  <th scope="col" className="px-3.5">Jadwal</th>
                  <th scope="col" className="px-3.5">Total</th>
                  <th scope="col" className="px-3.5">Pembayaran</th>
                  <th scope="col" className="px-3.5">Status</th>
                  <th scope="col" className="px-3.5"><span className="sr-only">Aksi</span></th>
                </tr>
              </thead>
              <tbody className="divide-y-[0.5px] divide-[var(--line)] text-[length:var(--text-body)]">
                {pagedOrders.map((ord) => {
                  const payMeta = PAYMENT_STATUS_META[ord.paymentStatus];
                  const ordMeta = ORDER_STATUS_META[ord.orderStatus];

                  return (
                    <tr
                      key={ord.id}
                      className={`h-12 bg-[var(--raised)] ${
                        ord.orderStatus === "Cancelled" ? "opacity-55" : ""
                      }`}
                    >
                      <td
                        className="tabular-nums sticky left-0 z-10 bg-[var(--raised)] px-3.5 font-medium text-ink-12"
                      >
                        {ord.orderNumber}
                      </td>
                      <td
                        className="max-w-[32ch] truncate px-3.5 text-ink-11"
                        title={`${ord.customer.buyerName} (${ord.customer.whatsapp})`}
                      >
                        {ord.customer.buyerName}
                      </td>
                      <td className="tabular-nums px-3.5 text-ink-11">
                        {formatDateId(ord.customer.deliveryDate)}
                        {ord.customer.deliveryTimeSlot ? (
                          <span className="text-ink-10">
                            , {DELIVERY_TIME_SLOT_META[ord.customer.deliveryTimeSlot].label.toLowerCase()}
                          </span>
                        ) : null}
                      </td>
                      <td className="tabular-nums px-3.5 text-ink-12">
                        {formatRupiah(ord.totalPrice + (ord.shippingFee ?? 0))}

                      </td>
                      <td className="px-3.5">
                        <div className="flex items-center gap-2">
                          <StatusDot tone={payMeta.tone} label={payMeta.label} />
                          {ord.paymentProof &&
                          ord.paymentStatus === "Pending" &&
                          ord.orderStatus !== "Cancelled" ? (
                            <PillBadge tone="blue">Bukti ada</PillBadge>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-3.5">
                        <StatusDot
                          tone={ordMeta.tone}
                          label={ordMeta.label}
                        />
                      </td>
                      <td className="px-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => openOrderDetail(ord)}
                          className="inline-flex h-[var(--control-h-inline)] items-center rounded-full bg-[var(--raised)] px-2.5 text-[length:var(--text-meta)] text-ink-12 shadow-[var(--shadow-button)] hover:bg-ink-3"
                        >
                          Detail
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pager outside table */}
          <div className="mt-3 flex items-center justify-between gap-3 text-[length:var(--text-meta)] text-ink-11">
            <span className="tabular-nums">
              {(page - 1) * PAGE_SIZE + 1}-
              {Math.min(page * PAGE_SIZE, orders.length)} dari {orders.length}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="inline-flex h-[var(--control-h-pill)] items-center rounded-[var(--radius-control)] bg-[var(--raised)] px-3 text-ink-12 shadow-[var(--shadow-button)] disabled:opacity-45"
              >
                Sebelumnya
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex h-[var(--control-h-pill)] items-center rounded-[var(--radius-control)] bg-[var(--raised)] px-3 text-ink-12 shadow-[var(--shadow-button)] disabled:opacity-45"
              >
                Berikutnya
              </button>
            </div>
          </div>
        </>
      )}

      {/* Order Detail Side Panel (Desktop 440px / Mobile Sheet) */}
      <ModalSheet
        open={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        title={selectedOrder ? `Pesanan ${selectedOrder.orderNumber}` : "Detail pesanan"}
        size="side"
        footer={
          selectedOrder ? (
            <>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="inline-flex h-[var(--control-h)] items-center rounded-[var(--radius-control)] bg-[var(--raised)] px-4 text-[length:var(--text-body)] text-ink-12 shadow-[var(--shadow-button)]"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraftPaymentStatus(
                    selectedOrder.paymentStatus === "Pending"
                      ? "Paid"
                      : selectedOrder.paymentStatus
                  );
                  setVerifyModalOpen(true);
                }}
                className="inline-flex h-[var(--control-h)] items-center rounded-[var(--radius-control)] bg-[var(--primary-bg)] px-4 text-[length:var(--text-body)] text-[var(--primary-fg)] shadow-[var(--shadow-primary)]"
              >
                {selectedOrder.paymentStatus === "Pending"
                  ? "Konfirmasi pembayaran"
                  : "Ubah status bayar"}
              </button>
            </>
          ) : null
        }
      >
        {selectedOrder ? (
          <div className="space-y-5">
            {/* Separate Status Badges + Quick Receipt Share */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <PillBadge tone={PAYMENT_STATUS_META[selectedOrder.paymentStatus].tone}>
                  Pembayaran: {PAYMENT_STATUS_META[selectedOrder.paymentStatus].label}
                </PillBadge>
                <PillBadge tone={ORDER_STATUS_META[selectedOrder.orderStatus].tone}>
                  Pesanan: {ORDER_STATUS_META[selectedOrder.orderStatus].label}
                </PillBadge>
              </div>
              {receiptFullUrl ? (
                <CopyPill
                  text={receiptFullUrl}
                  label="Tautan nota"
                  copiedLabel="Tautan disalin"
                />
              ) : null}
            </div>

            {selectedOrder.orderStatus === "Pending" &&
            selectedOrder.paymentStatus === "Pending" &&
            selectedOrder.paymentExpiresAt ? (
              <p className="rounded-[var(--radius-control)] bg-[var(--amber-3)] px-3 py-2 text-[length:var(--text-meta)] text-[var(--amber-11)]">
                Batal otomatis {formatDateTimeId(selectedOrder.paymentExpiresAt)}
              </p>
            ) : null}

            {selectedOrder.orderStatus === "Cancelled" && selectedOrder.cancelReason ? (
              <p className="rounded-[var(--radius-control)] bg-[var(--red-3)] px-3 py-2 text-[length:var(--text-meta)] text-[var(--red-11)]">
                Alasan pembatalan: {selectedOrder.cancelReason}
              </p>
            ) : null}

            {selectedOrder.stockRestored ? (
              <p className="rounded-[var(--radius-control)] bg-ink-2 px-3 py-2 text-[length:var(--text-meta)] text-ink-11">
                Stok sudah dikembalikan.
              </p>
            ) : null}

            {/* Bukti Transfer Pelanggan */}
            {selectedOrder.paymentProof ? (
              <div className="hairline-frame rounded-[var(--radius-control)] bg-ink-2 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[length:var(--text-meta)] font-semibold text-ink-12">
                    Bukti transfer
                  </p>
                  <a
                    href={selectedOrder.paymentProof.imageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[length:var(--text-meta)] font-medium text-[var(--fg-rose-text)] hover:underline"
                  >
                    Buka gambar
                  </a>
                </div>
                <div className="mt-2 flex items-start gap-3">
                  <a
                    href={selectedOrder.paymentProof.imageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0 overflow-hidden rounded-[8px] border-[0.5px] border-[var(--line)] bg-ink-3"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={selectedOrder.paymentProof.imageUrl}
                      alt="Bukti transfer pelanggan"
                      className="size-16 object-cover"
                    />
                  </a>
                  <div className="min-w-0 flex-1 text-[length:var(--text-meta)] text-ink-11">
                    {selectedOrder.paymentProof.senderName ? (
                      <p className="text-ink-12">
                        Pengirim: {selectedOrder.paymentProof.senderName}
                      </p>
                    ) : null}
                    <p className="tabular-nums">
                      Diunggah {formatDateTimeId(selectedOrder.paymentProof.uploadedAt)}
                    </p>
                    {selectedOrder.paymentProof.note ? (
                      <p className="mt-0.5">{selectedOrder.paymentProof.note}</p>
                    ) : null}
                  </div>
                </div>
              </div>
            ) : null}

            {/* Customer & Delivery */}
            <div className="hairline-frame divide-y-[0.5px] divide-[var(--line)] rounded-[var(--radius-control)] bg-ink-2 text-[length:var(--text-body)]">
              <div className="px-3.5 py-2.5">
                <p className="text-[length:var(--text-meta)] text-ink-10">Pemesan</p>
                <p className="mt-0.5 text-ink-12">
                  {selectedOrder.customer.buyerName}
                  {selectedOrder.customer.recipientName &&
                  selectedOrder.customer.recipientName !== selectedOrder.customer.buyerName
                    ? `, untuk ${selectedOrder.customer.recipientName}`
                    : ""}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[length:var(--text-meta)] text-ink-12">
                    {selectedOrder.customer.whatsapp}
                  </span>
                  <CopyPill text={selectedOrder.customer.whatsapp} label="Salin" />
                  <a
                    href={`https://wa.me/${normalizeWhatsAppNumber(
                      selectedOrder.customer.whatsapp
                    )}?text=${encodeURIComponent(
                      `Halo ${selectedOrder.customer.buyerName}, kami dari FairyGift menginformasikan pesanan ${selectedOrder.orderNumber} (${formatRupiah(selectedOrder.totalPrice + (selectedOrder.shippingFee ?? 0))}).`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-[var(--control-h-pill)] items-center gap-1 rounded-full bg-[var(--raised)] px-2.5 text-[length:var(--text-meta)] text-ink-12 shadow-[var(--shadow-toggle)] hover:bg-ink-3"
                  >
                    <ChatOutlinedIcon style={{ fontSize: 14 }} aria-hidden="true" />
                    <span>Chat</span>
                  </a>
                </div>
              </div>

              <div className="px-3.5 py-2.5">
                <p className="text-[length:var(--text-meta)] text-ink-10">
                  Jadwal
                </p>
                <p className="mt-0.5 text-ink-12">
                  {selectedOrder.customer.deliveryMethod === "delivery"
                    ? "Dikirim ke alamat"
                    : "Ambil di toko"}{" "}
                  · {formatDateId(selectedOrder.customer.deliveryDate)}
                  {selectedOrder.customer.deliveryTimeSlot
                    ? ` · ${formatTimeSlotLabel(selectedOrder.customer.deliveryTimeSlot)}`
                    : ""}
                </p>
                {selectedOrder.customer.neededBy ? (
                  <p className="mt-0.5 font-medium text-ink-12">
                    Dibutuhkan paling lambat {formatDateId(selectedOrder.customer.neededBy)}
                  </p>
                ) : null}
                {selectedOrder.customer.address ? (
                  <p className="mt-1 break-words text-[length:var(--text-meta)] text-ink-11">
                    {selectedOrder.customer.address}
                  </p>
                ) : null}
                {selectedOrder.customer.notes ? (
                  <p className="mt-1 break-words text-[length:var(--text-meta)] text-ink-11">
                    Catatan: {selectedOrder.customer.notes}
                  </p>
                ) : null}
              </div>
            </div>

            {/* Items & Full Customization Details */}
            <div className="hairline-frame divide-y-[0.5px] divide-[var(--line)] rounded-[var(--radius-control)] bg-ink-2 text-[length:var(--text-body)]">
              {selectedOrder.items.map((item, idx) => (
                <div key={idx} className="px-3.5 py-3">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-ink-12">
                      {item.name} ({item.quantity}x)
                    </p>
                    <span className="tabular-nums shrink-0 text-ink-12">
                      {formatRupiah(item.subtotal)}
                    </span>
                  </div>

                  {item.type === "custom_gift" ? (
                    <div className="mt-2 space-y-1 text-[length:var(--text-meta)] text-ink-11">
                      <p className="flex flex-wrap items-center gap-1.5">
                        <span>Kemasan: {item.customization.packagingName}</span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--raised)] px-2 py-0.5 text-ink-12">
                          <span
                            className="size-2 rounded-full border border-ink-6"
                            style={{
                              backgroundColor: item.customization.selectedColor.hex,
                            }}
                            aria-hidden="true"
                          />
                          {item.customization.selectedColor.name},{" "}
                          {item.customization.selectedDesign}
                        </span>
                        <span>{formatRupiah(item.customization.packagingPrice)}</span>
                      </p>
                      <p>
                        Isi:{" "}
                        {item.customization.components
                          .map(
                            (c) =>
                              `${c.name} (${c.quantity}x · ${formatRupiah(
                                c.price * c.quantity
                              )})`
                          )
                          .join(", ")}
                      </p>
                      <p>Desain kartu: {item.customization.cardDesignName}</p>
                      <div className="mt-1.5 rounded-[var(--radius-control)] bg-[var(--raised)] p-2.5 text-ink-12">
                        <p className="text-[length:var(--text-meta)] text-ink-10">
                          Pesan kartu
                        </p>
                        <p className="mt-0.5 break-words">
                          {item.customization.greetingMessage || "(Tanpa pesan)"}
                        </p>
                      </div>
                    </div>
                  ) : null}
                </div>
              ))}
              <div className="space-y-1 px-3.5 py-2.5">
                <div className="flex items-center justify-between text-[length:var(--text-meta)]">
                  <span className="text-ink-11">Subtotal</span>
                  <span className="tabular-nums text-ink-12">
                    {formatRupiah(selectedOrder.totalPrice)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[length:var(--text-meta)]">
                  <span className="text-ink-11">Ongkir</span>
                  <span className="tabular-nums text-ink-12">
                    {selectedOrder.customer.deliveryMethod === "pickup"
                      ? "Gratis"
                      : typeof selectedOrder.shippingFee === "number"
                        ? selectedOrder.shippingFee === 0
                          ? "Gratis"
                          : formatRupiah(selectedOrder.shippingFee)
                        : "Belum diisi"}
                  </span>
                </div>
                <div className="hairline-t flex items-center justify-between pt-1.5">
                  <span className="font-medium text-ink-12">Total</span>
                  <span className="tabular-nums text-[length:var(--text-title)] font-semibold text-ink-12">
                    {formatRupiah(
                      selectedOrder.totalPrice + (selectedOrder.shippingFee ?? 0)
                    )}
                  </span>
                </div>
              </div>
            </div>

            {/* Input Ongkos Kirim (Khusus Diantar) */}
            {selectedOrder.customer.deliveryMethod === "delivery" &&
            selectedOrder.orderStatus !== "Cancelled" ? (
              <div className="space-y-1.5">
                <label
                  htmlFor="detail-shipping-fee"
                  className="block text-[length:var(--text-body)] text-ink-12"
                >
                  Ongkir (Rp)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="detail-shipping-fee"
                    type="number"
                    min={0}
                    step={1000}
                    value={draftShippingFee}
                    onChange={(e) => setDraftShippingFee(e.target.value)}
                    placeholder="Contoh: 20000"
                    className="tabular-nums h-[var(--control-h)] flex-1 rounded-[var(--radius-control)] border-0 bg-ink-3 px-3 text-[length:var(--text-field)] text-ink-12 placeholder:text-ink-10 focus:bg-ink-4 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={savingShippingFee}
                    onClick={() => void handleSaveShippingFee()}
                    className="inline-flex h-[var(--control-h)] items-center rounded-[var(--radius-control)] bg-[var(--raised)] px-3.5 text-[length:var(--text-body)] text-ink-12 shadow-[var(--shadow-button)] hover:bg-ink-2 disabled:opacity-45"
                  >
                    {savingShippingFee ? "Menyimpan…" : "Simpan"}
                  </button>
                </div>
                <p className="text-[length:var(--text-meta)] text-ink-10">
                  Langsung tampil di nota pelanggan.
                </p>
              </div>
            ) : null}

            {/* Resi & perkiraan tiba, setelah lunas */}
            {selectedOrder.customer.deliveryMethod === "delivery" &&
            selectedOrder.orderStatus !== "Cancelled" &&
            isPaymentPaid ? (
              <form
                noValidate
                aria-labelledby="detail-shipment-heading"
                onSubmit={(e) => void handleSaveShipment(e)}
                className="space-y-2.5"
              >
                <h3
                  id="detail-shipment-heading"
                  className="text-[length:var(--text-body)] font-medium text-ink-12"
                >
                  Pengiriman
                </h3>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {SHIPMENT_FIELDS.map((field) => (
                    <div key={field.key} className="space-y-1">
                      <label
                        htmlFor={`shipment-${field.key}`}
                        className="block text-[length:var(--text-meta)] text-ink-11"
                      >
                        {field.label}
                      </label>
                      <input
                        id={`shipment-${field.key}`}
                        type={field.type}
                        value={draftShipment[field.key]}
                        placeholder={field.placeholder}
                        maxLength={field.maxLength}
                        autoComplete="off"
                        aria-describedby={shipmentError ? "shipment-error" : undefined}
                        onChange={(e) =>
                          setDraftShipment((prev) => ({ ...prev, [field.key]: e.target.value }))
                        }
                        className="h-[var(--control-h)] w-full rounded-[var(--radius-control)] border-0 bg-ink-3 px-3 text-[length:var(--text-field)] text-ink-12 placeholder:text-ink-10 focus:bg-ink-4 focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
                {shipmentError ? (
                  <p
                    id="shipment-error"
                    role="alert"
                    className="text-[length:var(--text-meta)] text-[var(--red-11)]"
                  >
                    {shipmentError}
                  </p>
                ) : null}
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    disabled={savingShipment}
                    className="inline-flex h-[var(--control-h)] items-center rounded-[var(--radius-control)] bg-[var(--raised)] px-3.5 text-[length:var(--text-body)] text-ink-12 shadow-[var(--shadow-button)] hover:bg-ink-2 disabled:opacity-45"
                  >
                    {savingShipment ? "Menyimpan…" : "Simpan pengiriman"}
                  </button>
                  <p className="text-[length:var(--text-meta)] text-ink-10">
                    Langsung tampil di nota pelanggan.
                  </p>
                </div>
              </form>
            ) : null}

            {/* Separate Order Status Control with State Machine Guard */}
            <div className="space-y-2.5">
              <label
                htmlFor="detail-order-status"
                className="block text-[length:var(--text-body)] text-ink-12"
              >
                Status pesanan
              </label>
              <div className="flex items-center gap-2">
                <select
                  id="detail-order-status"
                  value={draftOrderStatus}
                  onChange={(e) => setDraftOrderStatus(e.target.value as OrderStatus)}
                  className="h-[var(--control-h)] flex-1 rounded-[var(--radius-control)] border-0 bg-ink-3 px-3 text-[length:var(--text-field)] text-ink-12 focus:bg-ink-4 focus:outline-none"
                >
                  {ORDER_STATUS_LIST.map((st) => {
                    const requiresPaid =
                      st === "Processing" || st === "Ready" || st === "Completed";
                    const blockedByUnpaid =
                      requiresPaid && !isPaymentPaid && st !== selectedOrder.orderStatus;
                    const blockedByCompleted =
                      st === "Cancelled" &&
                      selectedOrder.orderStatus === "Completed";
                    const isDisabled = blockedByUnpaid || blockedByCompleted;

                    return (
                      <option key={st} value={st} disabled={isDisabled}>
                        {ORDER_STATUS_META[st].label}
                        {blockedByUnpaid
                          ? " (belum lunas)"
                          : blockedByCompleted
                            ? " (sudah selesai)"
                            : ""}
                      </option>
                    );
                  })}
                </select>
                <button
                  type="button"
                  disabled={savingStatus || draftOrderStatus === selectedOrder.orderStatus}
                  onClick={handleSaveOrderStatus}
                  className="inline-flex h-[var(--control-h)] items-center rounded-[var(--radius-control)] bg-[var(--raised)] px-3.5 text-[length:var(--text-body)] text-ink-12 shadow-[var(--shadow-button)] hover:bg-ink-2 disabled:opacity-45"
                >
                  {savingStatus ? "Menyimpan…" : "Simpan"}
                </button>
              </div>

              {!isPaymentPaid && selectedOrder.orderStatus !== "Cancelled" ? (
                <p className="text-[length:var(--text-meta)] text-ink-11">
                  Konfirmasi pembayaran dulu untuk membuka status berikutnya.
                </p>
              ) : null}
            </div>

            {/* Payment Verification History */}
            <div>
              <p className="text-[length:var(--text-meta)] text-ink-11">
                Riwayat pembayaran
              </p>
              {paymentLogs.length === 0 ? (
                <p className="mt-1 text-[length:var(--text-meta)] text-ink-10">
                  Belum ada perubahan.
                </p>
              ) : (
                <ul className="mt-2 space-y-1.5 text-[length:var(--text-meta)] text-ink-11">
                  {paymentLogs.map((log) => (
                    <li
                      key={log.id}
                      className="rounded-[var(--radius-control)] bg-ink-2 px-3 py-2"
                    >
                      <span className="tabular-nums text-ink-12">
                        {PAYMENT_STATUS_META[log.fromStatus]?.label || log.fromStatus} →{" "}
                        {PAYMENT_STATUS_META[log.toStatus]?.label || log.toStatus} ·{" "}
                        {log.verifiedBy} · {formatDateTimeId(log.verifiedAt)}
                      </span>
                      {log.note ? <p className="mt-0.5">{log.note}</p> : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : null}
      </ModalSheet>

      {/* Manual Payment Verification Modal */}
      <ModalSheet
        open={verifyModalOpen}
        onClose={() => setVerifyModalOpen(false)}
        title="Konfirmasi status pembayaran"
        size="confirm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setVerifyModalOpen(false)}
              className="inline-flex h-[var(--control-h)] items-center rounded-[var(--radius-control)] bg-[var(--raised)] px-4 text-[length:var(--text-body)] text-ink-12 shadow-[var(--shadow-button)]"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={verifying}
              onClick={() => handleVerifyPayment(draftPaymentStatus)}
              className={`inline-flex h-[var(--control-h)] items-center rounded-[var(--radius-control)] px-4 text-[length:var(--text-body)] ${
                draftPaymentStatus === "Rejected"
                  ? "bg-[var(--red-9)] text-[var(--red-contrast)]"
                  : "bg-[var(--primary-bg)] text-[var(--primary-fg)] shadow-[var(--shadow-primary)]"
              }`}
            >
              {verifying
                ? "Menyimpan…"
                : draftPaymentStatus === "Paid"
                  ? "Tandai lunas"
                  : draftPaymentStatus === "Rejected"
                    ? "Tolak & batalkan pesanan"
                    : draftPaymentStatus === "Refunded"
                      ? "Simpan pengembalian dana"
                      : "Kembalikan ke menunggu"}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {selectedOrder?.paymentProof ? (
            <div className="flex items-start gap-3 rounded-[var(--radius-control)] bg-ink-2 p-2.5">
              <a
                href={selectedOrder.paymentProof.imageUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 overflow-hidden rounded-[8px] border-[0.5px] border-[var(--line)] bg-ink-3"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={selectedOrder.paymentProof.imageUrl}
                  alt="Bukti transfer pelanggan"
                  className="size-16 object-cover"
                />
              </a>
              <div className="min-w-0 flex-1 text-[length:var(--text-meta)] text-ink-11">
                <p className="font-medium text-ink-12">
                  {selectedOrder.paymentProof.senderName
                    ? `Pengirim: ${selectedOrder.paymentProof.senderName}`
                    : "Bukti transfer terlampir"}
                </p>
                <p className="tabular-nums">
                  {formatDateTimeId(selectedOrder.paymentProof.uploadedAt)}
                </p>
                <a
                  href={selectedOrder.paymentProof.imageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-[var(--fg-rose-text)] hover:underline"
                >
                  Buka gambar
                </a>
              </div>
            </div>
          ) : null}

          <div>
            <label
              htmlFor="verify-payment-select"
              className="block text-[length:var(--text-body)] text-ink-12"
            >
              Status pembayaran
            </label>
            <select
              id="verify-payment-select"
              value={draftPaymentStatus}
              onChange={(e) => setDraftPaymentStatus(e.target.value as PaymentStatus)}
              className="mt-1.5 h-[var(--control-h)] w-full rounded-[var(--radius-control)] border-0 bg-ink-3 px-3 text-[length:var(--text-field)] text-ink-12 focus:bg-ink-4 focus:outline-none"
            >
              <option value="Paid">Lunas</option>
              <option value="Rejected">Ditolak</option>
              <option value="Refunded">Dana dikembalikan</option>
              <option value="Pending">Belum dibayar</option>
            </select>
          </div>

          {draftPaymentStatus === "Rejected" || draftPaymentStatus === "Refunded" ? (
            <p className="rounded-[var(--radius-control)] bg-[var(--amber-3)] px-3 py-2 text-[length:var(--text-meta)] text-[var(--amber-11)]">
              Pesanan ikut dibatalkan dan stok dikembalikan.
            </p>
          ) : null}

          <div>
            <label
              htmlFor="verify-note"
              className="block text-[length:var(--text-body)] text-ink-12"
            >
              Catatan <span className="text-ink-10">(opsional, terlihat pelanggan)</span>
            </label>
            <textarea
              id="verify-note"
              rows={2}
              value={verifyNote}
              onChange={(e) => setVerifyNote(e.target.value)}
              placeholder="Contoh: Transfer BCA sudah masuk sesuai nominal"
              className="mt-1.5 min-h-20 w-full rounded-[var(--radius-control)] border-0 bg-ink-3 px-3 py-2 text-[length:var(--text-field)] text-ink-12 placeholder:text-ink-10 focus:bg-ink-4 focus:outline-none"
            />
          </div>
        </div>
      </ModalSheet>
    </div>
  );
}

export default function AdminOrdersPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1200px] p-6 text-[length:var(--text-body)] text-ink-11">
          Memuat daftar pesanan…
        </div>
      }
    >
      <OrdersContent />
    </Suspense>
  );
}
