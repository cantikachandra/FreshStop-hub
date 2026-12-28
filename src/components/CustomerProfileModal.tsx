import { useState } from 'react';
import { motion } from 'framer-motion';
import { Award, CheckCircle2, Flame, Navigation, QrCode, ShieldCheck, Wallet, X } from 'lucide-react';
import { api } from '../lib/api.ts';
import { formatRupiah, formatTimeShort } from '../lib/format.ts';
import type { BookingRecord, HubStateSnapshot, PublicUser } from '../types.ts';

interface CustomerProfileModalProps {
  user: PublicUser;
  bookings: BookingRecord[];
  onClose: () => void;
  onUpdated: (user: PublicUser, state: HubStateSnapshot) => void;
  onOpenBooking: () => void;
  onLogout: () => void;
}

export function CustomerProfileModal({
  user,
  bookings,
  onClose,
  onUpdated,
  onOpenBooking,
  onLogout,
}: CustomerProfileModalProps) {
  const [selectedQr, setSelectedQr] = useState<BookingRecord | null>(
    bookings.find((b) => b.status === 'confirmed' || b.status === 'otw') ?? bookings[0] ?? null,
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleSubscribe = async () => {
    setBusyId('freshpass');
    setFeedback(null);
    try {
      const res = await api.subscribeFreshPass();
      onUpdated(res.user, res.state);
      setFeedback('FreshPass aktif! Kuota 8x mandi/bulan, handuk, dan loker 12 jam sudah tersedia.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Gagal mengaktifkan FreshPass.');
    } finally {
      setBusyId(null);
    }
  };

  const handleOtw = async (booking: BookingRecord) => {
    setBusyId(`otw-${booking.id}`);
    setFeedback(null);
    try {
      const res = await api.triggerOtw(booking.zoneId, 8);
      onUpdated(user, res.state);
      setFeedback(`Sinkron OTW aktif untuk ${booking.zoneName}. Bilik dan minuman sedang dipersiapkan.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Gagal menyinkronkan OTW.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSimulateDelay = async (booking: BookingRecord) => {
    setBusyId(`delay-${booking.id}`);
    setFeedback(null);
    try {
      const res = await api.simulateDelay(booking.id);
      onUpdated(res.user, res.state);
      setFeedback('Simulasi keterlambatan > 5 menit: kredit Rp10.000 otomatis ditambahkan ke saldo Anda.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Gagal menjalankan simulasi.');
    } finally {
      setBusyId(null);
    }
  };

  const quotaPct =
    user.freshPassActive && user.freshPassQuotaTotal > 0
      ? Math.round((user.freshPassQuotaRemaining / user.freshPassQuotaTotal) * 100)
      : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#08182E]/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Profil Pelanggan FreshHub"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.98 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="hud-glass fresh-scroll max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl p-6 text-[#0F294A] dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">{user.name}</h2>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
              {user.email} <span aria-hidden="true">·</span> Akun {user.role === 'admin' ? 'Admin / Staf' : 'Pelanggan FreshHub'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onLogout}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-white/10"
            >
              Keluar
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-200/70 hover:text-[#0F294A] dark:text-slate-300 dark:hover:bg-white/10"
              aria-label="Tutup profil"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Summary metrics */}
        <div className="mb-6 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white/85 p-4 dark:border-slate-700/80 dark:bg-slate-900/70">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>Streak Kunjungan</span>
              <Flame className="h-4 w-4 text-amber-500" />
            </div>
            <p className="font-mono-num mt-1.5 text-2xl font-bold">{user.streakDays} hari</p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Lari rutin sebelum ngantor</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white/85 p-4 dark:border-slate-700/80 dark:bg-slate-900/70">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>Poin FreshHub</span>
              <Award className="h-4 w-4 text-[#0284C7] dark:text-[#38BDF8]" />
            </div>
            <p className="font-mono-num mt-1.5 text-2xl font-bold">
              {user.points.toLocaleString('id-ID')}
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Tukar minuman &amp; handuk</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white/85 p-4 dark:border-slate-700/80 dark:bg-slate-900/70">
            <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>Saldo Kredit Jaminan</span>
              <Wallet className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <p className="font-mono-num mt-1.5 text-2xl font-bold text-emerald-700 dark:text-emerald-400">
              {formatRupiah(user.walletBalance)}
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Auto-kredit jika telat &gt; 5 mnt</p>
          </div>
        </div>

        {/* FreshPass Membership */}
        <div className="mb-6 rounded-2xl border border-sky-200 bg-gradient-to-r from-[#0F294A] to-[#163d6e] p-5 text-white">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-sky-200">
                Langganan FreshPass · Rp399.000/bulan
              </p>
              <h3 className="mt-1 text-xl font-bold">
                {user.freshPassActive
                  ? `Sisa Kuota ${user.freshPassQuotaRemaining} / ${user.freshPassQuotaTotal} Mandi`
                  : 'Aktifkan FreshPass (8x Mandi / Bulan)'}
              </h3>
              <p className="mt-1 text-xs text-sky-100/85">
                Termasuk handuk mikrofiber UV, Smart Locker 12 jam, bebas kenaikan harga jam ramai, dan prioritas booking jauh hari.
              </p>
            </div>
            {!user.freshPassActive && (
              <button
                type="button"
                disabled={busyId === 'freshpass'}
                onClick={handleSubscribe}
                className="rounded-xl bg-[#38BDF8] px-4 py-2.5 text-sm font-semibold text-[#08182E] transition hover:bg-[#7dd3fc] disabled:opacity-60"
              >
                {busyId === 'freshpass' ? 'Mengaktifkan...' : 'Aktifkan FreshPass'}
              </button>
            )}
          </div>
          {user.freshPassActive && (
            <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full rounded-full bg-[#38BDF8] transition-all"
                style={{ width: `${quotaPct}%` }}
              />
            </div>
          )}
        </div>

        {feedback && (
          <div className="mb-4 flex items-center gap-2 rounded-xl bg-sky-50 px-4 py-2.5 text-xs font-medium text-[#0F294A] dark:bg-sky-950/60 dark:text-sky-200">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0284C7] dark:text-[#38BDF8]" />
            <span>{feedback}</span>
          </div>
        )}

        {/* Booking History + Active QR Viewer */}
        <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
          <div>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-bold">Riwayat &amp; Booking Aktif</h3>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenBooking();
                }}
                className="text-xs font-semibold text-[#0284C7] hover:underline dark:text-[#38BDF8]"
              >
                + Booking Baru
              </button>
            </div>

            {bookings.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white/70 p-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-400">
                Belum ada riwayat booking. Pesan Smart Shower atau Paket Fresh &amp; Go pertama Anda.
              </div>
            ) : (
              <div className="space-y-2.5">
                {bookings.map((bk) => {
                  const selected = selectedQr?.id === bk.id;
                  return (
                    <div
                      key={bk.id}
                      onClick={() => setSelectedQr(bk)}
                      className={`cursor-pointer rounded-xl border p-3.5 transition ${
                        selected
                          ? 'border-[#0284C7] bg-sky-50/70 dark:border-[#38BDF8] dark:bg-sky-950/40'
                          : 'border-slate-200 bg-white/80 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-mono-num text-xs font-semibold text-[#0284C7] dark:text-[#38BDF8]">
                            {bk.code} · {bk.bookingMode === 'advance' ? 'Booking Tanggal' : 'Walk-In'} · {bk.status === 'completed' ? 'Selesai' : bk.status === 'otw' ? 'Sedang OTW' : 'Terkonfirmasi'}
                          </p>
                          <h4 className="text-sm font-bold">{bk.serviceName}</h4>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {bk.zoneName} · {bk.bookingDate} {bk.bookingTimeSlot} · Dibuat {formatTimeShort(bk.createdAt)}
                          </p>
                        </div>
                        <span className="font-mono-num text-sm font-bold">
                          {bk.paidWithFreshPass && bk.finalPrice === 0 ? 'FreshPass' : formatRupiah(bk.finalPrice)}
                        </span>
                      </div>

                      {(bk.status === 'confirmed' || bk.status === 'otw') && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={busyId === `otw-${bk.id}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOtw(bk);
                            }}
                            className="flex items-center gap-1 rounded-lg bg-[#0F294A] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#173a66] dark:bg-[#38BDF8] dark:text-[#08182E]"
                          >
                            <Navigation className="h-3 w-3" />
                            Saya OTW
                          </button>
                          {!bk.guaranteeCreditIssued && (
                            <button
                              type="button"
                              disabled={busyId === `delay-${bk.id}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleSimulateDelay(bk);
                              }}
                              className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200"
                            >
                              Uji Jaminan Telat &gt;5 mnt (+Rp10rb)
                            </button>
                          )}
                        </div>
                      )}
                      {bk.guaranteeCreditIssued && (
                        <p className="mt-2 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                          Kredit Jaminan Siap Saat Tiba Rp10.000 telah dikirim.
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white/90 p-5 text-center dark:border-slate-700 dark:bg-slate-900/80">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
              <QrCode className="h-4 w-4 text-[#0284C7] dark:text-[#38BDF8]" />
              Kode QR Akses Loker &amp; Shower
            </div>
            {selectedQr ? (
              <>
                <img
                  src={selectedQr.qrDataUrl}
                  alt={`QR ${selectedQr.code}`}
                  className="h-44 w-44 rounded-xl border border-slate-200"
                />
                <p className="font-mono-num mt-3 text-base font-bold">{selectedQr.code}</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{selectedQr.zoneName}</p>
              </>
            ) : (
              <p className="py-12 text-xs text-slate-400">Pilih booking untuk melihat kode QR akses.</p>
            )}
            <p className="mt-4 flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              Area mandi bebas kamera &amp; mikrofon
            </p>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
