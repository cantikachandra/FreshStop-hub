import type {
  AgentName,
  BookingRecord,
  CommunityEvent,
  DynamicPricingProposal,
  EscalationTicket,
  HubStateSnapshot,
  PublicUser,
  RatingEntry,
  RestockDraft,
  ShowerGender,
  WaitlistEntry,
} from '../types.ts';

const TOKEN_STORAGE_KEY = 'freshhub_auth_token';

let inMemoryToken: string | null = null;

function readStoredToken(): string | null {
  if (inMemoryToken) return inMemoryToken;
  try {
    const saved = window.localStorage.getItem(TOKEN_STORAGE_KEY);
    if (saved) {
      inMemoryToken = saved;
      return saved;
    }
  } catch {
    // Ignore storage restrictions in sandboxed iframes
  }
  return null;
}

function saveStoredToken(token: string | null): void {
  inMemoryToken = token;
  try {
    if (token) window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage restrictions in sandboxed iframes
  }
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = readStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string> | undefined) ?? {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, {
    credentials: 'include',
    ...options,
    headers,
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    if (res.status === 401 && url !== '/api/auth/login' && url !== '/api/auth/register') {
      saveStoredToken(null);
    }
    throw new Error(data.error ?? `Permintaan gagal (${res.status})`);
  }
  return data;
}

export const api = {
  getMe: () => apiFetch<{ user: PublicUser | null }>('/api/auth/me'),
  login: async (email: string, password: string) => {
    const res = await apiFetch<{ user: PublicUser; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    if (res.token) saveStoredToken(res.token);
    return res;
  },
  register: async (name: string, email: string, password: string) => {
    const res = await apiFetch<{ user: PublicUser; token: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    });
    if (res.token) saveStoredToken(res.token);
    return res;
  },
  logout: async () => {
    try {
      return await apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
    } finally {
      saveStoredToken(null);
    }
  },

  getHubState: () => apiFetch<HubStateSnapshot>('/api/hub/state'),

  getPricingPreview: (date: string) =>
    apiFetch<{ demandPricing: HubStateSnapshot['demandPricing'] }>(
      `/api/hub/pricing-preview?date=${encodeURIComponent(date)}`,
    ),

  createBooking: (payload: {
    serviceId: string;
    zoneId?: string;
    bookingMode?: 'advance' | 'walkin';
    gender?: 'female' | 'male';
    bookingDate?: string;
    bookingTimeSlot?: string;
    addons?: string[];
    instantItemChoice?: string;
    paymentMethod: 'qris' | 'freshpass' | 'wallet';
    notes?: string;
  }) =>
    apiFetch<{ booking: BookingRecord; user: PublicUser; state: HubStateSnapshot }>('/api/bookings', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  triggerOtw: (zoneId: string, etaMinutes = 8) =>
    apiFetch<{ state: HubStateSnapshot }>(`/api/zones/${encodeURIComponent(zoneId)}/otw`, {
      method: 'POST',
      body: JSON.stringify({ etaMinutes }),
    }),

  simulateDelay: (bookingId: string) =>
    apiFetch<{ booking: BookingRecord; user: PublicUser; state: HubStateSnapshot }>(
      `/api/bookings/${encodeURIComponent(bookingId)}/simulate-delay`,
      { method: 'POST' },
    ),

  subscribeFreshPass: () =>
    apiFetch<{ user: PublicUser; state: HubStateSnapshot }>('/api/freshpass/subscribe', {
      method: 'POST',
    }),

  adminVerifyReady: (zoneId: string) =>
    apiFetch<{ state: HubStateSnapshot }>(
      `/api/admin/zones/${encodeURIComponent(zoneId)}/verify-ready`,
      { method: 'POST' },
    ),
  adminFinishSession: (zoneId: string) =>
    apiFetch<{ state: HubStateSnapshot }>(
      `/api/admin/zones/${encodeURIComponent(zoneId)}/finish-session`,
      { method: 'POST' },
    ),
  adminSimulateSla: (zoneId: string) =>
    apiFetch<{ state: HubStateSnapshot }>(
      `/api/admin/zones/${encodeURIComponent(zoneId)}/simulate-sla`,
      { method: 'POST' },
    ),
  adminReviewRestock: (id: string, decision: 'approved' | 'rejected') =>
    apiFetch<{ draft: RestockDraft; state: HubStateSnapshot }>(
      `/api/admin/restock/${encodeURIComponent(id)}/review`,
      { method: 'POST', body: JSON.stringify({ decision }) },
    ),
  adminReviewPricing: (id: string, decision: 'approved' | 'rejected') =>
    apiFetch<{ proposal: DynamicPricingProposal; state: HubStateSnapshot }>(
      `/api/admin/pricing/${encodeURIComponent(id)}/review`,
      { method: 'POST', body: JSON.stringify({ decision }) },
    ),
  joinWaitlist: (gender: ShowerGender, preferredZoneId?: string | null) =>
    apiFetch<{ entry: WaitlistEntry; state: HubStateSnapshot }>('/api/waitlist', {
      method: 'POST',
      body: JSON.stringify({ gender, preferredZoneId: preferredZoneId ?? null }),
    }),
  markWaitlistOtw: (id: string, etaMinutes = 10) =>
    apiFetch<{ entry: WaitlistEntry; state: HubStateSnapshot }>(
      `/api/waitlist/${encodeURIComponent(id)}/otw`,
      { method: 'POST', body: JSON.stringify({ etaMinutes }) },
    ),
  cancelWaitlist: (id: string) =>
    apiFetch<{ ok: boolean; state: HubStateSnapshot }>(
      `/api/waitlist/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    ),

  toggleCommunityEvent: (id: string) =>
    apiFetch<{ event: CommunityEvent; user: PublicUser; state: HubStateSnapshot }>(
      `/api/community/${encodeURIComponent(id)}/toggle`,
      { method: 'POST' },
    ),

  submitRating: (stars: number, comment: string, bookingCode?: string | null) =>
    apiFetch<{ rating: RatingEntry; user: PublicUser; state: HubStateSnapshot }>('/api/ratings', {
      method: 'POST',
      body: JSON.stringify({ stars, comment, bookingCode: bookingCode ?? null }),
    }),

  submitComplaint: (category: 'refund' | 'complaint' | 'technical', summary: string) =>
    apiFetch<{ ticket: EscalationTicket; state: HubStateSnapshot }>('/api/complaints', {
      method: 'POST',
      body: JSON.stringify({ category, summary }),
    }),

  adminResolveTicket: (id: string, note: string, refundAmount = 0) =>
    apiFetch<{ ticket: EscalationTicket; state: HubStateSnapshot }>(
      `/api/admin/tickets/${encodeURIComponent(id)}/resolve`,
      { method: 'POST', body: JSON.stringify({ note, refundAmount }) },
    ),
  adminSetTariffBounds: (minTariff: number, maxTariff: number) =>
    apiFetch<{ demandPricing: HubStateSnapshot['demandPricing']; state: HubStateSnapshot }>(
      '/api/admin/pricing/tariff-bounds',
      { method: 'POST', body: JSON.stringify({ minTariff, maxTariff }) },
    ),
  adminSetCrowdOverride: (percent: number | null) =>
    apiFetch<{ demandPricing: HubStateSnapshot['demandPricing']; state: HubStateSnapshot }>(
      '/api/admin/pricing/crowd-override',
      { method: 'POST', body: JSON.stringify({ percent }) },
    ),
  adminSetManualFallback: (enabled: boolean) =>
    apiFetch<{ manualFallback: boolean; state: HubStateSnapshot }>('/api/admin/manual-fallback', {
      method: 'POST',
      body: JSON.stringify({ enabled }),
    }),

  aiChat: (message: string, history: Array<{ role: 'user' | 'assistant'; text: string }>) =>
    apiFetch<{
      reply: string;
      toolsUsed: Array<{
        agent: AgentName;
        toolName: string;
        summary: string;
        authority: 'autonomous' | 'awaiting_human' | 'escalated' | 'blocked_policy';
      }>;
      bookingCreated: BookingRecord | null;
      ticketCreated: EscalationTicket | null;
      user: PublicUser | null;
      state: HubStateSnapshot;
    }>('/api/ai/chat', {
      method: 'POST',
      body: JSON.stringify({ message, history }),
    }),

  adminRunAiCycle: () =>
    apiFetch<{
      reply: string;
      toolsUsed: Array<{
        agent: AgentName;
        toolName: string;
        summary: string;
        authority: 'autonomous' | 'awaiting_human' | 'escalated' | 'blocked_policy';
      }>;
      state: HubStateSnapshot;
    }>('/api/admin/ai/run-cycle', { method: 'POST' }),
};
