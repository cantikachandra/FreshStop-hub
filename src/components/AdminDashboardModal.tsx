import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Power,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import {
  authorityLabelId,
  elapsedMinutesSince,
  formatRupiah,
  formatTimeShort,
  statusLabelId,
} from '../lib/format.ts';
import type { HubStateSnapshot } from '../types.ts';

interface AdminDashboardModalProps {
  hubState: HubStateSnapshot;
  onClose: () => void;
  onStateChange: (state: HubStateSnapshot) => void;
}

type AdminTab = 'booths' | 'supply' | 'tickets' | 'ai_log';

export function AdminDashboardModal({
  hubState,
  onClose,
  onStateChange,
}: AdminDashboardModalProps) {
  const [tab, setTab] = useState<AdminTab>('booths');
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; isError?: boolean } | null>(null);
  const [minTariffInput, setMinTariffInput] = useState<string>(
    String(hubState.demandPricing.minShowerTariff),
  );
  const [maxTariffInput, setMaxTariffInput] = useState<string>(
    String(hubState.demandPricing.maxShowerTariff),
  );
  const [refundDrafts, setRefundDrafts] = useState<Record<string, string>>({});

  const showers = hubState.zones.filter((z) => z.kind === 'shower');
  const activeWaitlist = hubState.waitlist.filter((w) => w.status === 'waiting' || w.status === 'otw');

  const runAction = async (key: string, fn: () => Promise<HubStateSnapshot>, successMsg: string) => {
    setBusyKey(key);
    setNotice(null);
    try {
      const next = await fn();
      onStateChange(next);
      setNotice({ text: successMsg });
    } catch (err) {
      setNotice({
        text: err instanceof Error ? err.message : 'Operasi gagal diproses.',
        isError: true,
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleRunAiCycle = async () => {
    setBusyKey('ai-cycle');
    setNotice(null);
    try {
      const res = await api.adminRunAiCycle();
      onStateChange(res.state);
      setNotice({
        text: `Siklus AI selesai (${res.toolsUsed.length} panggilan sub-agen): ${res.reply.slice(0, 180)}`,
      });
    } catch (err) {
      setNotice({
        text: err instanceof Error ? err.message : 'Gagal menjalankan siklus AI Gemini.',
        isError: true,
      });
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#005864]/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Dashboard Operasional Admin FreshHub"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.98 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="hud-glass fresh-scroll flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl text-[#00717D] dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200/80 p-6 pb-4 dark:border-slate-700/80">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">Dashboard Operasional &amp; AI Control</h2>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
              Kendali Human-in-the-Loop · Verifikasi bilik, persetujuan stok &amp; diskon (maks 20%).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busyKey === 'fallback'}
              onClick={() =>
                runAction(
                  'fallback',
                  async () => (await api.adminSetManualFallback(!hubState.manualFallback)).state,
                  hubState.manualFallback
                    ? 'Mode AI Orkestrator diaktifkan kembali.'
                    : 'Mode Manual (Fallback) aktif — semua otomatisasi AI dijeda.',
                )
              }
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                hubState.manualFallback
                  ? 'border-amber-400 bg-amber-100 text-amber-900 dark:border-amber-600 dark:bg-amber-950/70 dark:text-amber-200'
                  : 'border-slate-300 bg-white text-[#00717D] hover:border-[#00EFEA] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100'
              }`}
            >
              <Power className="h-3.5 w-3.5" />
              {hubState.manualFallback ? 'Manual Fallback: AKTIF' : 'Mode Manual (Fallback)'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-200/70 hover:text-[#00717D] dark:text-slate-300 dark:hover:bg-white/10"
              aria-label="Tutup dashboard admin"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 gap-3 border-b border-slate-200/70 bg-slate-50/70 px-6 py-3 text-xs sm:grid-cols-4 dark:border-slate-800 dark:bg-[#084A58]/50">
          <div>
            <span className="text-slate-500 dark:text-slate-400">Bilik Tersedia</span>
            <p className="font-mono-num text-lg font-bold text-emerald-700 dark:text-emerald-400">
              {hubState.summary.showersAvailable} / 8
            </p>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400">Sedang Dibersihkan</span>
            <p className="font-mono-num text-lg font-bold text-amber-700 dark:text-amber-400">
              {hubState.summary.showersCleaning}
            </p>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400">Menunggu Persetujuan</span>
            <p className="font-mono-num text-lg font-bold text-[#009DA8] dark:text-[#00DDD6]">
              {hubState.summary.pendingApprovals}
            </p>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400">Tiket Eskalasi Terbuka</span>
            <p className="font-mono-num text-lg font-bold text-red-700 dark:text-red-400">
              {hubState.summary.openTickets}
            </p>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-200/80 px-6 pt-3 dark:border-slate-700/80">
          {(
            [
              ['booths', 'Dasbor & Kebersihan'],
              ['supply', 'Stok & Harga'],
              ['tickets', `Komplain & Rating (${hubState.summary.openTickets})`],
              ['ai_log', 'AI Orchestrator Log'],
            ] as Array<[AdminTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`whitespace-nowrap border-b-2 px-3.5 py-2.5 text-sm font-semibold transition ${
                tab === id
                  ? 'border-[#00C8C4] text-[#00717D] dark:border-[#00EFEA] dark:text-white'
                  : 'border-transparent text-slate-500 hover:text-[#00717D] dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="fresh-scroll flex-1 overflow-y-auto p-6">
          {notice && (
            <div
              className={`mb-4 flex items-start gap-2 rounded-xl px-4 py-2.5 text-xs font-medium ${
                notice.isError
                  ? 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                  : 'bg-cyan-50 text-[#00717D] dark:bg-[#007B8A]/45 dark:text-cyan-100'
              }`}
            >
              {notice.isError ? (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#009DA8] dark:text-[#00DDD6]" />
              )}
              <span>{notice.text}</span>
            </div>
          )}

          {tab === 'booths' && (
            <div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {showers.map((booth) => {
                const elapsed = booth.status === 'cleaning' ? elapsedMinutesSince(booth.cleaningStartedAt) : 0;
                const overdue = booth.status === 'cleaning' && (booth.cleaningEscalated || elapsed >= 5);
                return (
                  <div
                    key={booth.id}
                    className={`flex flex-col justify-between rounded-xl border p-4 ${
                      overdue
                        ? 'border-red-300 bg-red-50/70 dark:border-red-800 dark:bg-red-950/30'
                        : 'border-slate-200 bg-white/85 dark:border-slate-700/80 dark:bg-[#084A58]/70'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-base font-bold">{booth.shortLabel}</h3>
                        <span
                          className={`text-xs font-semibold ${
                            booth.status === 'available'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : booth.status === 'cleaning'
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-red-700 dark:text-red-400'
                          }`}
                        >
                          {statusLabelId(booth.status)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] font-medium text-[#009DA8] dark:text-[#00DDD6]">
                        {booth.gender === 'female' ? 'Wanita' : 'Pria'} ·{' '}
                        {booth.bookingMode === 'advance' ? 'Booking Tanggal' : 'Walk-In'}
                      </p>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {booth.status === 'occupied'
                          ? `Pengguna: ${booth.currentUserName ?? 'Pelanggan'}`
                          : booth.status === 'cleaning'
                            ? `Durasi sanitasi: ${elapsed} mnt${overdue ? ' (SLA lewat!)' : ''}`
                            : `Terakhir bersih: ${booth.lastCleanedBy ?? 'Petugas'}`}
                      </p>
                    </div>

                    <div className="mt-4 flex flex-col gap-1.5">
                      {booth.status === 'cleaning' && (
                        <button
                          type="button"
                          disabled={busyKey === `ready-${booth.id}`}
                          onClick={() =>
                            runAction(
                              `ready-${booth.id}`,
                              async () => (await api.adminVerifyReady(booth.id)).state,
                              `${booth.shortLabel} diverifikasi Siap oleh petugas dan kini Tersedia.`,
                            )
                          }
                          className="w-full rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                        >
                          Verifikasi &quot;Siap&quot;
                        </button>
                      )}
                      {booth.status === 'occupied' && (
                        <button
                          type="button"
                          disabled={busyKey === `finish-${booth.id}`}
                          onClick={() =>
                            runAction(
                              `finish-${booth.id}`,
                              async () => (await api.adminFinishSession(booth.id)).state,
                              `Sesi ${booth.shortLabel} selesai. Tiket pembersihan otomatis dibuat.`,
                            )
                          }
                          className="w-full rounded-lg bg-amber-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-amber-700 disabled:opacity-60"
                        >
                          Selesaikan Sesi → Bersihkan
                        </button>
                      )}
                      {booth.status === 'available' && (
                        <button
                          type="button"
                          disabled={busyKey === `sla-${booth.id}`}
                          onClick={() =>
                            runAction(
                              `sla-${booth.id}`,
                              async () => (await api.adminSimulateSla(booth.id)).state,
                              `Simulasi SLA > 5 menit dipicu pada ${booth.shortLabel}. AI menolak auto-ready.`,
                            )
                          }
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-white/10"
                        >
                          Uji Eskalasi SLA &gt; 5 mnt
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
              </div>
              <div className="mt-6 grid gap-4 lg:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-white/85 p-4 dark:border-slate-700/80 dark:bg-[#084A58]/70">
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="text-sm font-bold">Antrean Daftar Tunggu Aktif</h3>
                    <span className="font-mono-num text-xs font-semibold text-[#009DA8] dark:text-[#00DDD6]">
                      {activeWaitlist.length} orang
                    </span>
                  </div>
                  {activeWaitlist.length === 0 ? (
                    <p className="text-xs text-slate-500">Tidak ada pelanggan di daftar tunggu.</p>
                  ) : (
                    <div className="space-y-2">
                      {activeWaitlist.map((wl, idx) => (
                        <div
                          key={wl.id}
                          className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-700"
                        >
                          <div>
                            <p className="font-semibold">
                              #{idx + 1} {wl.userName} ({wl.gender === 'female' ? 'Wanita' : 'Pria'})
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {wl.status === 'otw'
                                ? `Sedang Berangkat (ETA ${wl.etaMinutes ?? 10} mnt)`
                                : 'Menunggu slot kosong'}
                            </p>
                          </div>
                          <span className="font-mono-num text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                            {wl.status === 'otw' ? 'OTW' : 'Antre'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-slate-200 bg-white/85 p-4 dark:border-slate-700/80 dark:bg-[#084A58]/70">
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="text-sm font-bold">Pesanan Terbaru</h3>
                    <span className="font-mono-num text-xs font-semibold text-[#009DA8] dark:text-[#00DDD6]">
                      {hubState.bookings.length} total
                    </span>
                  </div>
                  <div className="space-y-2">
                    {hubState.bookings.slice(0, 4).map((bk) => (
                      <div
                        key={bk.id}
                        className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-700"
                      >
                        <div>
                          <p className="font-semibold">
                            {bk.userName} · {bk.zoneName}
                          </p>
                          <p className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                            {bk.code} · {bk.bookingDate} {bk.bookingTimeSlot}
                          </p>
                        </div>
                        <span className="font-mono-num font-bold text-[#009DA8] dark:text-[#00DDD6]">
                          {bk.paidWithFreshPass && bk.finalPrice === 0
                            ? 'FreshPass'
                            : formatRupiah(bk.finalPrice)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'supply' && (
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="space-y-4">
                <h3 className="text-base font-bold">Draf Pesanan Stok (Agen Stok &amp; Pasok)</h3>
                <div className="space-y-2.5">
                  {hubState.restockDrafts.map((draft) => (
                    <div
                      key={draft.id}
                      className="rounded-xl border border-slate-200 bg-white/85 p-4 dark:border-slate-700/80 dark:bg-[#084A58]/70"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-bold">
                            {draft.itemName} (+{draft.suggestedQty} {draft.unit})
                          </h4>
                          <p className="font-mono-num text-xs text-slate-500 dark:text-slate-400">
                            Est. biaya {formatRupiah(draft.estimatedCost)} · {draft.status === 'pending' ? 'Menunggu Persetujuan' : draft.status === 'approved' ? 'Disetujui' : 'Ditolak'}
                          </p>
                        </div>
                      </div>
                      <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{draft.reason}</p>
                      {draft.status === 'pending' && (
                        <div className="mt-3 flex gap-2">
                          <button
                            type="button"
                            disabled={busyKey === `rst-ok-${draft.id}`}
                            onClick={() =>
                              runAction(
                                `rst-ok-${draft.id}`,
                                async () => (await api.adminReviewRestock(draft.id, 'approved')).state,
                                `Restock ${draft.itemName} disetujui dan stok otomatis diperbarui.`,
                              )
                            }
                            className="rounded-lg bg-[#00DDD6] px-3 py-1.5 text-xs font-semibold text-[#033338] hover:bg-[#00EFEA] dark:bg-[#00EFEA] dark:text-[#033338]"
                          >
                            Setujui Restock
                          </button>
                          <button
                            type="button"
                            disabled={busyKey === `rst-no-${draft.id}`}
                            onClick={() =>
                              runAction(
                                `rst-no-${draft.id}`,
                                async () => (await api.adminReviewRestock(draft.id, 'rejected')).state,
                                `Draf restock ${draft.itemName} ditolak.`,
                              )
                            }
                            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                          >
                            Tolak
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <div className="pt-2">
                  <h4 className="mb-2 text-sm font-bold">Stok Real-Time</h4>
                  <div className="space-y-2">
                    {hubState.inventory.map((inv) => {
                      const pct = Math.min(100, Math.round((inv.stock / inv.maxCapacity) * 100));
                      const low = inv.stock <= inv.minThreshold;
                      return (
                        <div key={inv.id} className="text-xs">
                          <div className="mb-1 flex justify-between">
                            <span className="font-medium">{inv.name}</span>
                            <span className={`font-mono-num ${low ? 'font-bold text-red-600 dark:text-red-400' : 'text-slate-500 dark:text-slate-400'}`}>
                              {inv.stock} / {inv.maxCapacity} {inv.unit}
                            </span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                            <div
                              className={`h-full rounded-full ${low ? 'bg-red-500' : 'bg-[#00CFCB] dark:bg-[#00EFEA]'}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div className="rounded-xl border border-cyan-300/75 bg-cyan-50/75 p-4 dark:border-cyan-400/40 dark:bg-[#007B8A]/30">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold">Algoritma Harga Keramaian (Live)</h3>
                      <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                        {hubState.demandPricing.formulaNote}
                      </p>
                    </div>
                    <span className="font-mono-num text-lg font-bold text-[#009DA8] dark:text-[#00DDD6]">
                      {hubState.demandPricing.adjustmentPercent > 0
                        ? `+${hubState.demandPricing.adjustmentPercent}%`
                        : `${hubState.demandPricing.adjustmentPercent}%`}
                    </span>
                  </div>
                  <p className="font-mono-num mt-2 text-xs text-slate-700 dark:text-slate-200">
                    Okupansi: <strong>{hubState.demandPricing.crowdPercent}%</strong> ({hubState.demandPricing.tierLabel}) · Smart Shower:{' '}
                    <strong>{formatRupiah(hubState.demandPricing.effectiveShowerPrice)}</strong>
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {(
                      [
                        ['Otomatis', null],
                        ['Sepi 20%', 20],
                        ['Normal 55%', 55],
                        ['Ramai 78%', 78],
                        ['Puncak 92%', 92],
                      ] as Array<[string, number | null]>
                    ).map(([label, val]) => (
                      <button
                        key={label}
                        type="button"
                        disabled={busyKey === `crowd-${label}`}
                        onClick={() =>
                          runAction(
                            `crowd-${label}`,
                            async () => (await api.adminSetCrowdOverride(val)).state,
                            val === null
                              ? 'Algoritma harga dikembalikan ke sensor okupansi real-time.'
                              : `Simulasi keramaian disetel ke ${val}% — harga katalog otomatis disesuaikan.`,
                          )
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#00717D] hover:border-[#00C8C4] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <div className="mt-3 border-t border-cyan-200/85 pt-3 dark:border-cyan-400/35">
                    <p className="mb-1.5 text-[11px] font-bold">
                      Atur Batas Tarif Mandi (Min–Maks)
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="flex items-center gap-1 text-[11px]">
                        <span>Min Rp</span>
                        <input
                          type="number"
                          step={500}
                          min={10000}
                          max={50000}
                          value={minTariffInput}
                          onChange={(e) => setMinTariffInput(e.target.value)}
                          className="font-mono-num w-24 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-[#00717D] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                        />
                      </label>
                      <label className="flex items-center gap-1 text-[11px]">
                        <span>Maks Rp</span>
                        <input
                          type="number"
                          step={500}
                          min={10000}
                          max={60000}
                          value={maxTariffInput}
                          onChange={(e) => setMaxTariffInput(e.target.value)}
                          className="font-mono-num w-24 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-[#00717D] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                        />
                      </label>
                      <button
                        type="button"
                        disabled={busyKey === 'tariff-bounds'}
                        onClick={() => {
                          const minVal = Number(minTariffInput);
                          const maxVal = Number(maxTariffInput);
                          if (!Number.isFinite(minVal) || !Number.isFinite(maxVal) || maxVal < minVal) {
                            setNotice({
                              text: 'Tarif Maks harus lebih besar atau sama dengan Tarif Min.',
                              isError: true,
                            });
                            return;
                          }
                          runAction(
                            'tariff-bounds',
                            async () => (await api.adminSetTariffBounds(minVal, maxVal)).state,
                            `Batas tarif mandi diperbarui ke ${formatRupiah(minVal)}–${formatRupiah(maxVal)}.`,
                          );
                        }}
                        className="rounded-lg bg-[#00DDD6] px-3 py-1.5 text-[11px] font-semibold text-[#033338] hover:bg-[#00EFEA] dark:bg-[#00EFEA] dark:text-[#033338]"
                      >
                        Simpan Batas Tarif
                      </button>
                    </div>
                  </div>
                </div>

                <h3 className="text-base font-bold">Usulan Diskon Dinamis (Batas Maks 20%)</h3>
                <div className="space-y-2.5">
                  {hubState.pricingProposals.map((prc) => (
                    <div
                      key={prc.id}
                      className="rounded-xl border border-slate-200 bg-white/85 p-4 dark:border-slate-700/80 dark:bg-[#084A58]/70"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-bold">{prc.title}</h4>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {prc.timeWindow} · {prc.status === 'pending' ? 'Menunggu Persetujuan' : prc.status === 'approved' ? 'AKTIF' : 'Ditolak'}
                          </p>
                        </div>
                        <span className="font-mono-num text-xl font-bold text-[#009DA8] dark:text-[#00DDD6]">
                          -{prc.discountPercent}%
                        </span>
                      </div>
                      <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{prc.reason}</p>
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        Berlaku: {prc.targetCategory}
                      </p>
                      {prc.status === 'pending' && (
                        <div className="mt-3 flex gap-2">
                          <button
                            type="button"
                            disabled={busyKey === `prc-ok-${prc.id}`}
                            onClick={() =>
                              runAction(
                                `prc-ok-${prc.id}`,
                                async () => (await api.adminReviewPricing(prc.id, 'approved')).state,
                                `Promo "${prc.title}" disetujui dan langsung aktif di katalog booking.`,
                              )
                            }
                            className="rounded-lg bg-[#00DDD6] px-3 py-1.5 text-xs font-semibold text-[#033338] hover:bg-[#00EFEA] dark:bg-[#00EFEA] dark:text-[#033338]"
                          >
                            Setujui &amp; Aktifkan Promo
                          </button>
                          <button
                            type="button"
                            disabled={busyKey === `prc-no-${prc.id}`}
                            onClick={() =>
                              runAction(
                                `prc-no-${prc.id}`,
                                async () => (await api.adminReviewPricing(prc.id, 'rejected')).state,
                                `Usulan promo "${prc.title}" ditolak.`,
                              )
                            }
                            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                          >
                            Tolak
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'tickets' && (
            <div className="space-y-5">
              {/* Customer Ratings Overview */}
              <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 p-4 dark:border-amber-800/70 dark:bg-amber-950/30">
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-sm font-bold">Ringkasan Rating Pelanggan</h3>
                  <span className="font-mono-num text-base font-bold text-amber-700 dark:text-amber-300">
                    ★ {hubState.summary.averageRating.toFixed(1)} / 5.0 ({hubState.ratings.length} ulasan)
                  </span>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {hubState.ratings.slice(0, 4).map((rt) => (
                    <div
                      key={rt.id}
                      className="rounded-lg border border-amber-200/70 bg-white/85 px-3 py-2 text-xs dark:border-slate-700 dark:bg-[#084A58]/70"
                    >
                      <div className="flex justify-between font-semibold">
                        <span>{rt.userName}</span>
                        <span className="font-mono-num text-amber-600 dark:text-amber-400">
                          ★ {rt.stars}/5
                        </span>
                      </div>
                      <p className="mt-0.5 text-slate-600 dark:text-slate-300">{rt.comment}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="text-sm font-bold">Tiket Komplain &amp; Refund</h3>
                {hubState.tickets.length === 0 ? (
                  <p className="py-6 text-center text-sm text-slate-500">
                    Tidak ada tiket komplain saat ini.
                  </p>
                ) : (
                  hubState.tickets.map((tkt) => {
                    const refundStr = refundDrafts[tkt.id] ?? (tkt.category === 'refund' ? '15000' : '0');
                    return (
                      <div
                        key={tkt.id}
                        className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white/85 p-4 dark:border-slate-700/80 dark:bg-[#084A58]/70"
                      >
                        <div className="max-w-xl">
                          <p className="font-mono-num text-xs text-slate-500 dark:text-slate-400">
                            {tkt.id} · {tkt.category} ·{' '}
                            {tkt.severity === 'high' ? 'Prioritas Tinggi' : 'Menengah'} ·{' '}
                            {tkt.createdByAgent}
                          </p>
                          <h4 className="mt-1 text-sm font-bold">{tkt.userName}</h4>
                          <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                            {tkt.summary}
                          </p>
                          {tkt.resolutionNote && (
                            <p className="mt-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                              Resolusi: {tkt.resolutionNote}
                            </p>
                          )}
                        </div>
                        {tkt.status === 'open' ? (
                          <div className="flex flex-col items-end gap-2">
                            {tkt.userId && (
                              <label className="flex items-center gap-1.5 text-[11px] font-semibold">
                                <span>Refund Rp</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={500000}
                                  step={1000}
                                  value={refundStr}
                                  onChange={(e) =>
                                    setRefundDrafts((prev) => ({ ...prev, [tkt.id]: e.target.value }))
                                  }
                                  className="font-mono-num w-24 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-[#00717D] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                                />
                              </label>
                            )}
                            <button
                              type="button"
                              disabled={busyKey === `tkt-${tkt.id}`}
                              onClick={() => {
                                const amt = Math.max(0, Number(refundStr) || 0);
                                runAction(
                                  `tkt-${tkt.id}`,
                                  async () =>
                                    (
                                      await api.adminResolveTicket(
                                        tkt.id,
                                        amt > 0
                                          ? 'Diselesaikan & refund dikirim ke saldo pelanggan.'
                                          : 'Ditangani langsung oleh staf.',
                                        amt,
                                      )
                                    ).state,
                                  amt > 0
                                    ? `Tiket ${tkt.id} selesai & refund ${formatRupiah(amt)} dikirim ke saldo.`
                                    : `Tiket ${tkt.id} ditandai selesai.`,
                                );
                              }}
                              className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                            >
                              {Number(refundStr) > 0 ? 'Selesaikan & Kirim Refund' : 'Tandai Selesai'}
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                            Selesai
                          </span>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {tab === 'ai_log' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-300/75 bg-cyan-50/80 p-4 dark:border-cyan-400/40 dark:bg-[#007B8A]/30">
                <div className="flex items-start gap-2.5">
                  <Cpu className="mt-0.5 h-5 w-5 shrink-0 text-[#009DA8] dark:text-[#00DDD6]" />
                  <div>
                    <h3 className="text-sm font-bold">
                      Transparansi Multi-Agent Orchestrator (1 Orkestrator + 5 Sub-Agen)
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                      Setiap keputusan AI mencatat alasan, tool call, dan batas wewenang. Status bilik &amp; diskon tetap butuh verifikasi manusia.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busyKey === 'ai-cycle' || hubState.manualFallback}
                  onClick={handleRunAiCycle}
                  className="flex items-center gap-1.5 rounded-xl bg-[#00DDD6] px-3.5 py-2 text-xs font-semibold text-[#033338] transition hover:bg-[#00EFEA] disabled:opacity-50 dark:bg-[#00EFEA] dark:text-[#033338]"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${busyKey === 'ai-cycle' ? 'animate-spin' : ''}`} />
                  {busyKey === 'ai-cycle' ? 'Menjalankan Audit...' : 'Jalankan Siklus Audit AI'}
                </button>
              </div>

              <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white/85 dark:divide-slate-700/80 dark:border-slate-700/80 dark:bg-[#084A58]/70">
                {hubState.aiLogs.map((log) => (
                  <div key={log.id} className="p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#00717D] dark:text-[#00DDD6]">
                        {log.agent}
                        <span className="mx-1.5 text-slate-400">·</span>
                        <span
                          className={
                            log.authority === 'blocked_policy'
                              ? 'text-red-700 dark:text-red-400'
                              : log.authority === 'escalated'
                                ? 'text-amber-700 dark:text-amber-400'
                                : log.authority === 'awaiting_human'
                                  ? 'text-[#007F8C] dark:text-[#66FFF7]'
                                  : 'text-emerald-700 dark:text-emerald-400'
                          }
                        >
                          {authorityLabelId(log.authority)}
                        </span>
                      </span>
                      <span className="font-mono-num text-slate-500 dark:text-slate-400">
                        {formatTimeShort(log.timestamp)}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-bold">{log.action}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {log.reasoning}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Privacy note footer */}
        <div className="flex items-center justify-between border-t border-slate-200/80 px-6 py-3 text-xs text-slate-500 dark:border-slate-700/80 dark:text-slate-400">
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            Catatan Privasi: Seluruh bilik mandi FreshHub bebas kamera &amp; mikrofon.
          </span>
          <span className="hidden sm:inline">Batas diskon dinamis: maksimal 20%</span>
        </div>
      </motion.div>
    </div>
  );
}
