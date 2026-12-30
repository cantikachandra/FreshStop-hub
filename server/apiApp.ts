import 'dotenv/config';
import express from 'express';
import { z } from 'zod';
import { runOrchestratorMessage } from './orchestrator.ts';
import { store, verifySessionToken } from './store.ts';
import type { PublicUser } from '../src/types.ts';

const COOKIE_NAME = 'freshhub_session';

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    out[key] = val;
  }
  return out;
}

function getRequestUser(req: express.Request): PublicUser | null {
  const auth = req.headers.authorization;
  let token: string | undefined;
  if (auth && auth.startsWith('Bearer ')) {
    token = auth.slice(7).trim();
  } else {
    token = parseCookies(req.headers.cookie)[COOKIE_NAME];
  }
  if (!token) return null;
  const verified = verifySessionToken(token);
  if (!verified) return null;
  return store.resolveUserFromClaims(verified);
}

function isHttpsRequest(req: express.Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] ?? '').split(',')[0].trim();
  return req.secure || proto === 'https' || process.env.NODE_ENV === 'production';
}

function setSessionCookie(req: express.Request, res: express.Response, token: string): void {
  const secure = isHttpsRequest(req);
  const sameSite = secure ? 'None; Secure; Partitioned' : 'Lax';
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=${sameSite}; Max-Age=${60 * 60 * 24 * 7}`,
  );
}

function clearSessionCookie(req: express.Request, res: express.Response): void {
  const secure = isHttpsRequest(req);
  const sameSite = secure ? 'None; Secure; Partitioned' : 'Lax';
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=${sameSite}; Max-Age=0`,
  );
}

export function createApiApp(): express.Express {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  // Ensure store QR assets are ready on both long-lived Node servers and serverless cold starts
  app.use('/api', async (_req, _res, next) => {
    try {
      await store.ensureInitialized();
      next();
    } catch (err) {
      next(err);
    }
  });

  const requireAuth = (
    req: express.Request,
    res: express.Response,
    next: express.NextFunction,
  ): void => {
    const user = getRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Silakan masuk terlebih dahulu untuk melanjutkan.' });
      return;
    }
    res.locals.user = user;
    next();
  };

  const requireAdmin = (
    req: express.Request,
    res: express.Response,
    next: express.NextFunction,
  ): void => {
    const user = getRequestUser(req);
    if (!user) {
      res.status(401).json({ error: 'Autentikasi diperlukan.' });
      return;
    }
    if (user.role !== 'admin') {
      res.status(403).json({ error: 'Akses terbatas hanya untuk Admin / Staf FreshHub.' });
      return;
    }
    res.locals.user = user;
    next();
  };

  // --- AUTH ---
  app.get('/api/auth/me', (req, res) => {
    const user = getRequestUser(req);
    res.json({ user });
  });

  app.post('/api/auth/login', (req, res) => {
    const parsed = z
      .object({
        email: z.string().email(),
        password: z.string().min(6),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Email atau kata sandi tidak valid.' });
      return;
    }
    const result = store.authenticate(parsed.data.email, parsed.data.password);
    if (!result) {
      res.status(401).json({ error: 'Email atau kata sandi tidak cocok.' });
      return;
    }
    setSessionCookie(req, res, result.token);
    res.json({ user: result.user, token: result.token });
  });

  app.post('/api/auth/register', (req, res) => {
    const parsed = z
      .object({
        name: z.string().min(2).max(80),
        email: z.string().email(),
        password: z.string().min(6).max(128),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Data pendaftaran belum lengkap (password minimal 6 karakter).' });
      return;
    }
    try {
      const result = store.register(parsed.data.name, parsed.data.email, parsed.data.password);
      setSessionCookie(req, res, result.token);
      res.status(201).json({ user: result.user, token: result.token });
    } catch (err) {
      res.status(409).json({ error: err instanceof Error ? err.message : 'Gagal mendaftar.' });
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  // --- HUB STATE ---
  app.get('/api/hub/state', (req, res) => {
    const user = getRequestUser(req);
    res.json(store.getSnapshot(user));
  });

  app.get('/api/hub/pricing-preview', (req, res) => {
    const dateParam = typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
      ? req.query.date
      : undefined;
    res.json({ demandPricing: store.computeDemandPricing(dateParam) });
  });

  // --- BOOKINGS & OTW ---
  app.post('/api/bookings', requireAuth, async (req, res) => {
    const user = res.locals.user as PublicUser;
    const parsed = z
      .object({
        serviceId: z.string().min(1),
        zoneId: z.string().optional(),
        bookingMode: z.enum(['advance', 'walkin']).optional(),
        gender: z.enum(['female', 'male']).optional(),
        bookingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        bookingTimeSlot: z.string().max(32).optional(),
        addons: z.array(z.string()).optional(),
        instantItemChoice: z.string().max(80).optional(),
        paymentMethod: z.enum(['qris', 'freshpass', 'wallet']),
        notes: z.string().max(240).optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Data booking tidak valid.' });
      return;
    }
    try {
      const booking = await store.createBooking({
        userId: user.id,
        ...parsed.data,
      });
      const updatedUser = store.getUserById(user.id) ?? user;
      res.status(201).json({ booking, user: updatedUser, state: store.getSnapshot(updatedUser) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Booking gagal dibuat.' });
    }
  });

  app.post('/api/zones/:id/otw', (req, res) => {
    const user = getRequestUser(req);
    const eta = z.object({ etaMinutes: z.number().min(2).max(45).optional() }).safeParse(req.body);
    try {
      const zone = store.triggerOtwForZone(
        req.params.id,
        user,
        eta.success ? (eta.data.etaMinutes ?? 8) : 8,
      );
      res.json({ zone, state: store.getSnapshot(user) });
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Zona tidak ditemukan.' });
    }
  });

  app.post('/api/bookings/:id/reschedule', requireAuth, (req, res) => {
    const user = res.locals.user as PublicUser;
    const parsed = z.object({ minutesFromNow: z.number().min(5).max(240) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Waktu baru tidak valid.' });
      return;
    }
    try {
      const booking = store.rescheduleBooking(req.params.id, parsed.data.minutesFromNow, user);
      res.json({ booking, state: store.getSnapshot(user) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal pindah jadwal.' });
    }
  });

  app.post('/api/bookings/:id/simulate-delay', requireAuth, (req, res) => {
    const user = res.locals.user as PublicUser;
    try {
      const result = store.simulateDelayGuarantee(req.params.id, user);
      res.json({ ...result, state: store.getSnapshot(result.user) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal simulasi.' });
    }
  });

  app.post('/api/freshpass/subscribe', requireAuth, (req, res) => {
    const user = res.locals.user as PublicUser;
    try {
      const updatedUser = store.subscribeFreshPass(user.id);
      res.json({ user: updatedUser, state: store.getSnapshot(updatedUser) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal aktivasi FreshPass.' });
    }
  });

  // --- WAITLIST / ANTREAN ---
  app.post('/api/waitlist', requireAuth, (req, res) => {
    const user = res.locals.user as PublicUser;
    const parsed = z
      .object({
        gender: z.enum(['female', 'male']),
        preferredZoneId: z.string().optional().nullable(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Pilihan sayap kamar mandi tidak valid.' });
      return;
    }
    const entry = store.joinWaitlist(user, parsed.data.gender, parsed.data.preferredZoneId ?? null);
    res.status(201).json({ entry, state: store.getSnapshot(user) });
  });

  app.post('/api/waitlist/:id/otw', requireAuth, (req, res) => {
    const user = res.locals.user as PublicUser;
    const parsed = z.object({ etaMinutes: z.number().min(2).max(60).optional() }).safeParse(req.body);
    try {
      const entry = store.markWaitlistOtw(
        req.params.id,
        user,
        parsed.success ? (parsed.data.etaMinutes ?? 10) : 10,
      );
      res.json({ entry, state: store.getSnapshot(user) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal memperbarui status Berangkat.' });
    }
  });

  app.delete('/api/waitlist/:id', requireAuth, (req, res) => {
    const user = res.locals.user as PublicUser;
    try {
      store.cancelWaitlist(req.params.id, user);
      res.json({ ok: true, state: store.getSnapshot(user) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal membatalkan antrean.' });
    }
  });

  // --- KOMUNITAS LARI ---
  app.post('/api/community/:id/toggle', requireAuth, (req, res) => {
    const user = res.locals.user as PublicUser;
    try {
      const event = store.toggleCommunityEvent(req.params.id, user);
      const updatedUser = store.getUserById(user.id) ?? user;
      res.json({ event, user: updatedUser, state: store.getSnapshot(updatedUser) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal memperbarui keikutsertaan.' });
    }
  });

  // --- RATING & KOMPLAIN ---
  app.post('/api/ratings', requireAuth, (req, res) => {
    const user = res.locals.user as PublicUser;
    const parsed = z
      .object({
        stars: z.number().min(1).max(5),
        comment: z.string().max(400).optional(),
        bookingCode: z.string().max(40).optional().nullable(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Rating bintang harus 1–5.' });
      return;
    }
    const rating = store.submitRating({
      user,
      stars: parsed.data.stars,
      comment: parsed.data.comment ?? '',
      bookingCode: parsed.data.bookingCode ?? null,
    });
    const updatedUser = store.getUserById(user.id) ?? user;
    res.status(201).json({ rating, user: updatedUser, state: store.getSnapshot(updatedUser) });
  });

  app.post('/api/complaints', requireAuth, (req, res) => {
    const user = res.locals.user as PublicUser;
    const parsed = z
      .object({
        category: z.enum(['refund', 'complaint', 'technical']),
        summary: z.string().min(5).max(500),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Jelaskan kendala atau permintaan refund minimal 5 karakter.' });
      return;
    }
    const ticket = store.createEscalationTicket({
      userId: user.id,
      userName: user.name,
      userEmail: user.email,
      category: parsed.data.category,
      severity: parsed.data.category === 'refund' ? 'high' : 'medium',
      summary: parsed.data.summary,
      createdByAgent: 'Concierge',
    });
    res.status(201).json({ ticket, state: store.getSnapshot(user) });
  });

  // --- ADMIN HUMAN-IN-THE-LOOP CONTROLS ---
  app.post('/api/admin/zones/:id/verify-ready', requireAdmin, (req, res) => {
    const admin = res.locals.user as PublicUser;
    try {
      const zone = store.verifyZoneReadyByHuman(req.params.id, admin);
      res.json({ zone, state: store.getSnapshot(admin) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal verifikasi bilik.' });
    }
  });

  app.post('/api/admin/zones/:id/finish-session', requireAdmin, (req, res) => {
    const admin = res.locals.user as PublicUser;
    try {
      const zone = store.finishShowerSession(req.params.id, admin.name);
      res.json({ zone, state: store.getSnapshot(admin) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal mengakhiri sesi.' });
    }
  });

  app.post('/api/admin/zones/:id/simulate-sla', requireAdmin, (req, res) => {
    const admin = res.locals.user as PublicUser;
    try {
      const zone = store.triggerCleaningSlaDemo(req.params.id);
      res.json({ zone, state: store.getSnapshot(admin) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal simulasi SLA.' });
    }
  });

  app.post('/api/admin/restock/:id/review', requireAdmin, (req, res) => {
    const admin = res.locals.user as PublicUser;
    const parsed = z.object({ decision: z.enum(['approved', 'rejected']) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Keputusan tidak valid.' });
      return;
    }
    try {
      const draft = store.reviewRestockDraft(req.params.id, parsed.data.decision, admin);
      res.json({ draft, state: store.getSnapshot(admin) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal memproses draf.' });
    }
  });

  app.post('/api/admin/pricing/:id/review', requireAdmin, (req, res) => {
    const admin = res.locals.user as PublicUser;
    const parsed = z.object({ decision: z.enum(['approved', 'rejected']) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Keputusan tidak valid.' });
      return;
    }
    try {
      const proposal = store.reviewPricingProposal(req.params.id, parsed.data.decision, admin);
      res.json({ proposal, state: store.getSnapshot(admin) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal memproses usulan harga.' });
    }
  });

  app.post('/api/admin/tickets/:id/resolve', requireAdmin, (req, res) => {
    const admin = res.locals.user as PublicUser;
    const parsed = z
      .object({
        note: z.string().max(240).optional(),
        refundAmount: z.number().min(0).max(500000).optional(),
      })
      .safeParse(req.body);
    try {
      const ticket = store.resolveTicket(
        req.params.id,
        parsed.success ? (parsed.data.note ?? '') : '',
        admin,
        parsed.success ? (parsed.data.refundAmount ?? 0) : 0,
      );
      res.json({ ticket, state: store.getSnapshot(admin) });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menyelesaikan tiket.' });
    }
  });

  app.post('/api/admin/pricing/tariff-bounds', requireAdmin, (req, res) => {
    const admin = res.locals.user as PublicUser;
    const parsed = z
      .object({
        minTariff: z.number().min(10000).max(50000),
        maxTariff: z.number().min(10000).max(60000),
      })
      .safeParse(req.body);
    if (!parsed.success || parsed.data.maxTariff < parsed.data.minTariff) {
      res.status(400).json({ error: 'Batas tarif tidak valid (Tarif Maks harus >= Tarif Min).' });
      return;
    }
    const demandPricing = store.setTariffBounds(
      parsed.data.minTariff,
      parsed.data.maxTariff,
      admin,
    );
    res.json({ demandPricing, state: store.getSnapshot(admin) });
  });

  app.post('/api/admin/pricing/crowd-override', requireAdmin, (req, res) => {
    const admin = res.locals.user as PublicUser;
    const parsed = z
      .object({ percent: z.number().min(0).max(100).nullable() })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Persentase keramaian harus 0–100 atau null.' });
      return;
    }
    const demandPricing = store.setCrowdOverride(parsed.data.percent, admin);
    res.json({ demandPricing, state: store.getSnapshot(admin) });
  });

  app.post('/api/admin/manual-fallback', requireAdmin, (req, res) => {
    const admin = res.locals.user as PublicUser;
    const parsed = z.object({ enabled: z.boolean() }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Parameter enabled tidak valid.' });
      return;
    }
    const enabled = store.setManualFallback(parsed.data.enabled, admin);
    res.json({ manualFallback: enabled, state: store.getSnapshot(admin) });
  });

  // --- REAL GEMINI MULTI-AGENT AI ENDPOINTS ---
  app.post('/api/ai/chat', async (req, res) => {
    const user = getRequestUser(req);
    const parsed = z
      .object({
        message: z.string().min(1).max(1200),
        history: z
          .array(
            z.object({
              role: z.enum(['user', 'assistant']),
              text: z.string().max(2000),
            }),
          )
          .optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Pesan tidak boleh kosong.' });
      return;
    }
    try {
      const result = await runOrchestratorMessage({
        message: parsed.data.message,
        history: parsed.data.history ?? [],
        user,
      });
      res.json({
        ...result,
        user: user ? store.getUserById(user.id) : null,
        state: store.getSnapshot(user),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menghubungi Agen AI Gemini.';
      res.status(502).json({ error: msg });
    }
  });

  app.post('/api/admin/ai/run-cycle', requireAdmin, async (_req, res) => {
    const admin = res.locals.user as PublicUser;
    try {
      const result = await runOrchestratorMessage({
        message:
          'Jalankan siklus audit operasional singkat: periksa ketersediaan bilik, status pembersihan yang melewati SLA, item stok rendah yang perlu draf restock, dan analisis apakah perlu usulan diskon jam sepi (maks 20%). Laporkan ringkas dalam 3 poin.',
        history: [],
        user: admin,
      });
      res.json({ ...result, state: store.getSnapshot(admin) });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menjalankan siklus audit AI.';
      res.status(502).json({ error: msg });
    }
  });

  return app;
}
