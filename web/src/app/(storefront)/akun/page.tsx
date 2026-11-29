"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import ArrowForwardRoundedIcon from "@mui/icons-material/ArrowForwardRounded";
import LogoutRoundedIcon from "@mui/icons-material/LogoutRounded";
import PersonOutlinedIcon from "@mui/icons-material/PersonOutlined";
import ReceiptLongOutlinedIcon from "@mui/icons-material/ReceiptLongOutlined";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import { useAuth } from "@/components/auth/auth-provider";
import { PillBadge } from "@/components/ui/pill-badge";
import { StatusDot } from "@/components/ui/status-dot";
import { useToast } from "@/components/ui/toast";
import { ORDER_STATUS_META, PAYMENT_STATUS_META } from "@/lib/constants";
import {
  formatDateId,
  formatDateTimeId,
  formatRupiah,
  formatTimeSlotLabel,
} from "@/lib/format";
import { saveRecentOrder } from "@/lib/order-tracking";
import type {
  DeliveryMethod,
  DeliveryTimeSlot,
  OrderStatus,
  PaymentStatus,
} from "@/types/domain";

interface CustomerOrderSummary {
  id: string;
  orderNumber: string;
  accessToken: string;
  totalPrice: number;
  shippingFee?: number;
  orderStatus: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentExpiresAt?: string;
  hasPaymentProof?: boolean;
  cancelReason?: string;
  deliveryMethod: DeliveryMethod;
  deliveryDate: string;
  deliveryTimeSlot?: DeliveryTimeSlot;
  itemsCount: number;
  firstItemName: string;
  createdAt: string;
  updatedAt: string;
}

export default function CustomerAccountPage() {
  const router = useRouter();
  const { profile, loading, authFetch, updateProfileData, logout } = useAuth();
  const { showToast } = useToast();

  const [orders, setOrders] = useState<CustomerOrderSummary[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [defaultAddress, setDefaultAddress] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    setName(profile.name || "");
    setWhatsapp(profile.whatsapp || "");
    setDefaultAddress(profile.defaultAddress || "");
  }, [profile]);

  const loadOrders = useCallback(async () => {
    if (!profile) return;
    setOrdersLoading(true);
    setOrdersError(null);
    try {
      const res = await authFetch("/api/orders/mine", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Gagal memuat riwayat pesanan.");
      }
      const list = Array.isArray(data.orders)
        ? (data.orders as CustomerOrderSummary[])
        : [];
      setOrders(list);

      // Sync latest account orders into device tracking history
      list.slice(0, 5).forEach((ord) => {
        saveRecentOrder({
          orderNumber: ord.orderNumber,
          accessToken: ord.accessToken,
          buyerName: profile.name,
          totalPrice: ord.totalPrice,
          orderStatus: ord.orderStatus,
          paymentStatus: ord.paymentStatus,
          createdAt: ord.createdAt,
          updatedAt: ord.updatedAt,
        });
      });
    } catch (err) {
      setOrdersError(
        err instanceof Error ? err.message : "Gagal memuat riwayat pesanan."
      );
    } finally {
      setOrdersLoading(false);
    }
  }, [profile, authFetch]);

  useEffect(() => {
    if (profile) {
      void loadOrders();
    }
  }, [profile, loadOrders]);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setProfileError(null);
    setSavingProfile(true);
    try {
      await updateProfileData({
        name,
        whatsapp,
        defaultAddress,
      });
      showToast("Profil akun berhasil diperbarui.", "green");
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : "Gagal menyimpan perubahan profil."
      );
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleLogout() {
    await logout();
    showToast("Anda telah keluar dari akun.", "neutral");
    router.push("/");
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-[960px] px-4 py-10 md:px-6">
        <div className="h-64 animate-pulse rounded-[var(--radius-feature)] bg-ink-3" />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="mx-auto max-w-[520px] px-4 py-12 md:px-6 md:py-16">
        <div className="surface-raised rounded-[20px] border-[0.5px] border-[var(--line)] bg-[var(--raised)] p-7 text-center shadow-[var(--shadow-card)] sm:p-9">
          <span className="mx-auto inline-flex size-12 items-center justify-center rounded-full bg-[var(--fg-rose-soft)] text-[var(--fg-rose-text)]">
            <PersonOutlinedIcon style={{ fontSize: 24 }} aria-hidden="true" />
          </span>
          <h1 className="font-display mt-4 text-[24px] font-semibold leading-[1.2] tracking-[-0.02em] text-ink-12">
            Masuk atau buat akun FairyGift
          </h1>
          <p className="mt-2 text-[length:var(--text-body)] leading-[var(--leading-body)] text-ink-11">
            Dengan akun FairyGift, data pemesan terisi otomatis saat checkout dan semua riwayat pesanan serta status pembayaran tersimpan rapi.
          </p>

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <Link
              href="/login?next=/akun"
              className="inline-flex h-11 items-center justify-center rounded-[var(--radius-container)] bg-[var(--fg-rose)] px-5 text-[length:var(--text-body)] font-medium text-[var(--fg-rose-fg)] shadow-[var(--fg-cta-glow)] hover:bg-[var(--fg-rose-hover)]"
            >
              Masuk ke akun
            </Link>
            <Link
              href="/daftar?next=/akun"
              className="inline-flex h-11 items-center justify-center rounded-[var(--radius-container)] bg-ink-2 px-5 text-[length:var(--text-body)] font-medium text-ink-12 shadow-[var(--shadow-button)] hover:bg-ink-3"
            >
              Buat akun baru
            </Link>
          </div>

          <p className="hairline-t mt-6 pt-4 text-[length:var(--text-meta)] text-ink-11">
            Demi privasi data pelanggan, riwayat transaksi, invoice, dan pelacakan pesanan hanya dapat diakses setelah masuk ke akun pemilik pesanan.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1040px] px-4 py-8 md:px-6 md:py-12">
      {/* Header Akun */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-[26px] font-semibold leading-[1.2] tracking-[-0.02em] text-ink-12 md:text-[32px]">
              Halo, {profile.name}
            </h1>
            {profile.role === "admin" ? (
              <PillBadge tone="plum">Admin</PillBadge>
            ) : null}
          </div>
          <p className="mt-1 text-[length:var(--text-body)] text-ink-11">
            {profile.email}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {profile.role === "admin" ? (
            <Link
              href="/admin"
              className="inline-flex h-[var(--control-h)] items-center rounded-[var(--radius-control)] bg-[var(--fg-rose-soft)] px-3.5 text-[length:var(--text-meta)] font-medium text-[var(--fg-rose-text)] shadow-[0_0_0_0.5px_var(--fg-rose-border)] hover:bg-[var(--fg-rose-tint)]"
            >
              Buka Dashboard Admin
            </Link>
          ) : null}

          <button
            type="button"
            onClick={() => void handleLogout()}
            className="inline-flex h-[var(--control-h)] items-center gap-1.5 rounded-[var(--radius-control)] bg-[var(--raised)] px-3.5 text-[length:var(--text-meta)] font-medium text-ink-12 shadow-[var(--shadow-button)] hover:bg-ink-2"
          >
            <LogoutRoundedIcon style={{ fontSize: 16 }} aria-hidden="true" />
            <span>Keluar</span>
          </button>
        </div>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Daftar Pesanan Akun */}
        <section aria-labelledby="account-orders-heading" className="lg:col-span-7">
          <div className="surface-panel rounded-[var(--radius-feature)] border-[0.5px] border-[var(--line)] bg-[var(--panel)] p-5 shadow-[var(--shadow-panel)] md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ReceiptLongOutlinedIcon
                  style={{ fontSize: 19 }}
                  className="text-[var(--fg-rose-text)]"
                  aria-hidden="true"
                />
                <h2
                  id="account-orders-heading"
                  className="text-[length:var(--text-title)] font-semibold text-ink-12"
                >
                  Riwayat pesanan &amp; pembayaran
                </h2>
              </div>

              <button
                type="button"
                onClick={() => void loadOrders()}
                disabled={ordersLoading}
                className="inline-flex h-[var(--control-h-pill)] items-center gap-1.5 rounded-full bg-ink-2 px-3 text-[length:var(--text-meta)] text-ink-12 shadow-[var(--shadow-button)] hover:bg-ink-3 disabled:opacity-60"
              >
                <RefreshRoundedIcon
                  style={{ fontSize: 15 }}
                  className={ordersLoading ? "animate-spin" : "text-ink-10"}
                  aria-hidden="true"
                />
                <span>{ordersLoading ? "Memuat…" : "Segarkan"}</span>
              </button>
            </div>

            {ordersError ? (
              <div
                role="alert"
                className="mt-4 rounded-[var(--radius-control)] bg-[var(--red-3)] p-3.5 text-[length:var(--text-body)] text-[var(--red-11)]"
              >
                {ordersError}
              </div>
            ) : null}

            {ordersLoading && orders.length === 0 ? (
              <div className="mt-4 space-y-3">
                <div className="h-24 animate-pulse rounded-[var(--radius-container)] bg-ink-3" />
                <div className="h-24 animate-pulse rounded-[var(--radius-container)] bg-ink-3" />
              </div>
            ) : orders.length === 0 ? (
              <div className="mt-4 rounded-[var(--radius-container)] bg-ink-2 p-6 text-center">
                <p className="text-[length:var(--text-body)] font-medium text-ink-12">
                  Belum ada pesanan di akun Anda.
                </p>
                <p className="mt-1 text-[length:var(--text-meta)] text-ink-11">
                  Pesanan yang Anda buat saat sudah masuk akan tampil otomatis di sini beserta status pembayarannya.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                  <Link
                    href="/katalog"
                    className="inline-flex h-[var(--control-h)] items-center rounded-[var(--radius-control)] bg-[var(--fg-rose)] px-4 text-[length:var(--text-meta)] font-medium text-[var(--fg-rose-fg)] hover:bg-[var(--fg-rose-hover)]"
                  >
                    Lihat katalog
                  </Link>
                </div>
              </div>
            ) : (
              <ul className="mt-4 space-y-3">
                {orders.map((order) => {
                  const payMeta =
                    PAYMENT_STATUS_META[order.paymentStatus] ??
                    PAYMENT_STATUS_META.Pending;
                  const ordMeta =
                    ORDER_STATUS_META[order.orderStatus] ??
                    ORDER_STATUS_META.Pending;
                  const grandTotal = order.totalPrice + (order.shippingFee ?? 0);

                  return (
                    <li
                      key={order.id}
                      className="hairline-frame rounded-[var(--radius-container)] bg-ink-2 p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="tabular-nums font-mono text-[length:var(--text-body)] font-semibold text-ink-12">
                            {order.orderNumber}
                          </p>
                          <p className="text-[length:var(--text-meta)] text-ink-10">
                            Dipesan {formatDateTimeId(order.createdAt)} · Jadwal{" "}
                            {formatDateId(order.deliveryDate)}
                            {order.deliveryTimeSlot
                              ? ` · ${formatTimeSlotLabel(order.deliveryTimeSlot)}`
                              : ""}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {order.hasPaymentProof &&
                          order.paymentStatus === "Pending" &&
                          order.orderStatus !== "Cancelled" ? (
                            <PillBadge tone="blue">Bukti terkirim</PillBadge>
                          ) : null}
                          <PillBadge tone={payMeta.tone}>{payMeta.label}</PillBadge>
                        </div>
                      </div>

                      <p className="mt-2.5 text-[length:var(--text-body)] text-ink-12">
                        {order.firstItemName}
                        {order.itemsCount > 1
                          ? ` (+${order.itemsCount - 1} item lainnya)`
                          : ""}
                      </p>

                      {order.orderStatus === "Pending" &&
                      order.paymentStatus === "Pending" &&
                      order.paymentExpiresAt ? (
                        <p className="mt-1.5 tabular-nums text-[length:var(--text-meta)] text-[var(--amber-11)]">
                          Batas pembayaran: {formatDateTimeId(order.paymentExpiresAt)}
                        </p>
                      ) : order.orderStatus === "Cancelled" && order.cancelReason ? (
                        <p className="mt-1.5 text-[length:var(--text-meta)] text-ink-10">
                          Alasan batal: {order.cancelReason}
                        </p>
                      ) : null}

                      <div className="hairline-t mt-3 flex flex-wrap items-center justify-between gap-3 pt-2.5">
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="tabular-nums text-[length:var(--text-body)] font-semibold text-[var(--fg-rose-text)]">
                            {formatRupiah(grandTotal)}
                          </span>
                          <StatusDot
                            tone={ordMeta.tone}
                            ping={ordMeta.ping}
                            muted={order.orderStatus === "Cancelled"}
                            label={ordMeta.label}
                          />
                        </div>

                        <Link
                          href={`/pesanan/${encodeURIComponent(order.orderNumber)}?t=${encodeURIComponent(order.accessToken)}`}
                          className="inline-flex items-center gap-1 text-[length:var(--text-meta)] font-medium text-[var(--fg-rose-text)] hover:text-[var(--fg-rose)]"
                        >
                          <span>
                            {order.orderStatus === "Pending" &&
                            order.paymentStatus === "Pending" &&
                            !order.hasPaymentProof
                              ? "Bayar & unggah bukti"
                              : "Pantau status & nota"}
                          </span>
                          <ArrowForwardRoundedIcon style={{ fontSize: 15 }} aria-hidden="true" />
                        </Link>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        {/* Profil & Data Pengiriman */}
        <aside aria-labelledby="account-profile-heading" className="lg:col-span-5">
          <form
            onSubmit={handleSaveProfile}
            noValidate
            className="surface-raised space-y-4 rounded-[var(--radius-feature)] border-[0.5px] border-[var(--line)] bg-[var(--raised)] p-5 shadow-[var(--shadow-card)] md:p-6"
          >
            <div>
              <h2
                id="account-profile-heading"
                className="text-[length:var(--text-title)] font-semibold text-ink-12"
              >
                Profil &amp; data checkout
              </h2>
              <p className="mt-1 text-[length:var(--text-meta)] text-ink-11">
                Data ini akan terisi otomatis saat Anda melakukan checkout berikutnya.
              </p>
            </div>

            {profileError ? (
              <div
                role="alert"
                className="rounded-[var(--radius-control)] bg-[var(--red-3)] p-3 text-[length:var(--text-meta)] text-[var(--red-11)]"
              >
                {profileError}
              </div>
            ) : null}

            <div className="flex flex-col gap-1.5">
              <label htmlFor="prof-name" className="text-[length:var(--text-body)] font-medium text-ink-12">
                Nama lengkap
              </label>
              <input
                id="prof-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                readOnly={savingProfile}
                className="h-[var(--control-h)] rounded-[var(--radius-control)] border-0 bg-ink-3 px-3 text-[length:var(--text-field)] text-ink-12 focus:bg-ink-4 focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="prof-whatsapp" className="text-[length:var(--text-body)] font-medium text-ink-12">
                Nomor WhatsApp aktif
              </label>
              <input
                id="prof-whatsapp"
                type="tel"
                inputMode="tel"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                readOnly={savingProfile}
                placeholder="081234567890"
                className="h-[var(--control-h)] rounded-[var(--radius-control)] border-0 bg-ink-3 px-3 text-[length:var(--text-field)] text-ink-12 focus:bg-ink-4 focus:outline-none"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="prof-address" className="text-[length:var(--text-body)] font-medium text-ink-12">
                Alamat pengiriman utama <span className="font-normal text-ink-10">(opsional)</span>
              </label>
              <textarea
                id="prof-address"
                rows={3}
                maxLength={300}
                value={defaultAddress}
                onChange={(e) => setDefaultAddress(e.target.value)}
                readOnly={savingProfile}
                placeholder="Contoh: Jl. Melati No. 12, Kec. Coblong, Bandung"
                className="min-h-20 rounded-[var(--radius-control)] border-0 bg-ink-3 px-3 py-2 text-[length:var(--text-field)] text-ink-12 placeholder:text-ink-10 focus:bg-ink-4 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex h-[var(--control-h)] w-full items-center justify-center rounded-[var(--radius-control)] bg-[var(--fg-rose)] px-4 text-[length:var(--text-body)] font-medium text-[var(--fg-rose-fg)] shadow-[var(--fg-cta-glow)] transition-colors hover:bg-[var(--fg-rose-hover)] disabled:opacity-60"
            >
              {savingProfile ? "Menyimpan…" : "Simpan profil"}
            </button>
          </form>
        </aside>
      </div>
    </div>
  );
}
