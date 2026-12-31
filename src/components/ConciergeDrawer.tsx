import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { MessageSquare, Send, ShieldCheck, X } from 'lucide-react';
import { api } from '../lib/api.ts';
import { authorityLabelId, formatRupiah, formatTimeShort } from '../lib/format.ts';
import type { ChatMessage, HubStateSnapshot, PublicUser } from '../types.ts';

interface ConciergeDrawerProps {
  open: boolean;
  manualFallback: boolean;
  onToggle: () => void;
  onStateSync: (state: HubStateSnapshot, updatedUser?: PublicUser | null) => void;
}

const QUICK_PROMPTS = [
  'Cek bilik Wanita & Pria yang kosong + harga saat ini',
  'Pesan bilik booking jauh hari untuk besok pagi',
  'Apa saja yang gratis vs berbayar & menu vending?',
  'Saya minta refund karena handuk habis',
];

export function ConciergeDrawer({
  open,
  manualFallback,
  onToggle,
  onStateSync,
}: ConciergeDrawerProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Halo! Saya Agen Concierge FreshHub. Saya terhubung ke 5 sub-agen operasional untuk cek bilik Wanita (P1–P4) & Pria (L1–L4), booking jauh hari (pilih tanggal), Vending Plaza (7 mesin), Recharge Lounge, dan tarif dinamis Rp15.000–Rp20.000.',
      timestamp: new Date().toISOString(),
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, open]);

  const sendMessage = async (textOverride?: string) => {
    const content = (textOverride ?? input).trim();
    if (!content || loading) return;
    setInput('');

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: content,
      timestamp: new Date().toISOString(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setLoading(true);

    try {
      const historyPayload = nextHistory
        .filter((m) => !m.error)
        .slice(-6)
        .map((m) => ({ role: m.role, text: m.text }));
      const res = await api.aiChat(content, historyPayload);

      const botMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: res.reply,
        timestamp: new Date().toISOString(),
        toolsUsed: res.toolsUsed.map((t) => ({
          agent: t.agent,
          toolName: t.toolName,
          summary: t.summary,
          authority: t.authority,
        })),
        bookingCreated: res.bookingCreated,
        ticketCreated: res.ticketCreated,
      };
      setMessages((prev) => [...prev, botMsg]);
      onStateSync(res.state, res.user);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: err instanceof Error ? err.message : 'Gagal menghubungi Agen Concierge.',
          timestamp: new Date().toISOString(),
          error: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={onToggle}
        className="fixed bottom-5 right-5 z-30 flex items-center gap-2 rounded-full border border-[#66FFF7] bg-[#00DDD6] px-4 py-3 text-sm font-semibold text-[#033338] shadow-[0_10px_28px_-6px_rgba(0,221,214,0.65)] transition hover:scale-[1.03] hover:bg-[#00EFEA] dark:bg-[#00EFEA] dark:text-[#033338] dark:hover:bg-[#66FFF7]"
        aria-label="Buka Agen Concierge AI"
      >
        <MessageSquare className="h-4 w-4 text-[#033338]" />
        <span>AI Concierge</span>
      </button>
    );
  }

  return (
    <motion.section
      initial={{ opacity: 0, y: 20, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 16, scale: 0.98 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className="hud-glass fixed bottom-5 right-5 z-40 flex h-[min(560px,calc(100vh-6rem))] w-[min(390px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl text-[#00717D] dark:text-slate-100"
      aria-label="Chat Agen Concierge FreshHub"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-200/80 bg-[#00DDD6] px-4 py-3 text-[#033338] dark:border-slate-700/80">
        <div>
          <h3 className="text-sm font-bold">Agen Concierge FreshHub</h3>
          <p className="text-[11px] text-cyan-100">
            {manualFallback ? 'Mode Manual Fallback aktif' : 'Orkestrator + 5 Sub-Agen aktif'}
          </p>
        </div>
        <button
          type="button"
          onClick={onToggle}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-cyan-100 transition hover:bg-white/10"
          aria-label="Tutup chat concierge"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Messages */}
      <div className="fresh-scroll flex-1 space-y-3 overflow-y-auto p-4">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div
              className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                msg.role === 'user'
                  ? 'bg-[#00DDD6] text-[#033338] dark:bg-[#00EFEA] dark:text-[#033338]'
                  : msg.error
                    ? 'border border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300'
                    : 'border border-slate-200 bg-white/95 text-[#00717D] dark:border-slate-700 dark:bg-[#084A58]/88 dark:text-slate-100'
              }`}
            >
              <p className="whitespace-pre-wrap">{msg.text}</p>

              {msg.toolsUsed && msg.toolsUsed.length > 0 && (
                <div className="mt-2 space-y-1 border-t border-slate-200/70 pt-2 text-[11px] dark:border-slate-700/70">
                  {msg.toolsUsed.map((t, idx) => (
                    <div key={`${msg.id}-t-${idx}`} className="text-slate-600 dark:text-slate-300">
                      <span className="font-semibold text-[#009DA8] dark:text-[#00DDD6]">
                        {t.agent}
                      </span>{' '}
                      · {authorityLabelId(t.authority)}: {t.summary}
                    </div>
                  ))}
                </div>
              )}

              {msg.bookingCreated && (
                <div className="mt-2.5 flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs dark:border-slate-700 dark:bg-slate-800">
                  <img
                    src={msg.bookingCreated.qrDataUrl}
                    alt={`QR ${msg.bookingCreated.code}`}
                    className="h-14 w-14 rounded-lg border border-slate-200"
                  />
                  <div>
                    <p className="font-mono-num font-bold">{msg.bookingCreated.code}</p>
                    <p>{msg.bookingCreated.zoneName}</p>
                    <p className="font-mono-num text-[#009DA8] dark:text-[#00DDD6]">
                      {msg.bookingCreated.paidWithFreshPass
                        ? 'FreshPass'
                        : formatRupiah(msg.bookingCreated.finalPrice)}
                    </p>
                  </div>
                </div>
              )}

              {msg.ticketCreated && (
                <div className="mt-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
                  Tiket eskalasi dibuat: {msg.ticketCreated.id} ({msg.ticketCreated.category})
                </div>
              )}
            </div>
            <span className="font-mono-num mt-1 px-1 text-[10px] text-slate-400">
              {formatTimeShort(msg.timestamp)}
            </span>
          </div>
        ))}
        {loading && (
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Agen Orkestrator sedang berkoordinasi dengan sub-agen...
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Quick prompts */}
      <div className="flex gap-1.5 overflow-x-auto border-t border-slate-200/70 px-3 py-2 dark:border-slate-700/70">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={loading}
            onClick={() => sendMessage(q)}
            className="whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:border-[#00EFEA] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage();
        }}
        className="flex items-center gap-2 border-t border-slate-200/80 p-3 dark:border-slate-700/80"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={manualFallback ? 'AI dijeda (Manual Fallback)...' : 'Tanya slot, pesan, atau keluhan...'}
          disabled={loading}
          className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-[#00717D] outline-none focus:border-[#00C8C4] dark:border-slate-700 dark:bg-[#084A58] dark:text-slate-100"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#00DDD6] text-[#033338] transition hover:bg-[#00EFEA] disabled:opacity-45 dark:bg-[#00EFEA] dark:text-[#033338]"
          aria-label="Kirim pesan"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>

      <div className="flex items-center justify-center gap-1 border-t border-slate-200/60 bg-slate-50/70 py-1.5 text-[10px] text-slate-500 dark:border-slate-800 dark:bg-[#063E4A]/70 dark:text-slate-400">
        <ShieldCheck className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
        Area mandi bebas kamera &amp; mikrofon · Keluhan diteruskan ke staf
      </div>
    </motion.section>
  );
}
