import { useState } from 'react';
import { motion } from 'framer-motion';
import { ShieldCheck, UserCheck, X } from 'lucide-react';
import { api } from '../lib/api.ts';
import type { PublicUser } from '../types.ts';

interface AuthModalProps {
  onClose: () => void;
  onAuthenticated: (user: PublicUser) => void;
}

export function AuthModal({ onClose, onAuthenticated }: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('budi@freshhub.id');
  const [password, setPassword] = useState('FreshHub2026!');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res =
        mode === 'login'
          ? await api.login(email, password)
          : await api.register(name, email, password);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk ke akun.');
    } finally {
      setLoading(false);
    }
  };

  const quickFill = (role: 'customer' | 'admin') => {
    setMode('login');
    setError(null);
    if (role === 'customer') {
      setEmail('budi@freshhub.id');
      setPassword('FreshHub2026!');
    } else {
      setEmail('admin@freshhub.id');
      setPassword('AdminFresh2026!');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#005864]/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Masuk atau Daftar FreshHub"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.98 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="hud-glass w-full max-w-md rounded-2xl p-6 text-[#00717D] dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold tracking-tight">
              {mode === 'login' ? 'Masuk ke FreshHub' : 'Daftar Akun Pelanggan'}
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              Akses QR loker, langganan FreshPass, atau panel operasional staf.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-[#00717D] dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
            aria-label="Tutup"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-slate-200/70 p-1 dark:bg-slate-800/70">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`rounded-lg py-2 text-sm font-semibold transition-colors ${
              mode === 'login'
                ? 'bg-white text-[#007B87] shadow-sm dark:bg-[#00EFEA] dark:text-[#033338]'
                : 'text-slate-600 hover:text-[#00717D] dark:text-slate-300'
            }`}
          >
            Masuk
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`rounded-lg py-2 text-sm font-semibold transition-colors ${
              mode === 'register'
                ? 'bg-white text-[#007B87] shadow-sm dark:bg-[#00EFEA] dark:text-[#033338]'
                : 'text-slate-600 hover:text-[#00717D] dark:text-slate-300'
            }`}
          >
            Daftar Baru
          </button>
        </div>

        {mode === 'login' && (
          <div className="mb-4 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => quickFill('customer')}
              className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-300/80 bg-white/80 px-3 py-2 text-xs font-medium text-[#00717D] transition-colors hover:border-[#00EFEA] dark:border-slate-700 dark:bg-[#084A58]/70 dark:text-slate-200"
            >
              <UserCheck className="h-3.5 w-3.5 text-[#009DA8] dark:text-[#00DDD6]" />
              Akun Pelanggan
            </button>
            <button
              type="button"
              onClick={() => quickFill('admin')}
              className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-300/80 bg-white/80 px-3 py-2 text-xs font-medium text-[#00717D] transition-colors hover:border-[#00EFEA] dark:border-slate-700 dark:bg-[#084A58]/70 dark:text-slate-200"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[#009DA8] dark:text-[#00DDD6]" />
              Akun Admin / Staf
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Nama Lengkap
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Raka Pratama"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#00717D] outline-none transition focus:border-[#00C8C4] focus:ring-2 focus:ring-[#00EFEA]/45 dark:border-slate-700 dark:bg-[#084A58] dark:text-slate-100"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
              Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@email.com"
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#00717D] outline-none transition focus:border-[#00C8C4] focus:ring-2 focus:ring-[#00EFEA]/45 dark:border-slate-700 dark:bg-[#084A58] dark:text-slate-100"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
              Kata Sandi
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimal 6 karakter"
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#00717D] outline-none transition focus:border-[#00C8C4] focus:ring-2 focus:ring-[#00EFEA]/45 dark:border-slate-700 dark:bg-[#084A58] dark:text-slate-100"
            />
          </div>

          {error && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-[#00DDD6] px-4 py-3 text-sm font-semibold text-[#033338] transition hover:bg-[#00EFEA] disabled:opacity-60 dark:bg-[#00EFEA] dark:text-[#033338] dark:hover:bg-[#66FFF7]"
          >
            {loading
              ? 'Memproses...'
              : mode === 'login'
                ? 'Masuk Sekarang'
                : 'Buat Akun FreshHub'}
          </button>
        </form>

        <p className="mt-4 text-center text-xs text-slate-500 dark:text-slate-400">
          Privasi terjaga: area mandi FreshHub 100% bebas kamera &amp; mikrofon.
        </p>
      </motion.div>
    </div>
  );
}
