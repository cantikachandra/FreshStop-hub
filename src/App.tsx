import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronDown,
  ChevronUp,
  Moon,
  RotateCcw,
  Shield,
  Sun,
  User,
} from 'lucide-react';
import { AdminDashboardModal } from './components/AdminDashboardModal.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { BookingModal } from './components/BookingModal.tsx';
import { ConciergeDrawer } from './components/ConciergeDrawer.tsx';
import { CustomerProfileModal } from './components/CustomerProfileModal.tsx';
import { FreshHubScene, type CameraPresetKey } from './components/FreshHubScene.tsx';
import { ZoneInspector } from './components/ZoneInspector.tsx';
import { api } from './lib/api.ts';
import type { HubStateSnapshot, HubZone, PublicUser } from './types.ts';

type ActiveModal = 'none' | 'auth' | 'booking' | 'profile' | 'admin';

const CAMERA_BUTTONS: Array<{ key: CameraPresetKey; label: string }> = [
  { key: 'overview', label: 'Overview' },
  { key: 'shower', label: 'Shower' },
  { key: 'locker', label: 'Loker' },
  { key: 'vending', label: 'Vending' },
  { key: 'lounge', label: 'Lounge' },
  { key: 'waiting', label: 'Tunggu' },
];

export default function App() {
  const [hubState, setHubState] = useState<HubStateSnapshot | null>(null);
  const [user, setUser] = useState<PublicUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [bookingInitialZone, setBookingInitialZone] = useState<HubZone | null>(null);
  const [cameraPreset, setCameraPreset] = useState<{ key: CameraPresetKey; nonce: number }>({
    key: 'overview',
    nonce: 0,
  });
  const [nightMode, setNightMode] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [activeModal, setActiveModal] = useState<ActiveModal>('none');
  const [pendingBookingAfterAuth, setPendingBookingAfterAuth] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [otwLoading, setOtwLoading] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3800);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Sync Tailwind v4 dark class with Siang / Malam toggle
  useEffect(() => {
    const root = document.documentElement;
    if (nightMode) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [nightMode]);

  // Keyboard shortcut H to toggle bottom control dock
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.key.toLowerCase() === 'h') {
        setDockCollapsed((prev) => !prev);
      } else if (e.key === 'Escape') {
        setSelectedZoneId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const refreshData = useCallback(async () => {
    try {
      const [meRes, stateRes] = await Promise.all([api.getMe(), api.getHubState()]);
      setUser(meRes.user);
      setHubState(stateRes);
    } catch {
      // Keep UI calm if transient error occurs on poll
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshData();
    const timer = window.setInterval(() => {
      api
        .getHubState()
        .then((s) => setHubState(s))
        .catch(() => undefined);
    }, 15000);
    return () => window.clearInterval(timer);
  }, [refreshData]);

  const handleSelectCamera = (key: CameraPresetKey) => {
    setCameraPreset((prev) => ({ key, nonce: prev.nonce + 1 }));
  };

  const handleAuthenticated = async (authUser: PublicUser) => {
    setUser(authUser);
    const nextState = await api.getHubState();
    setHubState(nextState);
    showToast(`Selamat datang, ${authUser.name}!`);
    if (pendingBookingAfterAuth) {
      setPendingBookingAfterAuth(false);
      setActiveModal('booking');
    } else if (authUser.role === 'admin') {
      setActiveModal('admin');
    } else {
      setActiveModal('none');
    }
  };

  const handleLogout = async () => {
    await api.logout();
    setUser(null);
    setActiveModal('none');
    const nextState = await api.getHubState();
    setHubState(nextState);
    showToast('Anda telah keluar dari akun FreshHub.');
  };

  const handleTriggerOtw = async (zoneId: string) => {
    setOtwLoading(true);
    try {
      const res = await api.triggerOtw(zoneId, 8);
      setHubState(res.state);
      showToast('Sinkron "Saya OTW" aktif. Bilik & minuman sedang disiapkan.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyinkronkan kedatangan.');
    } finally {
      setOtwLoading(false);
    }
  };

  const handleAdminVerifyReady = async (zoneId: string) => {
    try {
      const res = await api.adminVerifyReady(zoneId);
      setHubState(res.state);
      showToast('Bilik berhasil diverifikasi Siap oleh petugas.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal verifikasi bilik.');
    }
  };

  const selectedZone =
    hubState?.zones.find((z) => z.id === selectedZoneId) ?? null;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#DCFAF9] text-[#00717D] transition-colors duration-300 dark:bg-[#083B47] dark:text-slate-100">
      {/* 1. Full-Bleed Interactive 3D Digital Twin Stage */}
      <div className="absolute inset-0 z-0">
        {hubState ? (
          <FreshHubScene
            zones={hubState.zones}
            selectedZoneId={selectedZoneId}
            cameraPreset={cameraPreset}
            nightMode={nightMode}
            onSelectZone={(zoneId) => {
              setSelectedZoneId(zoneId);
              if (zoneId && chatOpen) setChatOpen(false);
            }}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
              {loading ? 'Memuat Digital Twin 3D FreshHub...' : 'Tidak dapat memuat data server.'}
            </p>
          </div>
        )}
      </div>

      {/* 2. Top Navigation Bar (Strict 3-Zone Single-Row Contract) */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-20 px-4 pt-3 sm:px-6">
        <div className="hud-glass pointer-events-auto mx-auto flex max-w-6xl items-center justify-between gap-8 rounded-2xl px-5 py-2.5">
          {/* Zone 1: Wordmark */}
          <button
            type="button"
            onClick={() => {
              setSelectedZoneId(null);
              handleSelectCamera('reset');
            }}
            className="whitespace-nowrap shrink-0 text-lg font-bold tracking-tight text-[#00717D] dark:text-white"
          >
            Fresh<span className="text-[#009DA8] dark:text-[#00DDD6]">Hub</span>
          </button>

          {/* Zone 2: Clean single-line navigation links */}
          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-700 md:flex dark:text-slate-200">
            <button
              type="button"
              onClick={() => {
                setActiveModal('none');
                handleSelectCamera('overview');
              }}
              className="whitespace-nowrap shrink-0 transition hover:text-[#009DA8] dark:hover:text-[#00DDD6]"
            >
              Digital Twin
            </button>
            <button
              type="button"
              onClick={() => {
                setBookingInitialZone(null);
                setActiveModal('booking');
              }}
              className="whitespace-nowrap shrink-0 transition hover:text-[#009DA8] dark:hover:text-[#00DDD6]"
            >
              Layanan
            </button>
            <button
              type="button"
              onClick={() => setActiveModal(user ? 'profile' : 'auth')}
              className="whitespace-nowrap shrink-0 transition hover:text-[#009DA8] dark:hover:text-[#00DDD6]"
            >
              Profil
            </button>
            <button
              type="button"
              onClick={() => {
                if (user?.role === 'admin') setActiveModal('admin');
                else setActiveModal('auth');
              }}
              className="flex whitespace-nowrap shrink-0 items-center gap-1 transition hover:text-[#009DA8] dark:hover:text-[#00DDD6]"
            >
              <Shield className="h-3.5 w-3.5 text-[#009DA8] dark:text-[#00DDD6]" />
              Admin
            </button>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (user) {
                  setActiveModal(user.role === 'admin' ? 'admin' : 'profile');
                } else {
                  setActiveModal('auth');
                }
              }}
              className="flex whitespace-nowrap shrink-0 items-center gap-1.5 rounded-xl bg-[#00DDD6] px-4 py-2 text-xs font-semibold text-[#033338] transition hover:bg-[#00EFEA] dark:bg-[#00EFEA] dark:text-[#033338] dark:hover:bg-[#66FFF7]"
            >
              <User className="h-3.5 w-3.5" />
              {user ? user.name.split(' ')[0] : 'Masuk'}
            </button>
          </div>
        </div>
      </header>

      {/* 3. Subtle Hero Tagline & Live Summary (Top-Left, unboxed, zero pills) */}
      {hubState && (
        <div className="pointer-events-none fixed left-5 top-20 z-10 hidden max-w-xs sm:block">
          <p className="text-xs font-semibold text-[#007B87] dark:text-cyan-100">
            Refresh. Recharge. Go!
          </p>
          <p className="text-[11px] text-slate-600 dark:text-slate-300/85">
            Lari dulu, ngantor tetap segar.
          </p>
          <p className="font-mono-num mt-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200">
            {hubState.summary.showersAvailable}/8 Siap (P:{hubState.summary.femaleAvailable} · L:{hubState.summary.maleAvailable})
            <span className="mx-1.5 text-slate-400">·</span>
            Rp{(hubState.demandPricing.effectiveShowerPrice / 1000).toFixed(1).replace('.0', '')}rb
            <span className="text-slate-500 dark:text-slate-400">
              {' '}({Math.round(hubState.demandPricing.minShowerTariff / 1000)}–{Math.round(hubState.demandPricing.maxShowerTariff / 1000)}rb)
            </span>
            {hubState.manualFallback && (
              <>
                <span className="mx-1.5 text-slate-400">·</span>
                <span className="text-amber-600 dark:text-amber-400">Manual Fallback</span>
              </>
            )}
          </p>
          <p className="font-mono-num mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
            Antrean: {hubState.summary.waitlistCount} · ★{hubState.summary.averageRating.toFixed(1)} · Sabun &amp; sampo gratis
          </p>
        </div>
      )}

      {/* 4. Mobile quick nav drawer trigger inside bottom dock */}
      {/* 5. Collapsible Bottom Control Dock (Camera, Day/Night, Legend) */}
      <div className="fixed bottom-4 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center">
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          className="hud-glass mb-1.5 flex items-center gap-1 rounded-t-xl rounded-b-md px-3 py-1 text-[11px] font-semibold text-[#00717D] transition hover:text-[#009DA8] dark:text-slate-100 dark:hover:text-[#00DDD6]"
          aria-expanded={!dockCollapsed}
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" />
              Kontrol 3D
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" />
              Sembunyikan
            </>
          )}
        </button>

        <AnimatePresence initial={false}>
          {!dockCollapsed && (
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 16 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="hud-glass flex max-w-[min(900px,92vw)] flex-wrap items-center justify-center gap-2 rounded-2xl px-3.5 py-2"
            >
              {/* Camera presets */}
              <div className="flex items-center gap-1">
                {CAMERA_BUTTONS.map((btn) => {
                  const active = cameraPreset.key === btn.key;
                  return (
                    <button
                      key={btn.key}
                      type="button"
                      onClick={() => handleSelectCamera(btn.key)}
                      className={`whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                        active
                          ? 'bg-[#00DDD6] text-[#033338] dark:bg-[#00EFEA] dark:text-[#033338]'
                          : 'text-slate-700 hover:bg-slate-200/70 dark:text-slate-200 dark:hover:bg-white/10'
                      }`}
                    >
                      {btn.label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => handleSelectCamera('reset')}
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-200/70 hover:text-[#00717D] dark:text-slate-300 dark:hover:bg-white/10"
                  title="Reset Kamera"
                  aria-label="Reset Kamera"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>

              <span className="hidden h-5 w-px bg-slate-300/80 sm:block dark:bg-slate-700" aria-hidden="true" />

              {/* Static color + text legend */}
              <div className="hidden items-center gap-3 text-[11px] font-medium text-slate-600 lg:flex dark:text-slate-300">
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
                  Tersedia
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" />
                  Dibersihkan
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-red-500" />
                  Terisi
                </span>
              </div>

              <span className="hidden h-5 w-px bg-slate-300/80 sm:block dark:bg-slate-700" aria-hidden="true" />

              {/* Day / Night toggle */}
              <button
                type="button"
                onClick={() => setNightMode((v) => !v)}
                className="flex whitespace-nowrap items-center gap-1.5 rounded-lg border border-slate-300/80 bg-white/80 px-2.5 py-1.5 text-xs font-semibold text-[#00717D] transition hover:border-[#00EFEA] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {nightMode ? (
                  <>
                    <Sun className="h-3.5 w-3.5 text-amber-400" />
                    Siang
                  </>
                ) : (
                  <>
                    <Moon className="h-3.5 w-3.5 text-[#00717D]" />
                    Malam
                  </>
                )}
              </button>

              {/* Mobile shortcut to Services */}
              <button
                type="button"
                onClick={() => {
                  setBookingInitialZone(null);
                  setActiveModal('booking');
                }}
                className="rounded-lg bg-[#00DDD6] px-2.5 py-1.5 text-xs font-semibold text-[#033338] md:hidden"
              >
                Booking
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* 6. Contextual Zone Inspector Drawer (opens on 3D click) */}
      <AnimatePresence>
        {selectedZone && (
          <ZoneInspector
            zone={selectedZone}
            isAdmin={user?.role === 'admin'}
            otwLoading={otwLoading}
            onClose={() => setSelectedZoneId(null)}
            onBookZone={(zone) => {
              setBookingInitialZone(zone);
              setActiveModal('booking');
            }}
            onTriggerOtw={handleTriggerOtw}
            onAdminVerifyReady={handleAdminVerifyReady}
          />
        )}
      </AnimatePresence>

      {/* 7. Real Gemini Multi-Agent Concierge Chatbot */}
      {hubState && (
        <ConciergeDrawer
          open={chatOpen}
          manualFallback={hubState.manualFallback}
          onToggle={() => {
            setChatOpen((v) => !v);
            if (!chatOpen) setSelectedZoneId(null);
          }}
          onStateSync={(nextState, updatedUser) => {
            setHubState(nextState);
            if (updatedUser !== undefined) setUser(updatedUser);
          }}
        />
      )}

      {/* 8. Non-blocking Toast Feedback */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="hud-glass fixed left-1/2 top-20 z-50 -translate-x-1/2 rounded-xl px-4 py-2 text-xs font-semibold text-[#00717D] dark:text-cyan-50"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* 9. Modals */}
      <AnimatePresence>
        {activeModal === 'auth' && (
          <AuthModal
            onClose={() => {
              setPendingBookingAfterAuth(false);
              setActiveModal('none');
            }}
            onAuthenticated={handleAuthenticated}
          />
        )}

        {activeModal === 'booking' && hubState && (
          <BookingModal
            services={hubState.services}
            zones={hubState.zones}
            activeDiscount={hubState.activeDiscount}
            demandPricing={hubState.demandPricing}
            user={user}
            initialZone={bookingInitialZone}
            onClose={() => setActiveModal('none')}
            onRequireAuth={() => {
              setPendingBookingAfterAuth(true);
              setActiveModal('auth');
            }}
            onBookingSuccess={(_booking, updatedUser, nextState) => {
              setUser(updatedUser);
              setHubState(nextState);
              showToast('Booking berhasil! Kode QR akses siap digunakan.');
            }}
            onStateSync={(nextState) => setHubState(nextState)}
          />
        )}

        {activeModal === 'profile' && user && hubState && (
          <CustomerProfileModal
            user={user}
            bookings={hubState.bookings}
            waitlist={hubState.waitlist}
            communityEvents={hubState.communityEvents}
            ratings={hubState.ratings}
            onClose={() => setActiveModal('none')}
            onUpdated={(updatedUser, nextState) => {
              setUser(updatedUser);
              setHubState(nextState);
            }}
            onOpenBooking={() => {
              setBookingInitialZone(null);
              setActiveModal('booking');
            }}
            onLogout={handleLogout}
          />
        )}

        {activeModal === 'admin' && user?.role === 'admin' && hubState && (
          <AdminDashboardModal
            hubState={hubState}
            onClose={() => setActiveModal('none')}
            onStateChange={(nextState) => setHubState(nextState)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
