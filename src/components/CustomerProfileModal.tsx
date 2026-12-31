import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Award,
  CheckCircle2,
  Clock,
  Flame,
  Lock,
  MessageSquareWarning,
  Navigation,
  QrCode,
  ShieldCheck,
  Star,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import { formatRupiah, formatTimeShort } from '../lib/format.ts';
import type {
  BookingRecord,
  CommunityEvent,
  HubStateSnapshot,
  PublicUser,
  RatingEntry,
  ShowerGender,
  WaitlistEntry,
} from '../types.ts';

interface CustomerProfileModalProps {
  user: PublicUser;
  bookings: BookingRecord[];
  waitlist: WaitlistEntry[];
  communityEvents: CommunityEvent[];
  ratings: RatingEntry[];
  initialTab?: ProfileTab;
  onClose: () => void;
  onUpdated: (user: PublicUser, state: HubStateSnapshot) => void;
  onOpenBooking: () => void;
  onLogout: () => void;
}

export type ProfileTab = 'profile' | 'queue' | 'community' | 'feedback';

export function CustomerProfileModal({
  user,
  bookings,
  waitlist,
  communityEvents,
  ratings,
  initialTab = 'profile',
  onClose,
  onUpdated,
  onOpenBooking,
  onLogout,
}: CustomerProfileModalProps) {
  const [tab, setTab] = useState<ProfileTab>(initialTab);
  const [selectedQr, setSelectedQr] = useState<BookingRecord | null>(
    bookings.find((b) => b.status === 'confirmed' || b.status === 'otw') ?? bookings[0] ?? null,
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; isError?: boolean } | null>(null);

  // Waitlist form
  const [queueGender, setQueueGender] = useState<ShowerGender>('male');

  // Rating form
  const [stars, setStars] = useState<number>(5);
  const [comment, setComment] = useState('');
  const [ratingBookingCode, setRatingBookingCode] = useState<string>(bookings[0]?.code ?? '');

  // Complaint / Refund form
  const [complaintCategory, setComplaintCategory] = useState<'refund' | 'complaint' | 'technical'>('complaint');
  const [complaintSummary, setComplaintSummary] = useState('');

  const activeWaitlist = waitlist.filter((w) => w.status === 'waiting' || w.status === 'otw');
  const myWaitlist = activeWaitlist.find((w) => w.userId === user.id) ?? null;

  const nextMilestone = user.streakDays < 10 ? 10 : user.streakDays < 20 ? 20 : 30;
  const streakPct = Math.min(100, Math.round((user.streakDays / nextMilestone) * 100));

  const quotaPct =
    user.freshPassActive && user.freshPassQuotaTotal > 0
      ? Math.round((user.freshPassQuotaRemaining / user.freshPassQuotaTotal) * 100)
      : 0;

  const handleSubscribe = async () => {
    setBusyId('freshpass');
    setFeedback(null);
    try {
      const res = await api.subscribeFreshPass();
      onUpdated(res.user, res.state);
      setFeedback({
        text: 'FreshPass aktif! Kuota 8x mandi/bulan, handuk, dan loker 12 jam sudah tersedia.',
      });
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Gagal mengaktifkan FreshPass.',
        isError: true,
      });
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
      setFeedback({
        text: `Status Berangkat (OTW) aktif untuk ${booking.zoneName}. Bilik & water heater sedang disiapkan.`,
      });
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Gagal menyinkronkan OTW.',
        isError: true,
      });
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
      setFeedback({
        text: 'Simulasi keterlambatan > 5 menit: kredit Rp10.000 otomatis ditambahkan ke saldo Anda.',
      });
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Gagal menjalankan simulasi.',
        isError: true,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleJoinWaitlist = async () => {
    setBusyId('wl-join');
    setFeedback(null);
    try {
      const res = await api.joinWaitlist(queueGender);
      onUpdated(user, res.state);
      setFeedback({
        text: `Berhasil masuk daftar tunggu posisi #${res.entry.position} (${queueGender === 'female' ? 'Wanita' : 'Pria'}).`,
      });
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Gagal masuk daftar tunggu.',
        isError: true,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleWaitlistOtw = async (entryId: string) => {
    setBusyId(`wl-otw-${entryId}`);
    setFeedback(null);
    try {
      const res = await api.markWaitlistOtw(entryId, 10);
      onUpdated(user, res.state);
      setFeedback({
        text: 'Status "Berangkat" dikirim! Slot antrean Anda diprioritaskan untuk estimasi tiba 10 menit.',
      });
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Gagal memperbarui status Berangkat.',
        isError: true,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelWaitlist = async (entryId: string) => {
    setBusyId(`wl-cancel-${entryId}`);
    setFeedback(null);
    try {
      const res = await api.cancelWaitlist(entryId);
      onUpdated(user, res.state);
      setFeedback({ text: 'Antrean daftar tunggu dibatalkan.' });
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Gagal membatalkan antrean.',
        isError: true,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleEvent = async (eventId: string, joined: boolean) => {
    setBusyId(`evt-${eventId}`);
    setFeedback(null);
    try {
      const res = await api.toggleCommunityEvent(eventId);
      onUpdated(res.user, res.state);
      setFeedback({
        text: joined
          ? `Anda membatalkan keikutsertaan dari "${res.event.title}".`
          : `Berhasil bergabung ke "${res.event.title}"! +25 poin komunitas ditambahkan.`,
      });
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Gagal memperbarui keikutsertaan.',
        isError: true,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSubmitRating = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('rating-submit');
    setFeedback(null);
    try {
      const res = await api.submitRating(stars, comment, ratingBookingCode || null);
      onUpdated(res.user, res.state);
      setComment('');
      setFeedback({
        text: `Terima kasih! Ulasan ${res.rating.stars}/5 berhasil dikirim (+20 poin).`,
      });
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Gagal mengirim ulasan.',
        isError: true,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSubmitComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (complaintSummary.trim().length < 5) {
      setFeedback({ text: 'Jelaskan kendala atau permintaan refund minimal 5 karakter.', isError: true });
      return;
    }
    setBusyId('complaint-submit');
    setFeedback(null);
    try {
      const res = await api.submitComplaint(complaintCategory, complaintSummary.trim());
      onUpdated(user, res.state);
      setComplaintSummary('');
      setFeedback({
        text: `Laporan diteruskan ke tiket staf (${res.ticket.id}). Tim Admin akan menindaklanjuti segera.`,
      });
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Gagal mengirim laporan kendala.',
        isError: true,
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#005864]/40 p-4"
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
        className="hud-glass fresh-scroll max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl p-6 text-[#00717D] dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">{user.name}</h2>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
              {user.email} <span aria-hidden="true">·</span> Akun{' '}
              {user.role === 'admin' ? 'Admin / Staf' : 'Pelanggan FreshHub'}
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
              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-200/70 hover:text-[#00717D] dark:text-slate-300 dark:hover:bg-white/10"
              aria-label="Tutup profil"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="mb-5 flex items-center gap-1 overflow-x-auto border-b border-slate-200/80 dark:border-slate-700/80">
          {(
            [
              ['profile', 'Profil & Api Streak'],
              ['queue', `Antrean (${activeWaitlist.length})`],
              ['community', 'Komunitas Lari'],
              ['feedback', 'Rating & Komplain'],
            ] as Array<[ProfileTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                setFeedback(null);
              }}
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

        {feedback && (
          <div
            className={`mb-4 flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-medium ${
              feedback.isError
                ? 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                : 'bg-cyan-50 text-[#00717D] dark:bg-[#007B8A]/45 dark:text-cyan-100'
            }`}
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#009DA8] dark:text-[#00DDD6]" />
            <span>{feedback.text}</span>
          </div>
        )}

        {/* TAB 1: PROFIL, API STREAK, FRESHPASS & RIWAYAT QR */}
        {tab === 'profile' && (
          <>
            <div className="mb-5 grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-amber-200/80 bg-gradient-to-br from-amber-50/90 to-white p-4 dark:border-amber-800/70 dark:from-amber-950/40 dark:to-[#084A58]/70">
                <div className="flex items-center justify-between text-xs font-semibold text-amber-800 dark:text-amber-300">
                  <span>Api Streak</span>
                  <Flame className="h-4 w-4 text-amber-500" />
                </div>
                <p className="font-mono-num mt-1.5 text-2xl font-bold">{user.streakDays} hari</p>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-amber-200/70 dark:bg-amber-950">
                  <div
                    className="h-full rounded-full bg-amber-500 transition-all"
                    style={{ width: `${streakPct}%` }}
                  />
                </div>
                <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
                  Target {nextMilestone} hari → bonus +200 poin
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white/85 p-4 dark:border-slate-700/80 dark:bg-[#084A58]/70">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                  <span>Poin FreshHub</span>
                  <Award className="h-4 w-4 text-[#009DA8] dark:text-[#00DDD6]" />
                </div>
                <p className="font-mono-num mt-1.5 text-2xl font-bold">
                  {user.points.toLocaleString('id-ID')}
                </p>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Tukar handuk, loker &amp; item vending
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white/85 p-4 dark:border-slate-700/80 dark:bg-[#084A58]/70">
                <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-slate-400">
                  <span>Saldo Kredit &amp; Refund</span>
                  <Wallet className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                </div>
                <p className="font-mono-num mt-1.5 text-2xl font-bold text-emerald-700 dark:text-emerald-400">
                  {formatRupiah(user.walletBalance)}
                </p>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Auto-kredit jika telat &gt; 5 mnt
                </p>
              </div>
            </div>

            <div className="mb-6 rounded-2xl border border-[#00EFEA] bg-gradient-to-r from-[#00D8D4] via-[#00EFEA] to-[#34E6FF] p-5 text-[#033338] shadow-[0_8px_28px_rgba(0,239,234,0.28)]">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-[#04525B]">
                    Keanggotaan FreshPass · Rp399.000/bulan
                  </p>
                  <h3 className="mt-1 text-xl font-bold">
                    {user.freshPassActive
                      ? `Sisa Kuota ${user.freshPassQuotaRemaining} / ${user.freshPassQuotaTotal} Mandi`
                      : 'Aktifkan FreshPass (8x Mandi / Bulan)'}
                  </h3>
                  <p className="mt-1 text-xs text-[#044A52]">
                    Diskon sewa handuk &amp; loker 12 jam, bebas lonjakan tarif jam ramai, serta prioritas booking tanggal kalender.
                  </p>
                </div>
                {!user.freshPassActive && (
                  <button
                    type="button"
                    disabled={busyId === 'freshpass'}
                    onClick={handleSubscribe}
                    className="rounded-xl bg-[#033338] px-4 py-2.5 text-sm font-semibold text-[#00EFEA] transition hover:bg-[#054A52] disabled:opacity-60"
                  >
                    {busyId === 'freshpass' ? 'Mengaktifkan...' : 'Aktifkan FreshPass'}
                  </button>
                )}
              </div>
              {user.freshPassActive && (
                <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-[#033338]/20">
                  <div
                    className="h-full rounded-full bg-[#033338] transition-all"
                    style={{ width: `${quotaPct}%` }}
                  />
                </div>
              )}
            </div>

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
                    className="text-xs font-semibold text-[#009DA8] hover:underline dark:text-[#00DDD6]"
                  >
                    + Booking Baru
                  </button>
                </div>

                {bookings.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 bg-white/70 p-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-[#084A58]/50 dark:text-slate-400">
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
                              ? 'border-[#00C8C4] bg-cyan-50/70 dark:border-[#00EFEA] dark:bg-[#007B8A]/30'
                              : 'border-slate-200 bg-white/80 hover:border-slate-300 dark:border-slate-700 dark:bg-[#084A58]/60'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="font-mono-num text-xs font-semibold text-[#009DA8] dark:text-[#00DDD6]">
                                {bk.code} · {bk.bookingMode === 'advance' ? 'Booking Tanggal' : 'Walk-In'} ·{' '}
                                {bk.status === 'completed'
                                  ? 'Selesai'
                                  : bk.status === 'otw'
                                    ? 'Sedang OTW'
                                    : 'Terkonfirmasi'}
                              </p>
                              <h4 className="text-sm font-bold">{bk.serviceName}</h4>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {bk.zoneName} · {bk.bookingDate} {bk.bookingTimeSlot} · Dibuat{' '}
                                {formatTimeShort(bk.createdAt)}
                              </p>
                              {bk.priceLocked && (
                                <p className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                                  <Lock className="h-2.5 w-2.5" />
                                  Tarif terkunci setelah dibayar
                                </p>
                              )}
                            </div>
                            <span className="font-mono-num text-sm font-bold">
                              {bk.paidWithFreshPass && bk.finalPrice === 0
                                ? 'FreshPass'
                                : formatRupiah(bk.finalPrice)}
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
                                className="flex items-center gap-1 rounded-lg bg-[#00DDD6] px-2.5 py-1.5 text-[11px] font-semibold text-[#033338] hover:bg-[#00EFEA] dark:bg-[#00EFEA] dark:text-[#033338]"
                              >
                                <Navigation className="h-3 w-3" />
                                Berangkat (OTW)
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

              <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white/90 p-5 text-center dark:border-slate-700 dark:bg-[#084A58]/80">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <QrCode className="h-4 w-4 text-[#009DA8] dark:text-[#00DDD6]" />
                  Kode QR Check-in Loker &amp; Shower
                </div>
                {selectedQr ? (
                  <>
                    <img
                      src={selectedQr.qrDataUrl}
                      alt={`QR ${selectedQr.code}`}
                      className="h-44 w-44 rounded-xl border border-slate-200"
                    />
                    <p className="font-mono-num mt-3 text-base font-bold">{selectedQr.code}</p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {selectedQr.zoneName}
                    </p>
                  </>
                ) : (
                  <p className="py-12 text-xs text-slate-400">
                    Pilih booking untuk melihat kode QR akses.
                  </p>
                )}
                <p className="mt-4 flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  Area mandi bebas kamera &amp; mikrofon
                </p>
              </div>
            </div>
          </>
        )}

        {/* TAB 2: ANTREAN / DAFTAR TUNGGU + TOMBOL BERANGKAT */}
        {tab === 'queue' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white/85 p-5 dark:border-slate-700 dark:bg-[#084A58]/70">
              <div>
                <h3 className="flex items-center gap-2 text-base font-bold">
                  <Clock className="h-4 w-4 text-[#009DA8] dark:text-[#00DDD6]" />
                  Daftar Tunggu (Antrean) Smart Shower
                </h3>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                  Masuk antrean saat bilik ramai, lalu tekan tombol <strong>Berangkat</strong> agar sistem memprioritaskan bilik &amp; water heater Anda.
                </p>
              </div>
              {!myWaitlist && (
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={queueGender}
                    onChange={(e) => setQueueGender(e.target.value as ShowerGender)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-[#00717D] outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="male">Sayap Pria (L1–L4)</option>
                    <option value="female">Sayap Wanita (P1–P4)</option>
                  </select>
                  <button
                    type="button"
                    disabled={busyId === 'wl-join'}
                    onClick={handleJoinWaitlist}
                    className="rounded-xl bg-[#00DDD6] px-4 py-2 text-xs font-semibold text-[#033338] transition hover:bg-[#00EFEA] disabled:opacity-60 dark:bg-[#00EFEA] dark:text-[#033338]"
                  >
                    {busyId === 'wl-join' ? 'Mendaftar...' : 'Masuk Daftar Tunggu'}
                  </button>
                </div>
              )}
            </div>

            {activeWaitlist.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white/70 p-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-[#084A58]/50 dark:text-slate-400">
                Belum ada antrean saat ini. Semua slot langsung tersedia!
              </div>
            ) : (
              <div className="space-y-2.5">
                {activeWaitlist.map((entry, idx) => {
                  const isMine = entry.userId === user.id;
                  return (
                    <div
                      key={entry.id}
                      className={`flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4 ${
                        isMine
                          ? 'border-[#00C8C4] bg-cyan-50/75 dark:border-[#00EFEA] dark:bg-[#007B8A]/30'
                          : 'border-slate-200 bg-white/85 dark:border-slate-700 dark:bg-[#084A58]/65'
                      }`}
                    >
                      <div>
                        <p className="font-mono-num text-xs font-semibold text-[#009DA8] dark:text-[#00DDD6]">
                          Posisi #{idx + 1} · {entry.gender === 'female' ? 'Wanita' : 'Pria'} ·{' '}
                          {entry.status === 'otw'
                            ? `Sedang Berangkat (ETA ${entry.etaMinutes ?? 10} mnt)`
                            : 'Menunggu Giliran'}
                        </p>
                        <h4 className="mt-0.5 text-sm font-bold">
                          {entry.userName} {isMine ? '(Anda)' : ''}
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Bergabung {formatTimeShort(entry.createdAt)}
                        </p>
                      </div>
                      {isMine && (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={busyId === `wl-otw-${entry.id}` || entry.status === 'otw'}
                            onClick={() => handleWaitlistOtw(entry.id)}
                            className="flex items-center gap-1 rounded-lg bg-[#00DDD6] px-3 py-2 text-xs font-semibold text-[#033338] transition hover:bg-[#00EFEA] disabled:opacity-55 dark:bg-[#00EFEA] dark:text-[#033338]"
                          >
                            <Navigation className="h-3.5 w-3.5" />
                            {entry.status === 'otw' ? 'Berangkat Aktif' : 'Berangkat Sekarang'}
                          </button>
                          <button
                            type="button"
                            disabled={busyId === `wl-cancel-${entry.id}`}
                            onClick={() => handleCancelWaitlist(entry.id)}
                            className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                          >
                            Batalkan
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: KOMUNITAS LARI */}
        {tab === 'community' && (
          <div className="space-y-4">
            <div>
              <h3 className="flex items-center gap-2 text-base font-bold">
                <Users className="h-4 w-4 text-[#009DA8] dark:text-[#00DDD6]" />
                Komunitas Lari &amp; Jadwal Kegiatan FreshHub
              </h3>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                Gabung sesi lari bersama sebelum mandi &amp; ngantor. Setiap kegiatan memberi bonus <strong>+25 poin</strong>.
              </p>
            </div>
            <div className="grid gap-3 md:grid-cols-3">
              {communityEvents.map((evt) => {
                const joined = evt.participants.includes(user.id);
                return (
                  <div
                    key={evt.id}
                    className={`flex flex-col justify-between rounded-2xl border p-4 ${
                      joined
                        ? 'border-emerald-300 bg-emerald-50/70 dark:border-emerald-700 dark:bg-emerald-950/35'
                        : 'border-slate-200 bg-white/85 dark:border-slate-700 dark:bg-[#084A58]/70'
                    }`}
                  >
                    <div>
                      <p className="font-mono-num text-[11px] font-semibold text-[#009DA8] dark:text-[#00DDD6]">
                        {evt.dateLabel}
                      </p>
                      <h4 className="mt-1 text-base font-bold leading-snug">{evt.title}</h4>
                      <p className="mt-1 text-xs font-medium text-slate-600 dark:text-slate-300">
                        {evt.distanceLabel} · {evt.paceLabel}
                      </p>
                      <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        {evt.description}
                      </p>
                      <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                        Titik kumpul: <strong>{evt.meetingPoint}</strong>
                      </p>
                    </div>
                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-200/80 pt-3 dark:border-slate-700/80">
                      <span className="font-mono-num text-xs font-semibold text-slate-600 dark:text-slate-300">
                        {evt.participantCount} pelari
                      </span>
                      <button
                        type="button"
                        disabled={busyId === `evt-${evt.id}`}
                        onClick={() => handleToggleEvent(evt.id, joined)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                          joined
                            ? 'border border-emerald-600 bg-white text-emerald-700 hover:bg-emerald-50 dark:bg-[#084A58] dark:text-emerald-300'
                            : 'bg-[#00DDD6] text-[#033338] hover:bg-[#00EFEA] dark:bg-[#00EFEA] dark:text-[#033338]'
                        }`}
                      >
                        {busyId === `evt-${evt.id}`
                          ? '...'
                          : joined
                            ? 'Terdaftar (+25)'
                            : 'Gabung'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 4: RATING & KOMPLAIN */}
        {tab === 'feedback' && (
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Rating Form + Recent Ratings */}
            <div className="space-y-4">
              <form
                onSubmit={handleSubmitRating}
                className="space-y-3 rounded-2xl border border-slate-200 bg-white/85 p-5 dark:border-slate-700 dark:bg-[#084A58]/70"
              >
                <h3 className="flex items-center gap-2 text-base font-bold">
                  <Star className="h-4 w-4 text-amber-500" />
                  Beri Penilaian (Rating)
                </h3>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setStars(num)}
                      className="rounded-lg p-1.5 transition hover:bg-amber-50 dark:hover:bg-amber-950/40"
                      aria-label={`Beri ${num} bintang`}
                    >
                      <Star
                        className={`h-6 w-6 ${
                          num <= stars
                            ? 'fill-amber-400 text-amber-500'
                            : 'text-slate-300 dark:text-slate-600'
                        }`}
                      />
                    </button>
                  ))}
                  <span className="font-mono-num ml-2 text-sm font-bold">{stars}/5</span>
                </div>
                {bookings.length > 0 && (
                  <select
                    value={ratingBookingCode}
                    onChange={(e) => setRatingBookingCode(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#00717D] outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="">Ulasan umum (tanpa kode booking)</option>
                    {bookings.map((b) => (
                      <option key={b.id} value={b.code}>
                        {b.code} — {b.zoneName}
                      </option>
                    ))}
                  </select>
                )}
                <textarea
                  rows={3}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Ceritakan pengalaman mandi, kebersihan bilik, atau water heater..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-[#00717D] outline-none focus:border-[#00C8C4] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
                <button
                  type="submit"
                  disabled={busyId === 'rating-submit'}
                  className="w-full rounded-xl bg-[#00DDD6] px-4 py-2.5 text-xs font-semibold text-[#033338] hover:bg-[#00EFEA] disabled:opacity-60 dark:bg-[#00EFEA] dark:text-[#033338]"
                >
                  {busyId === 'rating-submit' ? 'Mengirim...' : 'Kirim Rating (+20 Poin)'}
                </button>
              </form>

              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  Ulasan Terbaru Pelanggan
                </h4>
                {ratings.slice(0, 4).map((rt) => (
                  <div
                    key={rt.id}
                    className="rounded-xl border border-slate-200 bg-white/75 p-3 text-xs dark:border-slate-700 dark:bg-[#084A58]/60"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold">{rt.userName}</span>
                      <span className="font-mono-num font-semibold text-amber-600 dark:text-amber-400">
                        ★ {rt.stars}/5
                      </span>
                    </div>
                    <p className="mt-1 text-slate-600 dark:text-slate-300">{rt.comment}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Complaint / Refund Form */}
            <form
              onSubmit={handleSubmitComplaint}
              className="flex flex-col justify-between space-y-3 rounded-2xl border border-red-200/80 bg-white/85 p-5 dark:border-red-900/60 dark:bg-[#084A58]/70"
            >
              <div className="space-y-3">
                <h3 className="flex items-center gap-2 text-base font-bold text-red-700 dark:text-red-400">
                  <MessageSquareWarning className="h-4 w-4" />
                  Laporkan Kendala / Ajukan Refund
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Laporan Anda langsung masuk ke antrean tiket staf manusia (Admin) untuk penanganan dan pengembalian saldo bila diperlukan.
                </p>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Kategori Laporan</label>
                  <select
                    value={complaintCategory}
                    onChange={(e) =>
                      setComplaintCategory(e.target.value as 'refund' | 'complaint' | 'technical')
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#00717D] outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="complaint">Keluhan Kebersihan / Layanan</option>
                    <option value="refund">Permintaan Refund Saldo</option>
                    <option value="technical">Kendala Teknis (QR / Loker / Water Heater)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">Rincian Kendala</label>
                  <textarea
                    rows={4}
                    value={complaintSummary}
                    onChange={(e) => setComplaintSummary(e.target.value)}
                    placeholder="Contoh: Kode QR belum terbaca di pintu bilik L3, atau mohon refund karena..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-[#00717D] outline-none focus:border-red-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={busyId === 'complaint-submit'}
                className="w-full rounded-xl bg-red-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-red-700 disabled:opacity-60"
              >
                {busyId === 'complaint-submit' ? 'Mengirim Tiket...' : 'Kirim Laporan ke Staf'}
              </button>
            </form>
          </div>
        )}
      </motion.div>
    </div>
  );
}
