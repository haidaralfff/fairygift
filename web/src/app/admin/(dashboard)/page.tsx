"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import { useAdminAuth } from "@/components/admin/admin-auth-provider";
import { StatusDot } from "@/components/ui/status-dot";
import {
  ORDER_STATUS_LIST,
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
} from "@/lib/constants";
import { formatDateId, formatRupiah } from "@/lib/format";
import type { Order, OrderStatus } from "@/types/domain";

const SECTION_HEADING =
  "text-[length:var(--text-title)] font-semibold leading-[var(--leading-title)] text-ink-12";
const SECTION_LINK =
  "touch-target text-[length:var(--text-body)] text-ink-11 underline decoration-[var(--ink-7)] underline-offset-4 transition-colors hover:text-ink-12";

interface OverviewResponse {
  metrics: {
    totalOrders: number;
    pendingPayments: number;
    processingOrders: number;
    verifiedRevenue: number;
  };
  statusDistribution: Record<OrderStatus, number>;
  recentOrders: Order[];
  upcomingOrders?: Order[];
}

export default function AdminOverviewPage() {
  const { user, adminFetch } = useAdminAuth();
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  function loadOverview() {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    adminFetch("/api/admin/overview")
      .then(async (res) => {
        if (!res.ok) throw new Error("Gagal memuat ringkasan.");
        return res.json();
      })
      .then((json) => setData(json))
      .catch((err) => setError(err instanceof Error ? err.message : "Gagal memuat."))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    loadOverview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const metrics = data?.metrics ?? {
    totalOrders: 0,
    pendingPayments: 0,
    processingOrders: 0,
    verifiedRevenue: 0,
  };

  const dist = data?.statusDistribution ?? {
    Pending: 0,
    Processing: 0,
    Ready: 0,
    Completed: 0,
    Cancelled: 0,
  };


  const upcomingOrders = data?.upcomingOrders ?? [];

  if (error && !data) {
    return (
      <div className="mx-auto max-w-[1200px] p-4 md:p-6">
        <div role="alert" className="rounded-[var(--radius-container)] bg-ink-2 p-10 text-center">
          <p className="text-[length:var(--text-body)] text-ink-12">{error}</p>
          <button
            type="button"
            onClick={loadOverview}
            className="mt-4 inline-flex h-[var(--control-h)] items-center rounded-[var(--radius-control)] bg-[var(--raised)] px-4 text-[length:var(--text-body)] text-ink-12 shadow-[var(--shadow-button)] hover:bg-ink-3"
          >
            Coba lagi
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1200px] space-y-10 p-4 md:p-6">
      {/* Tugas utama: pembayaran yang menunggu dicek */}
      <section
        aria-label="Ringkasan toko"
        className="hairline-b flex flex-col gap-6 pb-7 lg:flex-row lg:items-center lg:justify-between"
      >
        {loading ? (
          <div className="h-10 w-72 max-w-full animate-pulse rounded-[var(--radius-control)] bg-ink-3" />
        ) : (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <p className="text-[26px] font-semibold leading-[1.2] tracking-[-0.02em] text-ink-12">
              {metrics.pendingPayments > 0 ? (
                <>
                  <span className="tabular-nums">{metrics.pendingPayments}</span> pembayaran perlu dicek
                </>
              ) : (
                "Semua pembayaran sudah dicek"
              )}
            </p>
            {metrics.pendingPayments > 0 ? (
              <Link
                href="/admin/pembayaran"
                className="inline-flex h-[var(--control-h)] items-center rounded-[var(--radius-control)] bg-[var(--primary-bg)] px-4 text-[length:var(--text-body)] font-medium text-[var(--primary-fg)] shadow-[var(--shadow-primary)] transition-colors hover:bg-[var(--primary-hover)]"
              >
                Periksa
              </Link>
            ) : null}
          </div>
        )}

        <dl className="flex flex-wrap gap-x-8 gap-y-3">
          <div>
            <dt className="text-[length:var(--text-meta)] text-ink-11">Total pesanan</dt>
            <dd className="tabular-nums text-[length:var(--text-title)] font-semibold text-ink-12">
              {loading ? "…" : metrics.totalOrders}
            </dd>
          </div>
          <div>
            <dt className="text-[length:var(--text-meta)] text-ink-11">Pemasukan lunas</dt>
            <dd className="tabular-nums text-[length:var(--text-title)] font-semibold text-ink-12">
              {loading ? "…" : formatRupiah(metrics.verifiedRevenue)}
            </dd>
          </div>
        </dl>
      </section>

      <div className="grid grid-cols-1 gap-x-12 gap-y-10 lg:grid-cols-12">
        <section aria-labelledby="upcoming-heading" className="lg:col-span-8">
          <div className="flex items-baseline justify-between gap-4">
            <h2 id="upcoming-heading" className={SECTION_HEADING}>
              Jadwal terdekat
            </h2>
            <Link href="/admin/pesanan?sort=deadline" className={SECTION_LINK}>
              Lihat semua
            </Link>
          </div>

          {loading ? (
            <div className="mt-3 h-44 animate-pulse rounded-[var(--radius-container)] bg-ink-3" />
          ) : upcomingOrders.length === 0 ? (
            <p className="hairline-t mt-3 py-5 text-[length:var(--text-body)] text-ink-11">
              Tidak ada pesanan yang menunggu dikirim.
            </p>
          ) : (
            <ul className="mt-3 divide-y-[0.5px] divide-[var(--line)] border-y-[0.5px] border-[var(--line)]">
              {upcomingOrders.map((ord) => {
                const ordMeta = ORDER_STATUS_META[ord.orderStatus];
                return (
                  <li key={ord.id}>
                    <Link
                      href={`/admin/pesanan?open=${encodeURIComponent(ord.id)}`}
                      className="-mx-2 flex items-center justify-between gap-4 rounded-[var(--radius-control)] px-2 py-3 transition-colors hover:bg-ink-2"
                    >
                      <span className="min-w-0">
                        <span className="tabular-nums block text-[length:var(--text-body)] font-medium text-ink-12">
                          {formatDateId(ord.customer.deliveryDate)}
                        </span>
                        <span className="block truncate text-[length:var(--text-meta)] text-ink-11">
                          {ord.customer.buyerName} ·{" "}
                          {ord.customer.deliveryMethod === "delivery" ? "Diantar" : "Diambil"}
                        </span>
                      </span>
                      <span className="shrink-0">
                        <StatusDot tone={ordMeta.tone} label={ordMeta.label} />
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-labelledby="status-dist-heading" className="lg:col-span-4">
          <h2 id="status-dist-heading" className={SECTION_HEADING}>
            Status pesanan
          </h2>

          {loading ? (
            <div className="mt-3 h-44 animate-pulse rounded-[var(--radius-container)] bg-ink-3" />
          ) : (
            <ul className="mt-3 border-t-[0.5px] border-[var(--line)] pt-1.5">
              {ORDER_STATUS_LIST.map((st) => {
                const meta = ORDER_STATUS_META[st];
                return (
                  <li key={st}>
                    <Link
                      href={`/admin/pesanan?orderStatus=${encodeURIComponent(st)}`}
                      className="-mx-2 flex min-h-9 items-center justify-between gap-3 rounded-[var(--radius-control)] px-2 transition-colors hover:bg-ink-2 max-md:min-h-11"
                    >
                      <StatusDot tone={meta.tone} label={meta.label} />
                      <span className="tabular-nums text-[length:var(--text-body)] font-medium text-ink-12">
                        {dist[st] ?? 0}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <section aria-labelledby="recent-orders-heading">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="recent-orders-heading" className={SECTION_HEADING}>
            Pesanan terbaru
          </h2>
          <Link href="/admin/pesanan" className={SECTION_LINK}>
            Lihat semua
          </Link>
        </div>

        {loading ? (
          <div className="mt-3 h-56 animate-pulse rounded-[var(--radius-container)] bg-ink-3" />
        ) : !data || data.recentOrders.length === 0 ? (
          <p className="hairline-t mt-3 py-5 text-[length:var(--text-body)] text-ink-11">
            Belum ada pesanan masuk.
          </p>
        ) : (
          <div className="relative mt-3 overflow-x-auto rounded-[var(--radius-container)] border-[0.5px] border-[var(--line)]">
            <table className="w-full min-w-[640px] border-collapse whitespace-nowrap text-left">
              <thead>
                <tr className="hairline-b h-[var(--row-h)] bg-ink-2 text-[length:var(--text-meta)] text-ink-11">
                  <th scope="col" className="px-3.5">Pesanan</th>
                  <th scope="col" className="px-3.5">Pelanggan</th>
                  <th scope="col" className="px-3.5">Pembayaran</th>
                  <th scope="col" className="px-3.5">Status</th>
                  <th scope="col" className="px-3.5 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y-[0.5px] divide-[var(--line)] text-[length:var(--text-body)]">
                {data.recentOrders.map((ord) => {
                  const payMeta = PAYMENT_STATUS_META[ord.paymentStatus];
                  const ordMeta = ORDER_STATUS_META[ord.orderStatus];
                  return (
                    <tr
                      key={ord.id}
                      className={`h-11 bg-[var(--raised)] transition-colors hover:bg-ink-2 ${
                        ord.orderStatus === "Cancelled" ? "opacity-55" : ""
                      }`}
                    >
                      <td className="px-3.5">
                        <Link
                          href={`/admin/pesanan?open=${encodeURIComponent(ord.id)}`}
                          className="touch-target tabular-nums font-medium text-ink-12 underline decoration-[var(--ink-7)] underline-offset-4 hover:decoration-current"
                        >
                          {ord.orderNumber}
                        </Link>
                      </td>
                      <td
                        className="max-w-[28ch] truncate px-3.5 text-ink-11"
                        title={ord.customer.buyerName}
                      >
                        {ord.customer.buyerName}
                      </td>
                      <td className="px-3.5">
                        <StatusDot tone={payMeta.tone} label={payMeta.label} />
                      </td>
                      <td className="px-3.5">
                        <StatusDot tone={ordMeta.tone} label={ordMeta.label} />
                      </td>
                      <td className="tabular-nums px-3.5 text-right text-ink-12">
                        {formatRupiah(ord.totalPrice)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
