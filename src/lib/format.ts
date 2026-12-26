export function formatRupiah(amount: number): string {
  return `Rp${Math.round(amount).toLocaleString('id-ID')}`;
}

export function formatTimeShort(iso: string | null | undefined): string {
  if (!iso) return '-';
  const d = new Date(iso);
  return d.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function elapsedMinutesSince(iso: string | null | undefined): number {
  if (!iso) return 0;
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
}

export function statusLabelId(status: 'available' | 'cleaning' | 'occupied'): string {
  if (status === 'available') return 'Tersedia';
  if (status === 'cleaning') return 'Sedang Dibersihkan';
  return 'Sedang Terisi';
}

export function authorityLabelId(
  authority: 'autonomous' | 'awaiting_human' | 'escalated' | 'blocked_policy',
): string {
  if (authority === 'autonomous') return 'Otonom';
  if (authority === 'awaiting_human') return 'Menunggu Manusia';
  if (authority === 'escalated') return 'Eskalasi Staf';
  return 'Diblokir Kebijakan';
}
