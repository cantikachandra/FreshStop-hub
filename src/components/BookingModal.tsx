import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Droplets,
  Lock,
  QrCode,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import { formatRupiah } from '../lib/format.ts';
import type {
  BookingMode,
  BookingRecord,
  DemandPricingSnapshot,
  DynamicPricingProposal,
  HubStateSnapshot,
  HubZone,
  PublicUser,
  ServiceCatalogItem,
  ShowerGender,
} from '../types.ts';

interface BookingModalProps {
  services: ServiceCatalogItem[];
  zones: HubZone[];
  activeDiscount: DynamicPricingProposal | null;
  demandPricing: DemandPricingSnapshot;
  user: PublicUser | null;
  initialZone?: HubZone | null;
  onClose: () => void;
  onRequireAuth: () => void;
  onBookingSuccess: (booking: BookingRecord, user: PublicUser, state: HubStateSnapshot) => void;
  onStateSync?: (state: HubStateSnapshot) => void;
}

const INSTANT_OPTIONS = [
  'Kopi Instan Aren Panas',
  'Es Kopi Instan Kaleng',
  'Cup Noodle Pedas',
  'Minuman Elektrolit Dingin',
  'Teh Melati Botol',
];

const TIME_SLOTS = ['06:00', '07:00', '08:00', '10:00', '12:00', '15:00', '17:00', '19:00', '21:00'];

function getDefaultDateString(offsetDays = 1): string {
  const d = new Date(Date.now() + offsetDays * 86400000 + 7 * 3600000);
  return d.toISOString().slice(0, 10);
}

export function BookingModal({
  services,
  zones,
  activeDiscount,
  demandPricing,
  user,
  initialZone,
  onClose,
  onRequireAuth,
  onBookingSuccess,
  onStateSync,
}: BookingModalProps) {
  const defaultServiceId =
    initialZone?.kind === 'vending'
      ? 'vending-instant'
      : initialZone?.kind === 'locker'
        ? 'addon-locker'
        : 'bundle-fresh-go';

  const defaultMode: BookingMode =
    initialZone?.kind === 'shower' && initialZone.bookingMode === 'advance' ? 'advance' : 'walkin';

  const defaultGender: ShowerGender =
    initialZone?.kind === 'shower' && initialZone.gender ? initialZone.gender : 'male';

  const [selectedServiceId, setSelectedServiceId] = useState(defaultServiceId);
  const [bookingMode, setBookingMode] = useState<BookingMode>(defaultMode);
  const [gender, setGender] = useState<ShowerGender>(defaultGender);
  const [bookingDate, setBookingDate] = useState<string>(getDefaultDateString(1));
  const [bookingTimeSlot, setBookingTimeSlot] = useState<string>('08:00');
  const [previewDemand, setPreviewDemand] = useState<DemandPricingSnapshot>(demandPricing);

  const [selectedZoneId, setSelectedZoneId] = useState<string>(
    initialZone?.kind === 'shower' ? initialZone.id : '',
  );
  const [selectedAddons, setSelectedAddons] = useState<string[]>([]);
  const [instantItemChoice, setInstantItemChoice] = useState(INSTANT_OPTIONS[0]);
  const [paymentMethod, setPaymentMethod] = useState<'qris' | 'freshpass' | 'wallet'>('qris');
  const [submitting, setSubmitting] = useState(false);
  const [waitlistBusy, setWaitlistBusy] = useState(false);
  const [waitlistMessage, setWaitlistMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<BookingRecord | null>(null);

  const selectedService = useMemo(
    () => services.find((s) => s.id === selectedServiceId) ?? services[0],
    [services, selectedServiceId],
  );

  const isShowerBooking =
    selectedService.category === 'shower' || selectedService.category === 'bundle';

  // Sync dynamic crowd pricing when user picks a future booking date
  useEffect(() => {
    let active = true;
    const targetDate = bookingMode === 'advance' ? bookingDate : getDefaultDateString(0);
    api
      .getPricingPreview(targetDate)
      .then((res) => {
        if (active) setPreviewDemand(res.demandPricing);
      })
      .catch(() => {
        if (active) setPreviewDemand(demandPricing);
      });
    return () => {
      active = false;
    };
  }, [bookingDate, bookingMode, demandPricing]);

  // Paid add-ons matching user spec (soap & shampoo stay FREE!)
  const paidAddonCatalog = useMemo(
    () =>
      services.filter(
        (s) =>
          s.id === 'addon-towel' ||
          s.id === 'addon-hairdryer' ||
          s.id === 'addon-oral-care' ||
          s.id === 'addon-locker',
      ),
    [services],
  );

  // Strictly enforce 50/50 split & gender wing filter
  const filteredShowers = useMemo(
    () =>
      zones.filter(
        (z) => z.kind === 'shower' && z.gender === gender && z.bookingMode === bookingMode,
      ),
    [zones, gender, bookingMode],
  );

  // Ensure selectedZoneId always matches current gender & mode cleanly
  useEffect(() => {
    if (!isShowerBooking) return;
    const stillValid = filteredShowers.some(
      (z) => z.id === selectedZoneId && (bookingMode === 'advance' || z.status === 'available'),
    );
    if (!stillValid) {
      const firstMatch =
        filteredShowers.find((z) => bookingMode === 'advance' || z.status === 'available') ??
        filteredShowers[0];
      if (firstMatch) setSelectedZoneId(firstMatch.id);
    }
  }, [filteredShowers, bookingMode, isShowerBooking, selectedZoneId]);

  const addonTotal = useMemo(() => {
    if (selectedService.category === 'membership') return 0;
    return selectedAddons
      .filter((id) => id !== selectedService.id)
      .filter((id) => !(selectedService.category === 'bundle' && (id === 'addon-towel' || id === 'addon-locker')))
      .reduce((sum, id) => sum + (services.find((s) => s.id === id)?.price ?? 0), 0);
  }, [selectedAddons, selectedService, services]);

  const pricing = useMemo(() => {
    const base = selectedService.price + addonTotal;
    let effectiveServicePrice = selectedService.price;
    let rawDynPct = 0;
    let dynPct = 0;
    let dynAmt = 0;
    let protectedByMember = false;

    if (selectedService.category === 'shower') {
      rawDynPct = previewDemand.adjustmentPercent;
      protectedByMember = Boolean(
        user?.freshPassActive && previewDemand.effectiveShowerPrice > previewDemand.baseShowerPrice,
      );
      effectiveServicePrice = protectedByMember
        ? previewDemand.baseShowerPrice
        : previewDemand.effectiveShowerPrice;
      dynAmt = effectiveServicePrice - selectedService.price;
      dynPct = Math.round(((effectiveServicePrice - selectedService.price) / Math.max(1, selectedService.price)) * 100);
    } else if (selectedService.eligibleForDynamicPricing) {
      rawDynPct = previewDemand.adjustmentPercent;
      protectedByMember = Boolean(user?.freshPassActive && rawDynPct > 0);
      dynPct = protectedByMember ? 0 : rawDynPct;
      dynAmt = Math.round(((selectedService.price * dynPct) / 100) / 500) * 500;
      effectiveServicePrice = selectedService.price + dynAmt;
    }

    const discPct =
      activeDiscount && selectedService.eligibleForDynamicPricing
        ? Math.min(20, activeDiscount.discountPercent)
        : 0;
    const discAmt = Math.round((effectiveServicePrice * discPct) / 100);
    const cashTotal = Math.max(0, effectiveServicePrice + addonTotal - discAmt);
    const total = paymentMethod === 'freshpass' ? addonTotal : cashTotal;
    return {
      base,
      addonTotal,
      effectiveServicePrice,
      rawDynPct,
      dynPct,
      dynAmt,
      discPct,
      discAmt,
      cashTotal,
      total,
      protectedByMember,
    };
  }, [selectedService, addonTotal, previewDemand, activeDiscount, paymentMethod, user]);

  const canUseFreshPass = Boolean(
    user?.freshPassActive && user.freshPassQuotaRemaining > 0 && isShowerBooking,
  );

  const canUseWallet = Boolean(user && user.walletBalance >= pricing.cashTotal);

  useEffect(() => {
    if (paymentMethod === 'freshpass' && !canUseFreshPass) setPaymentMethod('qris');
    if (paymentMethod === 'wallet' && !canUseWallet) setPaymentMethod('qris');
  }, [canUseFreshPass, canUseWallet, paymentMethod]);

  const resolvedZoneId = isShowerBooking
    ? selectedZoneId || filteredShowers[0]?.id
    : selectedService.category === 'vending'
      ? 'vending-station'
      : 'smart-locker';

  const walkinWingFull =
    isShowerBooking &&
    bookingMode === 'walkin' &&
    filteredShowers.length > 0 &&
    filteredShowers.every((sh) => sh.status !== 'available');

  const handleJoinWaitlist = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    setWaitlistBusy(true);
    setError(null);
    setWaitlistMessage(null);
    try {
      const res = await api.joinWaitlist(gender, resolvedZoneId ?? null);
      if (onStateSync) onStateSync(res.state);
      setWaitlistMessage(
        `Anda masuk Daftar Tunggu posisi #${res.entry.position} (${gender === 'female' ? 'Wanita' : 'Pria'}). Pantau & tekan tombol "Berangkat" di menu Profil > Antrean.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk daftar tunggu.');
    } finally {
      setWaitlistBusy(false);
    }
  };

  const toggleAddon = (id: string) => {
    setSelectedAddons((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleCheckout = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    setError(null);
    setSubmitting(true);

    const activeAddons =
      selectedService.category === 'membership'
        ? []
        : selectedAddons
            .filter((id) => id !== selectedService.id)
            .filter(
              (id) =>
                !(
                  selectedService.category === 'bundle' &&
                  (id === 'addon-towel' || id === 'addon-locker')
                ),
            );

    const effectivePayment: 'qris' | 'freshpass' | 'wallet' =
      paymentMethod === 'freshpass' && !canUseFreshPass
        ? 'qris'
        : paymentMethod === 'wallet' && !canUseWallet
          ? 'qris'
          : paymentMethod;

    try {
      const res = await api.createBooking({
        serviceId: selectedService.id,
        zoneId: resolvedZoneId,
        bookingMode: isShowerBooking ? bookingMode : 'walkin',
        gender: isShowerBooking ? gender : undefined,
        bookingDate: bookingMode === 'advance' ? bookingDate : undefined,
        bookingTimeSlot: bookingMode === 'advance' ? bookingTimeSlot : undefined,
        addons: activeAddons,
        instantItemChoice:
          selectedService.category === 'bundle' || selectedService.category === 'vending'
            ? instantItemChoice
            : undefined,
        paymentMethod: effectivePayment,
      });
      setReceipt(res.booking);
      onBookingSuccess(res.booking, res.user, res.state);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Pembayaran gagal diproses.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#005864]/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Katalog Layanan dan Booking FreshHub"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.98 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="hud-glass fresh-scroll max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-2xl p-6 text-[#00717D] dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">
              {receipt ? 'Booking & Akses QR Berhasil' : 'Layanan & Booking QRIS FreshHub'}
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              {receipt
                ? 'Tunjukkan kode QR dinamis ini pada pintu solid bilik, Smart Locker, atau Vending Machine.'
                : 'Sabun & sampo organik GRATIS · 50% bilik booking jauh hari (pilih tanggal) · 50% walk-in.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-200/70 hover:text-[#00717D] dark:text-slate-300 dark:hover:bg-white/10"
            aria-label="Tutup"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {receipt ? (
          <div className="grid gap-6 md:grid-cols-2">
            <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-6 text-center dark:border-slate-700 dark:bg-[#084A58]">
              <img
                src={receipt.qrDataUrl}
                alt={`Kode QR akses ${receipt.code}`}
                className="h-52 w-52 rounded-xl border border-slate-200"
              />
              <p className="font-mono-num mt-4 text-lg font-bold text-[#00717D] dark:text-[#00DDD6]">
                {receipt.code}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {receipt.bookingMode === 'advance'
                  ? `Reservasi ${receipt.bookingDate} · Jam ${receipt.bookingTimeSlot}`
                  : 'Walk-in Sekarang (Akses Langsung)'}
              </p>
            </div>
            <div className="flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-5 w-5" />
                  <span className="font-semibold">Siap digunakan</span>
                </div>
                <div className="space-y-2 border-y border-slate-200 py-4 text-sm dark:border-slate-700">
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Layanan</span>
                    <span className="font-semibold">{receipt.serviceName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Lokasi / Bilik</span>
                    <span className="font-semibold">{receipt.zoneName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Tanggal &amp; Jam</span>
                    <span className="font-mono-num font-semibold">
                      {receipt.bookingDate} · {receipt.bookingTimeSlot}
                    </span>
                  </div>
                  {receipt.instantItemChoice && (
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-slate-400">Vending Instan</span>
                      <span className="font-semibold">{receipt.instantItemChoice}</span>
                    </div>
                  )}
                  {receipt.addons.length > 0 && (
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-slate-400">Add-on</span>
                      <span className="text-right font-semibold">{receipt.addons.join(', ')}</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-1 text-base font-bold">
                    <span className="flex items-center gap-1.5">
                      Total Dibayar
                      {receipt.priceLocked && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                          <Lock className="h-2.5 w-2.5" />
                          Tarif Terkunci
                        </span>
                      )}
                    </span>
                    <span className="font-mono-num text-[#009DA8] dark:text-[#00DDD6]">
                      {receipt.paidWithFreshPass && receipt.finalPrice === 0
                        ? 'Kuota FreshPass'
                        : formatRupiah(receipt.finalPrice)}
                    </span>
                  </div>
                </div>
                <p className="rounded-xl bg-cyan-50 px-3.5 py-2.5 text-xs text-[#00717D] dark:bg-[#007B8A]/40 dark:text-cyan-100">
                  <strong>Jaminan Siap Saat Tiba:</strong> Jika bilik terlambat lebih dari 5 menit dari waktu kedatangan, sistem otomatis mengkreditkan <strong>Rp10.000</strong> ke saldo profil Anda.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-full rounded-xl bg-[#00DDD6] px-4 py-3 text-sm font-semibold text-[#033338] transition hover:bg-[#00EFEA] dark:bg-[#00EFEA] dark:text-[#033338]"
              >
                Kembali ke Digital Twin
              </button>
            </div>
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr]">
            {/* Left: Algorithm Banner + Service Catalog */}
            <div className="space-y-3">
              {/* Algorithmic Crowd Pricing Banner */}
              <div
                className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs ${
                  previewDemand.adjustmentPercent < 0
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
                    : previewDemand.adjustmentPercent > 0
                      ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200'
                      : 'border-cyan-300/75 bg-cyan-50 text-[#00717D] dark:border-cyan-400/40 dark:bg-[#007B8A]/40 dark:text-cyan-50'
                }`}
              >
                <div className="flex items-center gap-2">
                  {previewDemand.adjustmentPercent < 0 ? (
                    <TrendingDown className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <TrendingUp className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  )}
                  <div>
                    <p className="font-bold">
                      Tarif Dinamis ({formatRupiah(previewDemand.minShowerTariff)}–{formatRupiah(previewDemand.maxShowerTariff)}): Keramaian {previewDemand.crowdPercent}% ({previewDemand.tierLabel})
                    </p>
                    <p className="text-[11px] opacity-85">{previewDemand.formulaNote}</p>
                  </div>
                </div>
                <span className="font-mono-num text-sm font-bold">
                  {formatRupiah(previewDemand.effectiveShowerPrice)}
                </span>
              </div>

              <div className="flex items-center gap-2 rounded-lg bg-emerald-50/80 px-3 py-1.5 text-[11px] font-medium text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                <Droplets className="h-3.5 w-3.5 shrink-0" />
                Sabun &amp; sampo organik <strong>GRATIS</strong>. Handuk, hairdryer, serta odol &amp; sikat gigi <strong>berbayar</strong>.
              </div>

              {activeDiscount && (
                <div className="rounded-xl border border-cyan-300/75 bg-cyan-50 px-4 py-2 text-xs font-medium text-[#00717D] dark:border-cyan-400/40 dark:bg-[#007B8A]/45 dark:text-cyan-50">
                  Promo tambahan aktif: <strong>{activeDiscount.title}</strong> ({activeDiscount.timeWindow}) — diskon{' '}
                  <strong className="font-mono-num">{activeDiscount.discountPercent}%</strong>.
                </div>
              )}

              <div className="grid gap-2.5 sm:grid-cols-2">
                {services.map((item) => {
                  const active = item.id === selectedServiceId;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSelectedServiceId(item.id);
                        setError(null);
                      }}
                      className={`flex flex-col rounded-xl border p-3 text-left transition ${
                        active
                          ? 'border-[#00C8C4] bg-cyan-50/90 shadow-sm dark:border-[#00EFEA] dark:bg-[#007B8A]/40'
                          : 'border-slate-200 bg-white/80 hover:border-slate-300 dark:border-slate-700/80 dark:bg-[#084A58]/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-bold leading-snug">{item.name}</span>
                        {active && <Check className="h-4 w-4 shrink-0 text-[#009DA8] dark:text-[#00DDD6]" />}
                      </div>
                      <p className="font-mono-num mt-1 text-base font-bold text-[#009DA8] dark:text-[#00DDD6]">
                        {formatRupiah(item.price)}
                        <span className="ml-1 font-sans text-[11px] font-normal text-slate-500 dark:text-slate-400">
                          / {item.unitLabel}
                        </span>
                      </p>
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                        {item.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right: Mode (50/50), Gender, Date Picker, Add-ons & Checkout */}
            <div className="flex flex-col justify-between space-y-4 rounded-2xl border border-slate-200/90 bg-white/90 p-5 dark:border-slate-700/80 dark:bg-[#084A58]/75">
              <div className="space-y-3.5">
                <h3 className="text-base font-bold">Konfigurasi Pesanan</h3>

                {isShowerBooking && (
                  <>
                    {/* 50/50 Mode Switch */}
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                        Sistem Booking (50% Jauh Hari · 50% Walk-In)
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setBookingMode('walkin')}
                          className={`rounded-lg border px-2 py-2 text-xs font-semibold transition ${
                            bookingMode === 'walkin'
                              ? 'border-[#00CFCB] bg-[#00DDD6] text-[#033338] dark:border-[#00EFEA] dark:bg-[#00EFEA] dark:text-[#033338]'
                              : 'border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          Langsung (Walk-In)
                        </button>
                        <button
                          type="button"
                          onClick={() => setBookingMode('advance')}
                          className={`flex items-center justify-center gap-1 rounded-lg border px-2 py-2 text-xs font-semibold transition ${
                            bookingMode === 'advance'
                              ? 'border-[#00CFCB] bg-[#00DDD6] text-[#033338] dark:border-[#00EFEA] dark:bg-[#00EFEA] dark:text-[#033338]'
                              : 'border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <Calendar className="h-3.5 w-3.5" />
                          Pilih Tanggal
                        </button>
                      </div>
                    </div>

                    {/* Date & Time Picker when bookingMode === 'advance' */}
                    {bookingMode === 'advance' && (
                      <div className="space-y-2 rounded-xl border border-cyan-300/75 bg-cyan-50/60 p-3 dark:border-cyan-400/35 dark:bg-[#007B8A]/25">
                        <div className="flex items-center justify-between gap-2">
                          <label htmlFor="booking-date" className="text-xs font-semibold">
                            Tanggal Kedatangan
                          </label>
                          <input
                            id="booking-date"
                            type="date"
                            min={getDefaultDateString(0)}
                            value={bookingDate}
                            onChange={(e) => setBookingDate(e.target.value)}
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-[#00717D] outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                          />
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          {TIME_SLOTS.map((slot) => (
                            <button
                              key={slot}
                              type="button"
                              onClick={() => setBookingTimeSlot(slot)}
                              className={`font-mono-num rounded-md border py-1 text-[11px] font-semibold transition ${
                                bookingTimeSlot === slot
                                  ? 'border-[#00C8C4] bg-[#00DDD6] text-[#033338] dark:border-[#00EFEA] dark:bg-[#00EFEA] dark:text-[#033338]'
                                  : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                              }`}
                            >
                              {slot}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Separated Women / Men Wing */}
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                        Pilih Sayap Kamar Mandi (Terpisah)
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setGender('female')}
                          className={`rounded-lg border py-1.5 text-xs font-semibold transition ${
                            gender === 'female'
                              ? 'border-pink-600 bg-pink-600 text-white'
                              : 'border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          Wanita (P1–P4)
                        </button>
                        <button
                          type="button"
                          onClick={() => setGender('male')}
                          className={`rounded-lg border py-1.5 text-xs font-semibold transition ${
                            gender === 'male'
                              ? 'border-[#00CFCB] bg-[#00DDD6] text-[#033338] dark:border-[#00EFEA] dark:bg-[#00EFEA] dark:text-[#033338]'
                              : 'border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          Pria (L1–L4)
                        </button>
                      </div>
                    </div>

                    {/* Booth selector showing only the 50% booths matching mode & gender */}
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                        Bilik {bookingMode === 'advance' ? 'Booking Jauh Hari' : 'Walk-In Langsung'} (2 bilik / sayap)
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        {filteredShowers.map((sh) => {
                          const disabled = bookingMode === 'walkin' && sh.status !== 'available';
                          const isSel = selectedZoneId === sh.id;
                          return (
                            <button
                              key={sh.id}
                              type="button"
                              disabled={disabled}
                              onClick={() => setSelectedZoneId(sh.id)}
                              className={`rounded-lg border px-2.5 py-2 text-left text-xs font-semibold transition ${
                                isSel && !disabled
                                  ? 'border-[#00CFCB] bg-[#00DDD6] text-[#033338] dark:border-[#00EFEA] dark:bg-[#00EFEA] dark:text-[#033338]'
                                  : disabled
                                    ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 dark:border-slate-800 dark:bg-slate-800/50'
                                    : 'border-slate-200 bg-white text-[#00717D] hover:border-[#00EFEA] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                              }`}
                            >
                              <div>{sh.shortLabel}</div>
                              <div className="text-[10px] font-normal opacity-80">
                                {bookingMode === 'advance'
                                  ? 'Siap dipesan tanggal'
                                  : sh.status === 'available'
                                    ? 'Kosong (Siap)'
                                    : sh.status === 'cleaning'
                                      ? 'Dibersihkan'
                                      : 'Sedang Terisi'}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                      {walkinWingFull && (
                        <div className="mt-2 rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-900 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-200">
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-1.5 font-medium">
                              <Clock className="h-3.5 w-3.5 shrink-0" />
                              Bilik walk-in {gender === 'female' ? 'Wanita' : 'Pria'} sedang penuh.
                            </span>
                            <button
                              type="button"
                              disabled={waitlistBusy}
                              onClick={handleJoinWaitlist}
                              className="shrink-0 rounded-lg bg-amber-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
                            >
                              {waitlistBusy ? 'Memproses...' : 'Masuk Daftar Tunggu'}
                            </button>
                          </div>
                          {waitlistMessage && (
                            <p className="mt-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                              {waitlistMessage}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </>
                )}

                {selectedService.category !== 'membership' && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Add-on Berbayar (Opsional)
                    </label>
                    <div className="space-y-1">
                      {paidAddonCatalog
                        .filter((a) => a.id !== selectedService.id)
                        .filter(
                          (a) =>
                            !(
                              selectedService.category === 'bundle' &&
                              (a.id === 'addon-towel' || a.id === 'addon-locker')
                            ),
                        )
                        .map((addon) => {
                          const checked = selectedAddons.includes(addon.id);
                          return (
                            <label
                              key={addon.id}
                              className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 px-3 py-1.5 text-xs dark:border-slate-700"
                            >
                              <span className="flex items-center gap-2 font-medium">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleAddon(addon.id)}
                                  className="rounded accent-[#00D4D4]"
                                />
                                {addon.name}
                              </span>
                              <span className="font-mono-num text-slate-600 dark:text-slate-300">
                                +{formatRupiah(addon.price)}
                              </span>
                            </label>
                          );
                        })}
                    </div>
                  </div>
                )}

                {(selectedService.category === 'bundle' || selectedService.category === 'vending') && (
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Pilihan Vending Machine &amp; Instan
                    </label>
                    <select
                      value={instantItemChoice}
                      onChange={(e) => setInstantItemChoice(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#00717D] outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    >
                      {INSTANT_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Payment Methods */}
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Metode Pembayaran
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('qris')}
                      className={`flex items-center justify-center gap-1 rounded-lg border py-2 text-xs font-semibold ${
                        paymentMethod === 'qris'
                          ? 'border-[#00CFCB] bg-[#00DDD6] text-[#033338] dark:border-[#00EFEA] dark:bg-[#00EFEA] dark:text-[#033338]'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <QrCode className="h-3.5 w-3.5" />
                      QRIS
                    </button>
                    <button
                      type="button"
                      disabled={!canUseFreshPass}
                      onClick={() => setPaymentMethod('freshpass')}
                      className={`rounded-lg border py-2 text-xs font-semibold disabled:opacity-40 ${
                        paymentMethod === 'freshpass'
                          ? 'border-[#00CFCB] bg-[#00DDD6] text-[#033338] dark:border-[#00EFEA] dark:bg-[#00EFEA] dark:text-[#033338]'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      Member
                    </button>
                    <button
                      type="button"
                      disabled={!canUseWallet}
                      onClick={() => setPaymentMethod('wallet')}
                      className={`rounded-lg border py-2 text-xs font-semibold disabled:opacity-40 ${
                        paymentMethod === 'wallet'
                          ? 'border-[#00CFCB] bg-[#00DDD6] text-[#033338] dark:border-[#00EFEA] dark:bg-[#00EFEA] dark:text-[#033338]'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      Saldo
                    </button>
                  </div>
                </div>

                {/* Price Breakdown */}
                <div className="space-y-1 border-t border-slate-200 pt-3 text-xs dark:border-slate-700">
                  <div className="flex justify-between text-slate-600 dark:text-slate-300">
                    <span>Harga Dasar + Add-on</span>
                    <span className="font-mono-num">{formatRupiah(pricing.base)}</span>
                  </div>
                  {pricing.dynPct !== 0 && paymentMethod !== 'freshpass' && (
                    <div
                      className={`flex justify-between ${
                        pricing.dynAmt < 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      <span>
                        {pricing.dynAmt < 0 ? 'Diskon jam sepi' : 'Penyesuaian jam ramai'} (
                        {pricing.dynPct > 0 ? `+${pricing.dynPct}` : pricing.dynPct}%)
                      </span>
                      <span className="font-mono-num">
                        {pricing.dynAmt > 0 ? `+${formatRupiah(pricing.dynAmt)}` : formatRupiah(pricing.dynAmt)}
                      </span>
                    </div>
                  )}
                  {pricing.protectedByMember && paymentMethod !== 'freshpass' && (
                    <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                      Bebas kenaikan jam ramai (Proteksi Member FreshPass).
                    </div>
                  )}
                  {pricing.discAmt > 0 && paymentMethod !== 'freshpass' && (
                    <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                      <span>Promo tambahan ({pricing.discPct}%)</span>
                      <span className="font-mono-num">-{formatRupiah(pricing.discAmt)}</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-1 text-base font-bold">
                    <span className="flex items-center gap-1.5">
                      Total
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                        <Lock className="h-2.5 w-2.5" />
                        Terkunci setelah dibayar
                      </span>
                    </span>
                    <span className="font-mono-num text-[#009DA8] dark:text-[#00DDD6]">
                      {paymentMethod === 'freshpass'
                        ? pricing.addonTotal > 0
                          ? `1 Kuota + ${formatRupiah(pricing.addonTotal)}`
                          : '1 Kuota Member'
                        : formatRupiah(pricing.total)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                {error && (
                  <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:bg-red-950/50 dark:text-red-300">
                    {error}
                  </p>
                )}

                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleCheckout}
                  className="w-full rounded-xl bg-[#00DDD6] px-4 py-3 text-sm font-semibold text-[#033338] transition hover:bg-[#00EFEA] disabled:opacity-60 dark:bg-[#00EFEA] dark:text-[#033338] dark:hover:bg-[#66FFF7]"
                >
                  {!user
                    ? 'Masuk untuk Melanjutkan Booking'
                    : submitting
                      ? 'Menerbitkan QR...'
                      : 'Konfirmasi & Terbitkan QR Akses'}
                </button>

                <p className="flex items-start gap-1.5 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    Jaminan Siap Saat Tiba: kredit Rp10.000 otomatis bila bilik telat &gt; 5 menit.
                  </span>
                </p>
              </div>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
}
