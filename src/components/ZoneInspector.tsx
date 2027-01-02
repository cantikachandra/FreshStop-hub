import { motion } from 'framer-motion';
import {
  Armchair,
  CalendarClock,
  CheckCircle2,
  Clock,
  Droplets,
  Flame,
  Lock,
  Navigation,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import { elapsedMinutesSince, statusLabelId } from '../lib/format.ts';
import type { HubZone } from '../types.ts';

interface ZoneInspectorProps {
  zone: HubZone;
  isAdmin: boolean;
  otwLoading: boolean;
  onClose: () => void;
  onBookZone: (zone: HubZone) => void;
  onTriggerOtw: (zoneId: string) => void;
  onAdminVerifyReady: (zoneId: string) => void;
}

export function ZoneInspector({
  zone,
  isAdmin,
  otwLoading,
  onClose,
  onBookZone,
  onTriggerOtw,
  onAdminVerifyReady,
}: ZoneInspectorProps) {
  const cleaningElapsed =
    zone.status === 'cleaning' ? elapsedMinutesSince(zone.cleaningStartedAt) : 0;

  const statusTone =
    zone.status === 'available'
      ? 'text-emerald-700 dark:text-emerald-300'
      : zone.status === 'cleaning'
        ? 'text-amber-700 dark:text-amber-300'
        : 'text-red-700 dark:text-red-300';

  const statusIcon =
    zone.status === 'available' ? (
      <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
    ) : zone.status === 'cleaning' ? (
      <Clock className="h-4 w-4 text-amber-600 dark:text-amber-400" />
    ) : (
      <ShieldAlert className="h-4 w-4 text-red-600 dark:text-red-400" />
    );

  const isBookingZone =
    zone.kind === 'shower' || zone.kind === 'locker' || zone.kind === 'vending';

  return (
    <motion.aside
      initial={{ opacity: 0, x: 28 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 28 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="hud-glass fresh-scroll fixed right-4 top-20 z-30 max-h-[calc(100vh-7rem)] w-[min(350px,calc(100vw-2rem))] overflow-y-auto rounded-2xl p-5 text-[#00717D] dark:text-slate-100"
      aria-label={`Detail ${zone.name}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {zone.capacityLabel}
          </p>
          <h3 className="mt-0.5 text-lg font-bold tracking-tight">{zone.name}</h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-[#00717D] dark:text-slate-300 dark:hover:bg-white/10"
          aria-label="Tutup detail zona"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-3 flex items-center gap-2 border-y border-slate-200/80 py-2.5 text-sm font-semibold dark:border-slate-700/70">
        {statusIcon}
        <span className={statusTone}>{statusLabelId(zone.status)}</span>
        <span className="text-slate-400" aria-hidden="true">·</span>
        <span className="font-mono-num text-xs font-medium text-slate-600 dark:text-slate-300">
          {zone.waitMinutes === 0 ? 'Siap langsung' : `Estimasi ${zone.waitMinutes} mnt`}
        </span>
      </div>

      <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
        {zone.description}
      </p>

      <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs">
        {zone.kind === 'shower' && (
          <>
            <div className="rounded-xl bg-slate-100/90 p-2.5 dark:bg-slate-800/70">
              <span className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
                <Flame className="h-3.5 w-3.5 text-amber-500" />
                Water Heater
              </span>
              <p className="font-mono-num mt-1 text-sm font-semibold">{zone.temperatureC ?? 39}°C</p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                {zone.waterHeaterModel ?? 'Digital 50L'}
              </p>
            </div>
            <div className="rounded-xl bg-slate-100/90 p-2.5 dark:bg-slate-800/70">
              <span className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
                <CalendarClock className="h-3.5 w-3.5 text-[#009DA8] dark:text-[#00DDD6]" />
                Sistem Kuota
              </span>
              <p className="mt-1 text-xs font-semibold">
                {zone.bookingMode === 'advance' ? 'Booking Jauh Hari' : 'Walk-In Di Tempat'}
              </p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                Sayap {zone.gender === 'female' ? 'Wanita' : 'Pria'}
              </p>
            </div>
            <div className="col-span-2 rounded-xl bg-emerald-50/85 p-2.5 dark:bg-emerald-950/35">
              <span className="flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-300">
                <Droplets className="h-3.5 w-3.5" />
                Gratis Termasuk:
              </span>
              <p className="mt-0.5 text-[11px] text-emerald-800 dark:text-emerald-200">
                {(zone.freeAmenities ?? ['Sabun & Sampo Organik (Gratis)']).join(' · ')}
              </p>
            </div>
            <div className="col-span-2 rounded-xl bg-slate-100/90 p-2.5 dark:bg-slate-800/70">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Add-on Berbayar:
              </span>
              <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                {(zone.paidAmenities ?? ['Handuk Rp10rb', 'Hairdryer Rp8rb', 'Odol & Sikat Gigi Rp7rb']).join(' · ')}
              </p>
            </div>
          </>
        )}

        {zone.kind === 'locker' && (
          <div className="col-span-2 rounded-xl bg-slate-100/90 p-3 dark:bg-slate-800/70">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <Lock className="h-4 w-4 text-[#009DA8] dark:text-[#00DDD6]" />
                Slot Loker Kosong
              </span>
              <span className="font-mono-num text-sm font-bold">
                {zone.lockerAvailable ?? 24} / {zone.lockerTotal ?? 36}
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-600 dark:text-slate-300">
              Pindai QR/barcode pada <strong>mesin konfirmasi digital</strong> tepat di sebelah loker untuk membuka loker &amp; pintu bilik secara otomatis.
            </p>
          </div>
        )}

        {zone.kind === 'vending' && (
          <div className="col-span-2 rounded-xl bg-slate-100/90 p-3 dark:bg-slate-800/70">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                <ShoppingBag className="h-4 w-4 text-[#009DA8] dark:text-[#00DDD6]" />
                Mesin Otomatis &amp; Instan
              </span>
              <span className="font-mono-num text-xs font-bold text-emerald-700 dark:text-emerald-400">
                ±{zone.drinkPrepMinutes ?? 1} mnt
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-600 dark:text-slate-300">
              {(zone.paidAmenities ?? []).join(' · ')}
            </p>
          </div>
        )}

        {zone.kind === 'lounge' && (
          <div className="col-span-2 flex items-center justify-between rounded-xl bg-cyan-50/90 p-3 text-[#00717D] dark:bg-[#007B8A]/35 dark:text-cyan-100">
            <span className="flex items-center gap-1.5 font-semibold">
              <Sparkles className="h-4 w-4 text-[#009DA8] dark:text-[#00DDD6]" />
              Recharge Lounge &amp; Vending
            </span>
            <span className="font-mono-num text-sm font-bold">
              {zone.loungeSeats ?? 10} kursi · USB-C
            </span>
          </div>
        )}

        {zone.kind === 'waiting' && (
          <div className="col-span-2 flex items-center justify-between rounded-xl bg-slate-100/90 p-3 dark:bg-slate-800/70">
            <span className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
              <Armchair className="h-4 w-4 text-[#009DA8] dark:text-[#00DDD6]" />
              Kursi Tunggu Ergonomis
            </span>
            <span className="font-mono-num text-sm font-bold">
              {zone.waitingSeats ?? 12} kursi
            </span>
          </div>
        )}
      </div>

      {zone.status === 'cleaning' && (
        <div
          className={`mt-3 rounded-xl px-3 py-2 text-xs font-medium ${
            zone.cleaningEscalated || cleaningElapsed >= 5
              ? 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300'
              : 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
          }`}
        >
          Turnaround pembersihan: {cleaningElapsed} menit (batas SLA 5 menit).
          {zone.cleaningEscalated && ' Eskalasi aktif — wajib verifikasi petugas.'}
        </div>
      )}

      {zone.otwActive && (
        <div className="mt-3 rounded-xl bg-cyan-50 px-3 py-2 text-xs font-medium text-[#009DA8] dark:bg-[#007B8A]/40 dark:text-[#66FFF7]">
          Sinkron kedatangan aktif (ETA {zone.otwEtaMinutes ?? 8} menit). Water heater disiapkan 39°C.
        </div>
      )}

      <div className="mt-4 flex flex-col gap-2">
        {isBookingZone && (
          <button
            type="button"
            onClick={() => onBookZone(zone)}
            className="w-full rounded-xl bg-[#00DDD6] px-4 py-2.5 text-sm font-semibold text-[#033338] transition hover:bg-[#00EFEA] dark:bg-[#00EFEA] dark:text-[#033338] dark:hover:bg-[#66FFF7]"
          >
            {zone.kind === 'shower' && zone.bookingMode === 'advance'
              ? 'Booking Jauh Hari (Pilih Tanggal)'
              : zone.kind === 'vending'
                ? 'Pesan Item Vending Instan'
                : 'Booking Sekarang'}
          </button>
        )}

        {zone.kind === 'shower' && (
          <button
            type="button"
            disabled={otwLoading}
            onClick={() => onTriggerOtw(zone.id)}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#00C8C4]/50 bg-cyan-50/90 px-4 py-2.5 text-sm font-semibold text-[#00717D] transition hover:bg-cyan-100 disabled:opacity-60 dark:border-[#00EFEA]/55 dark:bg-[#007B8A]/30 dark:text-[#99FFF9] dark:hover:bg-[#0099A8]/45"
          >
            <Navigation className="h-4 w-4 text-[#009DA8] dark:text-[#00DDD6]" />
            {otwLoading ? 'Menyinkronkan...' : 'Saya OTW (Sinkron Kedatangan)'}
          </button>
        )}

        {isAdmin && zone.kind === 'shower' && zone.status === 'cleaning' && (
          <button
            type="button"
            onClick={() => onAdminVerifyReady(zone.id)}
            className="w-full rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700"
          >
            Verifikasi Petugas: Siap Pakai
          </button>
        )}
      </div>

      {zone.privacyNote && (
        <p className="mt-3 flex items-start gap-1.5 text-xs text-slate-500 dark:text-slate-400">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>{zone.privacyNote}</span>
        </p>
      )}
    </motion.aside>
  );
}
