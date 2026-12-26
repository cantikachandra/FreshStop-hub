import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, CheckCircle2, QrCode, ShieldCheck, X } from 'lucide-react';
import { api } from '../lib/api.ts';
import { formatRupiah } from '../lib/format.ts';
import type {
  BookingRecord,
  DynamicPricingProposal,
  HubStateSnapshot,
  HubZone,
  PublicUser,
  ServiceCatalogItem,
} from '../types.ts';

interface BookingModalProps {
  services: ServiceCatalogItem[];
  zones: HubZone[];
  activeDiscount: DynamicPricingProposal | null;
  user: PublicUser | null;
  initialZone?: HubZone | null;
  onClose: () => void;
  onRequireAuth: () => void;
  onBookingSuccess: (booking: BookingRecord, user: PublicUser, state: HubStateSnapshot) => void;
}

const DRINK_OPTIONS = [
  'Es Kopi Susu Gula Aren',
  'Iced Americano',
  'Matcha Latte',
  'Cold Brew Citrus',
];

export function BookingModal({
  services,
  zones,
  activeDiscount,
  user,
  initialZone,
  onClose,
  onRequireAuth,
  onBookingSuccess,
}: BookingModalProps) {
  const defaultServiceId =
    initialZone?.kind === 'brewbar'
      ? 'brew-bar-item'
      : initialZone?.kind === 'locker'
        ? 'addon-locker'
        : 'bundle-fresh-brew';

  const [selectedServiceId, setSelectedServiceId] = useState(defaultServiceId);
  const [selectedZoneId, setSelectedZoneId] = useState<string>(
    initialZone?.kind === 'shower' && initialZone.status === 'available'
      ? initialZone.id
      : (zones.find((z) => z.kind === 'shower' && z.status === 'available')?.id ?? 'bilik-1'),
  );
  const [selectedAddons, setSelectedAddons] = useState<string[]>([]);
  const [drinkChoice, setDrinkChoice] = useState(DRINK_OPTIONS[0]);
  const [paymentMethod, setPaymentMethod] = useState<'qris' | 'freshpass' | 'wallet'>('qris');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<BookingRecord | null>(null);

  const selectedService = useMemo(
    () => services.find((s) => s.id === selectedServiceId) ?? services[0],
    [services, selectedServiceId],
  );

  const addonCatalog = useMemo(
    () => services.filter((s) => s.id === 'addon-towel' || s.id === 'addon-locker' || s.id === 'shoe-care'),
    [services],
  );

  const availableShowers = useMemo(
    () => zones.filter((z) => z.kind === 'shower'),
    [zones],
  );

  const pricing = useMemo(() => {
    const addonTotal =
      selectedService.category === 'bundle' || selectedService.category === 'membership'
        ? 0
        : selectedAddons.reduce((sum, id) => sum + (services.find((s) => s.id === id)?.price ?? 0), 0);
    const base = selectedService.price + addonTotal;
    const discPct =
      activeDiscount && selectedService.eligibleForDiscount ? activeDiscount.discountPercent : 0;
    const discAmt = Math.round((selectedService.price * discPct) / 100);
    const cashTotal = Math.max(0, base - discAmt);
    const total = paymentMethod === 'freshpass' ? 0 : cashTotal;
    return { base, discPct, discAmt, cashTotal, total };
  }, [selectedService, selectedAddons, activeDiscount, paymentMethod, services]);

  const canUseFreshPass = Boolean(
    user?.freshPassActive &&
      user.freshPassQuotaRemaining > 0 &&
      (selectedService.category === 'shower' || selectedService.category === 'bundle'),
  );

  const canUseWallet = Boolean(user && user.walletBalance >= pricing.cashTotal);

  const resolvedZoneId =
    selectedService.category === 'shower' || selectedService.category === 'bundle'
      ? availableShowers.find((z) => z.id === selectedZoneId && z.status === 'available')?.id ??
        availableShowers.find((z) => z.status === 'available')?.id ??
        selectedZoneId
      : selectedService.category === 'brew'
        ? 'brew-bar'
        : 'smart-locker';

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
        addons:
          selectedService.category === 'bundle' || selectedService.category === 'membership'
            ? []
            : selectedAddons,
        drinkChoice:
          selectedService.category === 'bundle' || selectedService.category === 'brew'
            ? drinkChoice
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#08182E]/55 p-4"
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
        className="hud-glass fresh-scroll max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl p-6 text-[#0F294A] dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">
              {receipt ? 'Booking & Akses QR Berhasil' : 'Layanan & Booking QRIS FreshHub'}
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              {receipt
                ? 'Tunjukkan kode QR dinamis ini pada pemindai bilik, Smart Locker, atau Brew Bar.'
                : 'Harga resmi layanan 24 jam FreshHub dengan Jaminan Siap Saat Tiba.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-200/70 hover:text-[#0F294A] dark:text-slate-300 dark:hover:bg-white/10"
            aria-label="Tutup"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {receipt ? (
          <div className="grid gap-6 md:grid-cols-2">
            <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-6 text-center dark:border-slate-700 dark:bg-slate-900">
              <img
                src={receipt.qrDataUrl}
                alt={`Kode QR akses ${receipt.code}`}
                className="h-52 w-52 rounded-xl border border-slate-200"
              />
              <p className="font-mono-num mt-4 text-lg font-bold text-[#0F294A] dark:text-[#38BDF8]">
                {receipt.code}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Simulasi pembayaran QRIS terverifikasi otomatis · Kode akses dinamis aktif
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
                  {receipt.drinkChoice && (
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-slate-400">Minuman</span>
                      <span className="font-semibold">{receipt.drinkChoice}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Metode Bayar</span>
                    <span className="font-semibold uppercase">{receipt.paymentMethod}</span>
                  </div>
                  <div className="flex justify-between pt-1 text-base font-bold">
                    <span>Total Dibayar</span>
                    <span className="font-mono-num text-[#0284C7] dark:text-[#38BDF8]">
                      {receipt.paidWithFreshPass ? 'Kuota FreshPass' : formatRupiah(receipt.finalPrice)}
                    </span>
                  </div>
                </div>
                <p className="rounded-xl bg-sky-50 px-3.5 py-2.5 text-xs text-[#0F294A] dark:bg-sky-950/50 dark:text-sky-200">
                  <strong>Jaminan Siap Saat Tiba:</strong> Jika bilik terlambat lebih dari 5 menit dari waktu kedatangan, sistem otomatis mengkreditkan <strong>Rp10.000</strong> ke saldo profil Anda.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-full rounded-xl bg-[#0F294A] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#173a66] dark:bg-[#38BDF8] dark:text-[#08182E]"
              >
                Kembali ke Digital Twin
              </button>
            </div>
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
            {/* Left: Service Catalog */}
            <div className="space-y-3">
              {activeDiscount && (
                <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs font-medium text-[#0F294A] dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-100">
                  Promo aktif: <strong>{activeDiscount.title}</strong> ({activeDiscount.timeWindow}) — diskon otomatis{' '}
                  <strong className="font-mono-num">{activeDiscount.discountPercent}%</strong> untuk layanan terpilih.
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
                        if (paymentMethod === 'freshpass' && item.category !== 'shower' && item.category !== 'bundle') {
                          setPaymentMethod('qris');
                        }
                        if (paymentMethod === 'wallet' && (!user || user.walletBalance < item.price)) {
                          setPaymentMethod('qris');
                        }
                      }}
                      className={`flex flex-col rounded-xl border p-3.5 text-left transition ${
                        active
                          ? 'border-[#0284C7] bg-sky-50/90 shadow-sm dark:border-[#38BDF8] dark:bg-sky-950/50'
                          : 'border-slate-200 bg-white/80 hover:border-slate-300 dark:border-slate-700/80 dark:bg-slate-900/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-bold leading-snug">{item.name}</span>
                        {active && <Check className="h-4 w-4 shrink-0 text-[#0284C7] dark:text-[#38BDF8]" />}
                      </div>
                      <p className="font-mono-num mt-1 text-base font-bold text-[#0284C7] dark:text-[#38BDF8]">
                        {formatRupiah(item.price)}
                        <span className="ml-1 font-sans text-xs font-normal text-slate-500 dark:text-slate-400">
                          / {item.unitLabel}
                        </span>
                      </p>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        {item.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right: Configuration & QRIS Checkout */}
            <div className="flex flex-col justify-between space-y-4 rounded-2xl border border-slate-200/90 bg-white/90 p-5 dark:border-slate-700/80 dark:bg-slate-900/75">
              <div className="space-y-4">
                <h3 className="text-base font-bold">Ringkasan Pesanan</h3>

                {(selectedService.category === 'shower' || selectedService.category === 'bundle') && (
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Pilih Bilik Smart Shower
                    </label>
                    <div className="grid grid-cols-4 gap-1.5">
                      {availableShowers.map((sh) => {
                        const disabled = sh.status !== 'available';
                        const isSel = selectedZoneId === sh.id;
                        return (
                          <button
                            key={sh.id}
                            type="button"
                            disabled={disabled}
                            onClick={() => setSelectedZoneId(sh.id)}
                            className={`rounded-lg border px-2 py-1.5 text-xs font-semibold transition ${
                              isSel && !disabled
                                ? 'border-[#0F294A] bg-[#0F294A] text-white dark:border-[#38BDF8] dark:bg-[#38BDF8] dark:text-[#08182E]'
                                : disabled
                                  ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-600'
                                  : 'border-slate-200 bg-white text-[#0F294A] hover:border-[#38BDF8] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                            }`}
                          >
                            {sh.shortLabel.replace('Bilik ', 'B')}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {selectedService.category !== 'bundle' && selectedService.category !== 'membership' && (
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Add-on Opsional
                    </label>
                    <div className="space-y-1.5">
                      {addonCatalog
                        .filter((a) => a.id !== selectedService.id)
                        .map((addon) => {
                          const checked = selectedAddons.includes(addon.id);
                          return (
                            <label
                              key={addon.id}
                              className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs dark:border-slate-700"
                            >
                              <span className="flex items-center gap-2 font-medium">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleAddon(addon.id)}
                                  className="rounded accent-[#0284C7]"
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

                {(selectedService.category === 'bundle' || selectedService.category === 'brew') && (
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Pilihan Minuman Brew Bar
                    </label>
                    <select
                      value={drinkChoice}
                      onChange={(e) => setDrinkChoice(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F294A] outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    >
                      {DRINK_OPTIONS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                    Metode Pembayaran
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('qris')}
                      className={`flex items-center justify-center gap-1 rounded-lg border py-2 text-xs font-semibold ${
                        paymentMethod === 'qris'
                          ? 'border-[#0F294A] bg-[#0F294A] text-white dark:border-[#38BDF8] dark:bg-[#38BDF8] dark:text-[#08182E]'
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
                          ? 'border-[#0F294A] bg-[#0F294A] text-white dark:border-[#38BDF8] dark:bg-[#38BDF8] dark:text-[#08182E]'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      FreshPass
                    </button>
                    <button
                      type="button"
                      disabled={!canUseWallet}
                      onClick={() => setPaymentMethod('wallet')}
                      className={`rounded-lg border py-2 text-xs font-semibold disabled:opacity-40 ${
                        paymentMethod === 'wallet'
                          ? 'border-[#0F294A] bg-[#0F294A] text-white dark:border-[#38BDF8] dark:bg-[#38BDF8] dark:text-[#08182E]'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      Saldo
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5 border-t border-slate-200 pt-3 text-xs dark:border-slate-700">
                  <div className="flex justify-between text-slate-600 dark:text-slate-300">
                    <span>Subtotal</span>
                    <span className="font-mono-num">{formatRupiah(pricing.base)}</span>
                  </div>
                  {pricing.discAmt > 0 && paymentMethod !== 'freshpass' && (
                    <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                      <span>Diskon dinamis ({pricing.discPct}%)</span>
                      <span className="font-mono-num">-{formatRupiah(pricing.discAmt)}</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-1 text-base font-bold">
                    <span>Total</span>
                    <span className="font-mono-num text-[#0284C7] dark:text-[#38BDF8]">
                      {paymentMethod === 'freshpass' ? '1 Kuota' : formatRupiah(pricing.total)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                {error && (
                  <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:bg-red-950/50 dark:text-red-300">
                    {error}
                  </p>
                )}

                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleCheckout}
                  className="w-full rounded-xl bg-[#0F294A] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#173a66] disabled:opacity-60 dark:bg-[#38BDF8] dark:text-[#08182E] dark:hover:bg-[#7dd3fc]"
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
