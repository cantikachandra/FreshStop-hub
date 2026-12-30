import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import QRCode from 'qrcode';
import type {
  AgentName,
  AiOrchestratorLog,
  BookingMode,
  BookingRecord,
  CommunityEvent,
  DemandPricingSnapshot,
  DynamicPricingProposal,
  EscalationTicket,
  HubStateSnapshot,
  HubZone,
  InventoryItem,
  PublicUser,
  RatingEntry,
  RestockDraft,
  ServiceCatalogItem,
  ShowerGender,
  UserRole,
  WaitlistEntry,
} from '../src/types.ts';

interface StoredUser extends PublicUser {
  passwordHash: string;
  passwordSalt: string;
}

interface FreshHubDb {
  users: StoredUser[];
  zones: HubZone[];
  services: ServiceCatalogItem[];
  inventory: InventoryItem[];
  restockDrafts: RestockDraft[];
  pricingProposals: DynamicPricingProposal[];
  tickets: EscalationTicket[];
  waitlist: WaitlistEntry[];
  communityEvents: CommunityEvent[];
  ratings: RatingEntry[];
  aiLogs: AiOrchestratorLog[];
  bookings: BookingRecord[];
  manualFallback: boolean;
  crowdOverridePercent: number | null;
  minShowerTariff: number;
  maxShowerTariff: number;
}

function loadOrCreateSessionSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    return process.env.SESSION_SECRET;
  }
  const keyFile = path.join(os.tmpdir(), '.freshhub_session_secret');
  try {
    if (fs.existsSync(keyFile)) {
      const existing = fs.readFileSync(keyFile, 'utf8').trim();
      if (existing.length >= 32) return existing;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(keyFile, generated, { mode: 0o600 });
    return generated;
  } catch {
    const g = globalThis as { __freshHubSecret?: string };
    if (!g.__freshHubSecret) {
      g.__freshHubSecret = crypto.randomBytes(32).toString('hex');
    }
    return g.__freshHubSecret;
  }
}

const SESSION_SECRET = loadOrCreateSessionSecret();
const MAX_DYNAMIC_DISCOUNT_PERCENT = 20;
const CLEANING_SLA_MINUTES = 5;
const GUARANTEE_CREDIT_AMOUNT = 10000;
const DEFAULT_MIN_SHOWER_TARIFF = 15000;
const DEFAULT_MAX_SHOWER_TARIFF = 20000;
const BASE_SHOWER_PRICE = 17500;

function todayDateString(): string {
  const now = new Date();
  const wib = new Date(now.getTime() + 7 * 3600000);
  return wib.toISOString().slice(0, 10);
}

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(4).toString('hex')}`;
}

function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const usedSalt = salt ?? crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, usedSalt, 64).toString('hex');
  return { hash, salt: usedSalt };
}

export function verifyPassword(password: string, storedHash: string, salt: string): boolean {
  const computed = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(storedHash, 'hex');
  if (computed.length !== expected.length) return false;
  return crypto.timingSafeEqual(computed, expected);
}

export interface SessionClaims {
  userId: string;
  role: UserRole;
  name?: string;
  email?: string;
}

export function signSessionToken(user: PublicUser): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: user.id,
      role: user.role,
      name: user.name,
      email: user.email,
      exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
    }),
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string): SessionClaims | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sub?: string;
      role?: UserRole;
      name?: string;
      email?: string;
      exp?: number;
    };
    if (!decoded.sub || !decoded.role || !decoded.exp || decoded.exp < Date.now()) {
      return null;
    }
    return {
      userId: decoded.sub,
      role: decoded.role,
      name: decoded.name,
      email: decoded.email,
    };
  } catch {
    return null;
  }
}

export function toPublicUser(user: StoredUser): PublicUser {
  const { passwordHash: _h, passwordSalt: _s, ...pub } = user;
  return pub;
}

export async function generateQrDataUrl(payload: string): Promise<string> {
  return QRCode.toDataURL(payload, {
    width: 240,
    margin: 2,
    color: {
      dark: '#0F294A',
      light: '#F8FAFC',
    },
  });
}

const SERVICES: ServiceCatalogItem[] = [
  {
    id: 'shower-15',
    name: 'Smart Shower 15 Menit',
    category: 'shower',
    price: BASE_SHOWER_PRICE,
    unitLabel: 'Rp15rb–20rb dinamis',
    description:
      'Tarif mandi dinamis Rp15.000–Rp20.000 sesuai keterisian & terkunci setelah dibayar. Sabun & sampo organik GRATIS.',
    includes: [
      'Akses QR bilik privat 15 menit',
      'Water heater digital 38–41°C',
      'Sabun & sampo organik GRATIS',
    ],
    eligibleForDynamicPricing: true,
  },
  {
    id: 'bundle-fresh-go',
    name: 'Paket Fresh & Go',
    category: 'bundle',
    price: 45000,
    unitLabel: 'paket lengkap',
    description:
      'Mandi segar lengkap: bilik privat + sabun & sampo GRATIS + handuk + loker 12 jam + 1 item minuman/instan vending.',
    includes: [
      'Smart Shower 15 menit + water heater',
      'Sabun & sampo organik GRATIS',
      'Handuk mikrofiber + Loker 12 jam',
      '1 pilihan minuman/instan vending',
    ],
    eligibleForDynamicPricing: true,
  },
  {
    id: 'addon-towel',
    name: 'Handuk Mikrofiber',
    category: 'addon',
    price: 10000,
    unitLabel: 'berbayar',
    description: 'Handuk mikrofiber hangat steril UV (layanan tambahan berbayar).',
    includes: ['Handuk besar steril UV'],
    eligibleForDynamicPricing: false,
    isPaidAddon: true,
  },
  {
    id: 'addon-hairdryer',
    name: 'Sewa Hairdryer Ionic',
    category: 'addon',
    price: 8000,
    unitLabel: 'berbayar',
    description: 'Pengering rambut ionic cepat kering untuk pemakaian di area vanity (berbayar).',
    includes: ['Hairdryer ionic 1800W higienis'],
    eligibleForDynamicPricing: false,
    isPaidAddon: true,
  },
  {
    id: 'addon-oral-care',
    name: 'Odol & Sikat Gigi',
    category: 'addon',
    price: 7000,
    unitLabel: 'berbayar',
    description: 'Paket odol & sikat gigi sekali pakai tersegel (sabun & sampo tetap GRATIS).',
    includes: ['Sikat gigi lembut tersegel', 'Odol travel mint'],
    eligibleForDynamicPricing: false,
    isPaidAddon: true,
  },
  {
    id: 'addon-locker',
    name: 'Loker Digital 12 Jam',
    category: 'addon',
    price: 10000,
    unitLabel: '12 jam',
    description: 'Smart Locker dengan kunci QR dinamis untuk tas kerja, laptop, atau perlengkapan lari.',
    includes: ['Kapasitas ransel & laptop', 'Port pengisian daya USB-C'],
    eligibleForDynamicPricing: false,
    isPaidAddon: true,
  },
  {
    id: 'vending-instant',
    name: 'Vending Machine & Instan',
    category: 'vending',
    price: 15000,
    unitLabel: 'per item',
    description:
      'Self-service otomatis tanpa kafe: kopi instan panas/dingin, minuman elektrolit, cup noodle, & snack energi.',
    includes: ['Dispenser air panas otomatis', 'Pengambilan instan kode QR'],
    eligibleForDynamicPricing: true,
  },
  {
    id: 'freshpass-monthly',
    name: 'Member FreshPass',
    category: 'membership',
    price: 399000,
    unitLabel: 'per bulan',
    description:
      'Keanggotaan bulanan hemat: 8x mandi, gratis handuk & loker, kebal kenaikan harga jam ramai, & prioritas booking jauh hari.',
    includes: [
      '8x sesi Smart Shower / bulan',
      'Gratis handuk & loker 12 jam',
      'Bebas surge pricing jam ramai',
      'Prioritas slot booking tanggal',
    ],
    eligibleForDynamicPricing: false,
  },
];

function createInitialDb(): FreshHubDb {
  const now = Date.now();
  const minsAgo = (m: number) => new Date(now - m * 60000).toISOString();
  const today = todayDateString();

  const budiPw = hashPassword('FreshHub2026!');
  const adminPw = hashPassword('AdminFresh2026!');

  const users: StoredUser[] = [
    {
      id: 'user-budi',
      name: 'Budi Santoso',
      email: 'budi@freshhub.id',
      role: 'customer',
      freshPassActive: true,
      freshPassQuotaRemaining: 6,
      freshPassQuotaTotal: 8,
      freshPassExpiresAt: new Date(now + 22 * 86400000).toISOString(),
      streakDays: 7,
      points: 1450,
      walletBalance: 10000,
      createdAt: minsAgo(60 * 24 * 35),
      passwordHash: budiPw.hash,
      passwordSalt: budiPw.salt,
    },
    {
      id: 'user-admin',
      name: 'Sari Wulandari',
      email: 'admin@freshhub.id',
      role: 'admin',
      freshPassActive: false,
      freshPassQuotaRemaining: 0,
      freshPassQuotaTotal: 0,
      freshPassExpiresAt: null,
      streakDays: 14,
      points: 0,
      walletBalance: 0,
      createdAt: minsAgo(60 * 24 * 90),
      passwordHash: adminPw.hash,
      passwordSalt: adminPw.salt,
    },
  ];

  const baseFree = ['Sabun Organik (Gratis)', 'Sampo Organik (Gratis)', 'Water Heater Digital'];
  const basePaid = ['Handuk Rp10rb', 'Hairdryer Rp8rb', 'Odol & Sikat Gigi Rp7rb'];

  const zones: HubZone[] = [
    // --- SAYAP WANITA (P1–P4): 2 Booking Jauh Hari + 2 Walk-In ---
    {
      id: 'bilik-1',
      name: 'Shower Wanita — Bilik P1',
      shortLabel: 'P1 (Wanita)',
      kind: 'shower',
      gender: 'female',
      bookingMode: 'advance',
      status: 'available',
      waitMinutes: 0,
      capacityLabel: 'Wanita · Booking Jauh Hari',
      description: 'Bilik mandi tertutup khusus wanita dengan pintu solid tidak transparan dan water heater digital. Dapat dipesan jauh hari dengan pilih tanggal.',
      temperatureC: 39,
      waterHeaterModel: 'Ariston Pro Smart 50L',
      waterPressure: 'Optimal',
      freeAmenities: baseFree,
      paidAmenities: basePaid,
      privacyNote: 'Area khusus wanita. Pintu solid tidak transparan, bebas kamera & mikrofon.',
      lastCleanedBy: 'Rina (Staf)',
      lastCleanedAt: minsAgo(12),
    },
    {
      id: 'bilik-2',
      name: 'Shower Wanita — Bilik P2',
      shortLabel: 'P2 (Wanita)',
      kind: 'shower',
      gender: 'female',
      bookingMode: 'advance',
      status: 'occupied',
      waitMinutes: 9,
      capacityLabel: 'Wanita · Booking Jauh Hari',
      description: 'Bilik mandi tertutup khusus wanita dengan pemanas air instan dan rak tas kering. Slot reservasi tanggal.',
      temperatureC: 40,
      waterHeaterModel: 'Ariston Pro Smart 50L',
      waterPressure: 'Optimal',
      freeAmenities: baseFree,
      paidAmenities: basePaid,
      privacyNote: 'Area khusus wanita. Pintu solid tidak transparan, bebas kamera & mikrofon.',
      currentBookingId: 'bk-active-02',
      currentUserName: 'Nadia Safitri',
      lastCleanedBy: 'Rina (Staf)',
      lastCleanedAt: minsAgo(25),
    },
    {
      id: 'bilik-3',
      name: 'Shower Wanita — Bilik P3',
      shortLabel: 'P3 (Wanita)',
      kind: 'shower',
      gender: 'female',
      bookingMode: 'walkin',
      status: 'cleaning',
      waitMinutes: 3,
      capacityLabel: 'Wanita · Pesan Langsung (Walk-In)',
      description: 'Khusus pesan langsung di tempat (tidak bisa booking jauh hari). Sedang disanitasi oleh petugas.',
      temperatureC: 38,
      waterHeaterModel: 'Ariston Pro Smart 50L',
      waterPressure: 'Siaga',
      freeAmenities: baseFree,
      paidAmenities: basePaid,
      privacyNote: 'Area khusus wanita. Pintu solid tidak transparan, bebas kamera & mikrofon.',
      cleaningStartedAt: minsAgo(2),
      cleaningEscalated: false,
      lastCleanedBy: 'Rina (Staf)',
      lastCleanedAt: minsAgo(38),
    },
    {
      id: 'bilik-4',
      name: 'Shower Wanita — Bilik P4',
      shortLabel: 'P4 (Wanita)',
      kind: 'shower',
      gender: 'female',
      bookingMode: 'walkin',
      status: 'available',
      waitMinutes: 0,
      capacityLabel: 'Wanita · Pesan Langsung (Walk-In)',
      description: 'Khusus pesan langsung di tempat (kuota 50% walk-in). Dekat vanity hairdryer & water heater terpusat.',
      temperatureC: 39,
      waterHeaterModel: 'Ariston Pro Smart 50L',
      waterPressure: 'Optimal',
      freeAmenities: baseFree,
      paidAmenities: basePaid,
      privacyNote: 'Area khusus wanita. Pintu solid tidak transparan, bebas kamera & mikrofon.',
      lastCleanedBy: 'Rina (Staf)',
      lastCleanedAt: minsAgo(8),
    },

    // --- SAYAP PRIA (L1–L4): 2 Booking Jauh Hari + 2 Walk-In ---
    {
      id: 'bilik-5',
      name: 'Shower Pria — Bilik L1',
      shortLabel: 'L1 (Pria)',
      kind: 'shower',
      gender: 'male',
      bookingMode: 'advance',
      status: 'available',
      waitMinutes: 0,
      capacityLabel: 'Pria · Booking Jauh Hari',
      description: 'Bilik mandi tertutup khusus pria dengan pintu solid tidak transparan dan water heater digital. Dapat dipesan jauh hari dengan pilih tanggal.',
      temperatureC: 38,
      waterHeaterModel: 'Modena Smart Heater 50L',
      waterPressure: 'Optimal',
      freeAmenities: baseFree,
      paidAmenities: basePaid,
      privacyNote: 'Area khusus pria. Pintu solid tidak transparan, bebas kamera & mikrofon.',
      lastCleanedBy: 'Dimas (Staf)',
      lastCleanedAt: minsAgo(15),
    },
    {
      id: 'bilik-6',
      name: 'Shower Pria — Bilik L2',
      shortLabel: 'L2 (Pria)',
      kind: 'shower',
      gender: 'male',
      bookingMode: 'advance',
      status: 'occupied',
      waitMinutes: 6,
      capacityLabel: 'Pria · Booking Jauh Hari',
      description: 'Bilik mandi tertutup khusus pria dekat vending instan. Slot reservasi tanggal jauh hari.',
      temperatureC: 39,
      waterHeaterModel: 'Modena Smart Heater 50L',
      waterPressure: 'Optimal',
      freeAmenities: baseFree,
      paidAmenities: basePaid,
      privacyNote: 'Area khusus pria. Pintu solid tidak transparan, bebas kamera & mikrofon.',
      currentBookingId: 'bk-active-06',
      currentUserName: 'Raka Pratama',
      lastCleanedBy: 'Dimas (Staf)',
      lastCleanedAt: minsAgo(31),
    },
    {
      id: 'bilik-7',
      name: 'Shower Pria — Bilik L3',
      shortLabel: 'L3 (Pria)',
      kind: 'shower',
      gender: 'male',
      bookingMode: 'walkin',
      status: 'cleaning',
      waitMinutes: 5,
      capacityLabel: 'Pria · Pesan Langsung (Walk-In)',
      description: 'Khusus pesan langsung di tempat. Menunggu verifikasi petugas setelah sanitasi melewati batas 5 menit.',
      temperatureC: 39,
      waterHeaterModel: 'Modena Smart Heater 50L',
      waterPressure: 'Siaga',
      freeAmenities: baseFree,
      paidAmenities: basePaid,
      privacyNote: 'Area khusus pria. Pintu solid tidak transparan, bebas kamera & mikrofon.',
      cleaningStartedAt: minsAgo(7),
      cleaningEscalated: true,
      lastCleanedBy: 'Dimas (Staf)',
      lastCleanedAt: minsAgo(52),
    },
    {
      id: 'bilik-8',
      name: 'Shower Pria — Bilik L4',
      shortLabel: 'L4 (Pria)',
      kind: 'shower',
      gender: 'male',
      bookingMode: 'walkin',
      status: 'available',
      waitMinutes: 0,
      capacityLabel: 'Pria · Pesan Langsung (Walk-In)',
      description: 'Khusus pesan langsung di tempat (kuota 50% walk-in) dengan pemanas air cepat dan pengait pakaian lari.',
      temperatureC: 40,
      waterHeaterModel: 'Modena Smart Heater 50L',
      waterPressure: 'Optimal',
      freeAmenities: baseFree,
      paidAmenities: basePaid,
      privacyNote: 'Area khusus pria. Pintu solid tidak transparan, bebas kamera & mikrofon.',
      lastCleanedBy: 'Dimas (Staf)',
      lastCleanedAt: minsAgo(6),
    },

    // --- ZONA PENDUKUNG ---
    {
      id: 'smart-locker',
      name: 'Smart Locker Digital (12 Jam)',
      shortLabel: 'Smart Locker',
      kind: 'locker',
      status: 'available',
      waitMinutes: 0,
      capacityLabel: '24 / 36 loker tersedia',
      description: 'Tiga baris loker digital dengan akses QR dinamis, kompartemen tas laptop, dan port USB-C.',
      lockerAvailable: 24,
      lockerTotal: 36,
      privacyNote: 'Kunci digital QR dinamis terenkripsi.',
    },
    {
      id: 'vending-station',
      name: 'Vending Machine Plaza & Instan',
      shortLabel: 'Vending & Instan',
      kind: 'vending',
      status: 'available',
      waitMinutes: 1,
      capacityLabel: '7 mesin otomatis · tanpa antre barista',
      description: 'Area serba instan otomatis yang diperluas: 7 mesin vending kopi panas/dingin, minuman elektrolit, cup noodle, snack energi, dispenser air panas, dan rak perlengkapan mandi berbayar (handuk, odol & sikat gigi).',
      queueCount: 0,
      drinkPrepMinutes: 1,
      paidAmenities: ['Kopi Instan Rp15rb', 'Cup Noodle Rp15rb', 'Odol & Sikat Gigi Rp7rb', 'Handuk Rp10rb'],
    },
    {
      id: 'recharge-lounge',
      name: 'Recharge Lounge & Bar USB-C',
      shortLabel: 'Lounge',
      kind: 'lounge',
      status: 'available',
      waitMinutes: 0,
      capacityLabel: '10 kursi santai · Colokan USB-C',
      description: 'Ruang santai modern bersofa nyaman dengan meja kopi, colokan pengisian daya USB-C, tanaman indoor, dan akses langsung ke deretan vending machine tambahan.',
      loungeSeats: 10,
      privacyNote: 'Area publik nyaman & terang untuk istirahat sejenak.',
    },
    {
      id: 'waiting-area',
      name: 'Kursi Tunggu & Check-in QR',
      shortLabel: 'Kursi Tunggu',
      kind: 'waiting',
      status: 'available',
      waitMinutes: 0,
      capacityLabel: '12 kursi tunggu · 3 kios QR mandiri',
      description: 'Deretan kursi tunggu ergonomis, layar jadwal bilik real-time, resepsionis, dan 3 kios check-in QR mandiri 24 jam.',
      waitingSeats: 12,
    },
  ];

  const inventory: InventoryItem[] = [
    {
      id: 'inv-towel',
      name: 'Handuk Mikrofiber UV',
      category: 'amenity',
      stock: 18,
      minThreshold: 25,
      maxCapacity: 120,
      unit: 'lembar',
      unitCost: 22000,
      updatedAt: minsAgo(10),
    },
    {
      id: 'inv-soap',
      name: 'Sabun & Sampo Organik (Gratis)',
      category: 'amenity',
      stock: 14,
      minThreshold: 12,
      maxCapacity: 40,
      unit: 'botol 1L',
      unitCost: 65000,
      updatedAt: minsAgo(25),
    },
    {
      id: 'inv-oral',
      name: 'Odol & Sikat Gigi',
      category: 'amenity',
      stock: 22,
      minThreshold: 25,
      maxCapacity: 150,
      unit: 'paket',
      unitCost: 3500,
      updatedAt: minsAgo(16),
    },
    {
      id: 'inv-hairdryer',
      name: 'Unit Hairdryer Ionic',
      category: 'amenity',
      stock: 8,
      minThreshold: 5,
      maxCapacity: 12,
      unit: 'unit',
      unitCost: 240000,
      updatedAt: minsAgo(60),
    },
    {
      id: 'inv-vending',
      name: 'Stok Kopi & Mi Instan Vending',
      category: 'vending',
      stock: 34,
      minThreshold: 40,
      maxCapacity: 180,
      unit: 'item',
      unitCost: 8500,
      updatedAt: minsAgo(18),
    },
  ];

  const restockDrafts: RestockDraft[] = [
    {
      id: 'rst-01',
      itemId: 'inv-towel',
      itemName: 'Handuk Mikrofiber UV',
      suggestedQty: 60,
      unit: 'lembar',
      estimatedCost: 1320000,
      reason: 'Stok turun di bawah ambang aman (18/25) menjelang lonjakan pelari pagi besok.',
      status: 'pending',
      proposedBy: 'Stok & Pasok',
      createdAt: minsAgo(24),
    },
    {
      id: 'rst-02',
      itemId: 'inv-vending',
      itemName: 'Stok Kopi & Mi Instan Vending',
      suggestedQty: 80,
      unit: 'item',
      estimatedCost: 680000,
      reason: 'Pengisian ulang mesin vending otomatis untuk minuman & makanan instan.',
      status: 'pending',
      proposedBy: 'Stok & Pasok',
      createdAt: minsAgo(18),
    },
  ];

  const pricingProposals: DynamicPricingProposal[] = [
    {
      id: 'prc-01',
      title: 'Promo Jam Sepi Siang 15%',
      timeWindow: '11:00 – 15:00 WIB',
      discountPercent: 15,
      reason: 'Melengkapi algoritma harga dinamis ketika okupansi siang turun di bawah 35%.',
      targetCategory: 'Smart Shower, Paket Fresh & Go, Vending Instan',
      status: 'pending',
      proposedBy: 'Harga & Retensi',
      createdAt: minsAgo(35),
    },
  ];

  const tickets: EscalationTicket[] = [
    {
      id: 'tkt-01',
      userId: null,
      userName: 'Sistem SLA Bilik',
      userEmail: null,
      category: 'cleaning_sla',
      severity: 'high',
      summary: 'Bilik L3 (Pria) belum diverifikasi "Siap" lebih dari 5 menit setelah pembersihan dimulai.',
      status: 'open',
      createdByAgent: 'Kebersihan & Operasional',
      createdAt: minsAgo(2),
    },
  ];

  const aiLogs: AiOrchestratorLog[] = [
    {
      id: 'log-01',
      timestamp: minsAgo(2),
      agent: 'Kebersihan & Operasional',
      action: 'Eskalasi SLA Bilik L3 (Pria) > 5 menit',
      reasoning: 'Durasi turnaround melewati batas 5 menit. AI tidak mengubah status bilik menjadi Tersedia tanpa verifikasi petugas.',
      authority: 'blocked_policy',
      targetId: 'bilik-7',
      toolName: 'delegate_hygiene_ops_agent',
    },
    {
      id: 'log-02',
      timestamp: minsAgo(18),
      agent: 'Harga & Retensi',
      action: 'Algoritma harga dinamis aktif',
      reasoning: 'Harga otomatis naik hingga +25% saat ramai dan turun hingga -20% saat sepi berdasarkan okupansi bilik & tanggal booking.',
      authority: 'autonomous',
      toolName: 'delegate_pricing_agent',
    },
    {
      id: 'log-03',
      timestamp: minsAgo(24),
      agent: 'Stok & Pasok',
      action: 'Draf restock Handuk Mikrofiber (60 lembar)',
      reasoning: 'Stok 18/25 membutuhkan buffer tambahan menjelang jam ramai pagi.',
      authority: 'awaiting_human',
      targetId: 'rst-01',
      toolName: 'delegate_inventory_agent',
    },
  ];

  const bookings: BookingRecord[] = [
    {
      id: 'bk-hist-01',
      code: 'FH-2026-8812',
      userId: 'user-budi',
      userName: 'Budi Santoso',
      zoneId: 'bilik-5',
      zoneName: 'Shower Pria — Bilik L1',
      serviceId: 'bundle-fresh-go',
      serviceName: 'Paket Fresh & Go',
      bookingMode: 'advance',
      gender: 'male',
      bookingDate: today,
      bookingTimeSlot: '07:00',
      addons: ['Handuk Mikrofiber', 'Loker 12 Jam'],
      instantItemChoice: 'Kopi Instan Aren Panas',
      scheduledAt: minsAgo(60 * 24),
      arrivalDeadlineAt: minsAgo(60 * 24 - 15),
      status: 'completed',
      basePrice: 45000,
      dynamicAdjustmentPercent: 0,
      dynamicAdjustmentAmount: 0,
      discountPercent: 0,
      discountAmount: 0,
      finalPrice: 0,
      paidWithFreshPass: true,
      priceLocked: true,
      paymentMethod: 'freshpass',
      qrPayload: 'FRESHHUB|FH-2026-8812|bilik-5|LOCKER-A12',
      qrDataUrl: '',
      guaranteeCreditIssued: false,
      createdAt: minsAgo(60 * 24 + 10),
    },
  ];

  const waitlist: WaitlistEntry[] = [
    {
      id: 'wl-01',
      userId: 'user-nadia',
      userName: 'Alya Putri',
      gender: 'female',
      preferredZoneId: 'bilik-3',
      status: 'waiting',
      etaMinutes: 5,
      position: 1,
      createdAt: minsAgo(6),
    },
  ];

  const communityEvents: CommunityEvent[] = [
    {
      id: 'evt-gbk-sunrise',
      title: 'Sunrise 5K GBK → Ngantor Segar',
      dateLabel: 'Sabtu · 06:00 WIB',
      meetingPoint: 'Pintu 6 GBK / FreshHub Sudirman',
      distanceLabel: '5 KM',
      paceLabel: 'Pace 6:30–7:00',
      description: 'Lari santai bareng komunitas pagi, dilanjutkan mandi hemat FreshPass dan kopi instan di Vending Station.',
      participants: ['user-budi'],
      participantCount: 28,
    },
    {
      id: 'evt-cfd-easy',
      title: 'CFD Easy Run & Streching',
      dateLabel: 'Minggu · 06:15 WIB',
      meetingPoint: 'Titik Kumpul Kursi Tunggu FreshHub',
      distanceLabel: '7 KM',
      paceLabel: 'Pace 6:00–6:45',
      description: 'Sesi recovery run bebas tekanan dengan simpan tas gratis 1 jam untuk peserta terdaftar.',
      participants: [],
      participantCount: 41,
    },
    {
      id: 'evt-night-tempo',
      title: 'Midweek Evening Tempo Run',
      dateLabel: 'Rabu · 18:45 WIB',
      meetingPoint: 'Plaza Depan FreshHub',
      distanceLabel: '6 KM',
      paceLabel: 'Pace 5:30–6:00',
      description: 'Latihan pace sore selepas kerja. Peserta dapat diskon Rp5.000 untuk sewa loker 12 jam.',
      participants: [],
      participantCount: 19,
    },
  ];

  const ratings: RatingEntry[] = [
    {
      id: 'rt-01',
      userId: 'user-budi',
      userName: 'Budi Santoso',
      bookingCode: 'FH-2026-8812',
      stars: 5,
      comment: 'Bilik L1 bersih, water heater hangat pas, pintu solid privat bikin nyaman habis lari.',
      createdAt: minsAgo(60 * 12),
    },
    {
      id: 'rt-02',
      userId: 'user-citra',
      userName: 'Citra Dewi',
      bookingCode: null,
      stars: 5,
      comment: 'Senang sekali ada Recharge Lounge nyaman & deretan vending machine lengkap dekat kios QR.',
      createdAt: minsAgo(60 * 5),
    },
  ];

  return {
    users,
    zones,
    services: SERVICES,
    inventory,
    restockDrafts,
    pricingProposals,
    tickets,
    waitlist,
    communityEvents,
    ratings,
    aiLogs,
    bookings,
    manualFallback: false,
    crowdOverridePercent: null,
    minShowerTariff: DEFAULT_MIN_SHOWER_TARIFF,
    maxShowerTariff: DEFAULT_MAX_SHOWER_TARIFF,
  };
}

class FreshHubStore {
  private db: FreshHubDb;
  private initialized = false;

  constructor() {
    this.db = createInitialDb();
  }

  async ensureInitialized(): Promise<void> {
    if (this.initialized) return;
    for (const bk of this.db.bookings) {
      if (!bk.qrDataUrl) {
        bk.qrDataUrl = await generateQrDataUrl(bk.qrPayload);
      }
    }
    this.initialized = true;
  }

  // Ensures valid HMAC-signed users remain resolvable across serverless cold starts
  resolveUserFromClaims(claims: SessionClaims): PublicUser | null {
    const existing = this.db.users.find((u) => u.id === claims.userId);
    if (existing) return toPublicUser(existing);

    // Re-hydrate safely only for verified signed claims (customer or seeded admin email)
    if (claims.email) {
      const recreated: StoredUser = {
        id: claims.userId,
        name: claims.name ?? claims.email.split('@')[0],
        email: claims.email,
        role: claims.role,
        freshPassActive: false,
        freshPassQuotaRemaining: 0,
        freshPassQuotaTotal: 0,
        freshPassExpiresAt: null,
        streakDays: 1,
        points: 100,
        walletBalance: 0,
        createdAt: new Date().toISOString(),
        passwordHash: '',
        passwordSalt: '',
      };
      this.db.users.push(recreated);
      return toPublicUser(recreated);
    }
    return null;
  }

  getUserById(userId: string): PublicUser | null {
    const user = this.db.users.find((u) => u.id === userId);
    return user ? toPublicUser(user) : null;
  }

  authenticate(email: string, password: string): { user: PublicUser; token: string } | null {
    const normalized = email.trim().toLowerCase();
    const user = this.db.users.find((u) => u.email.toLowerCase() === normalized);
    if (!user || !user.passwordHash) return null;
    if (!verifyPassword(password, user.passwordHash, user.passwordSalt)) return null;
    const pub = toPublicUser(user);
    return { user: pub, token: signSessionToken(pub) };
  }

  register(name: string, email: string, password: string): { user: PublicUser; token: string } {
    const normalized = email.trim().toLowerCase();
    if (this.db.users.some((u) => u.email.toLowerCase() === normalized)) {
      throw new Error('Email sudah terdaftar. Silakan masuk.');
    }
    const { hash, salt } = hashPassword(password);
    const created: StoredUser = {
      id: makeId('usr'),
      name: name.trim(),
      email: normalized,
      role: 'customer',
      freshPassActive: false,
      freshPassQuotaRemaining: 0,
      freshPassQuotaTotal: 0,
      freshPassExpiresAt: null,
      streakDays: 0,
      points: 100,
      walletBalance: 0,
      createdAt: new Date().toISOString(),
      passwordHash: hash,
      passwordSalt: salt,
    };
    this.db.users.push(created);
    this.addLog(
      'Concierge',
      `Registrasi pelanggan baru: ${created.name}`,
      'Bonus sambutan 100 poin FreshHub ditambahkan ke profil pelanggan.',
      'autonomous',
      created.id,
    );
    const pub = toPublicUser(created);
    return { user: pub, token: signSessionToken(pub) };
  }

  computeDemandPricing(bookingDate?: string): DemandPricingSnapshot {
    const showers = this.db.zones.filter((z) => z.kind === 'shower');
    const occupied = showers.filter((s) => s.status === 'occupied').length;
    const cleaning = showers.filter((s) => s.status === 'cleaning').length;
    const targetDate = bookingDate || todayDateString();
    const activeDateBookings = this.db.bookings.filter(
      (b) => b.bookingDate === targetDate && b.status !== 'cancelled' && b.status !== 'completed',
    ).length;

    const liveRatio = (occupied + cleaning * 0.65) / Math.max(1, showers.length);
    const bookingPressure = Math.min(0.35, activeDateBookings * 0.08);
    const rawCrowd =
      this.db.crowdOverridePercent !== null
        ? this.db.crowdOverridePercent
        : Math.min(100, Math.round((liveRatio * 0.8 + bookingPressure) * 100));

    const minT = this.db.minShowerTariff;
    const maxT = Math.max(minT, this.db.maxShowerTariff);
    const midT = Math.round(((minT + maxT) / 2) / 500) * 500;

    // Linearly map crowd 0..100% into [minShowerTariff..maxShowerTariff] rounded to Rp500
    const rawPrice = minT + (maxT - minT) * (rawCrowd / 100);
    const effectiveShowerPrice = Math.min(maxT, Math.max(minT, Math.round(rawPrice / 500) * 500));
    const adjustmentPercent = Math.round(((effectiveShowerPrice - midT) / Math.max(1, midT)) * 100);
    const multiplier = Number((effectiveShowerPrice / Math.max(1, midT)).toFixed(2));

    let tier: DemandPricingSnapshot['tier'] = 'normal';
    let tierLabel = 'Normal';
    if (rawCrowd < 35) {
      tier = 'sepi';
      tierLabel = 'Sepi (Hemat)';
    } else if (rawCrowd < 65) {
      tier = 'normal';
      tierLabel = 'Normal';
    } else if (rawCrowd < 85) {
      tier = 'ramai';
      tierLabel = 'Ramai';
    } else {
      tier = 'puncak';
      tierLabel = 'Sangat Ramai';
    }

    return {
      crowdPercent: rawCrowd,
      tier,
      tierLabel,
      adjustmentPercent,
      multiplier,
      minShowerTariff: minT,
      maxShowerTariff: maxT,
      effectiveShowerPrice,
      baseShowerPrice: midT,
      activeDateBookings,
      formulaNote: `Keterisian ${rawCrowd}% → tarif mandi Rp${effectiveShowerPrice.toLocaleString('id-ID')} (rentang Rp${minT.toLocaleString('id-ID')}–Rp${maxT.toLocaleString('id-ID')}, terkunci setelah dibayar).`,
    };
  }

  setTariffBounds(minTariff: number, maxTariff: number, adminUser: PublicUser): DemandPricingSnapshot {
    const safeMin = Math.max(10000, Math.min(50000, Math.round(minTariff / 500) * 500));
    const safeMax = Math.max(safeMin, Math.min(60000, Math.round(maxTariff / 500) * 500));
    this.db.minShowerTariff = safeMin;
    this.db.maxShowerTariff = safeMax;
    const showerSvc = this.db.services.find((s) => s.id === 'shower-15');
    if (showerSvc) {
      showerSvc.price = Math.round(((safeMin + safeMax) / 2) / 500) * 500;
      showerSvc.unitLabel = `Rp${Math.round(safeMin / 1000)}rb–${Math.round(safeMax / 1000)}rb`;
    }
    const dp = this.computeDemandPricing();
    this.addLog(
      'Harga & Retensi',
      `Batas tarif mandi diatur Rp${safeMin.toLocaleString('id-ID')}–Rp${safeMax.toLocaleString('id-ID')} oleh ${adminUser.name}`,
      dp.formulaNote,
      'autonomous',
    );
    return dp;
  }

  setCrowdOverride(percent: number | null, adminUser: PublicUser): DemandPricingSnapshot {
    this.db.crowdOverridePercent =
      percent === null ? null : Math.max(0, Math.min(100, Math.round(percent)));
    const dp = this.computeDemandPricing();
    this.addLog(
      'Harga & Retensi',
      percent === null
        ? 'Algoritma harga kembali ke sensor okupansi real-time'
        : `Simulasi tingkat keramaian disetel ${this.db.crowdOverridePercent}% oleh ${adminUser.name}`,
      dp.formulaNote,
      'autonomous',
    );
    return dp;
  }

  addLog(
    agent: AgentName,
    action: string,
    reasoning: string,
    authority: AiOrchestratorLog['authority'],
    targetId?: string | null,
    toolName?: string | null,
  ): AiOrchestratorLog {
    const entry: AiOrchestratorLog = {
      id: makeId('log'),
      timestamp: new Date().toISOString(),
      agent,
      action,
      reasoning,
      authority,
      targetId: targetId ?? null,
      toolName: toolName ?? null,
    };
    this.db.aiLogs.unshift(entry);
    if (this.db.aiLogs.length > 100) this.db.aiLogs.length = 100;
    return entry;
  }

  getActiveDiscount(): DynamicPricingProposal | null {
    return this.db.pricingProposals.find((p) => p.status === 'approved') ?? null;
  }

  evaluateOperationalSla(): void {
    const now = Date.now();
    for (const zone of this.db.zones) {
      if (zone.kind === 'shower' && zone.status === 'cleaning' && zone.cleaningStartedAt) {
        const elapsedMin = (now - new Date(zone.cleaningStartedAt).getTime()) / 60000;
        if (elapsedMin >= CLEANING_SLA_MINUTES && !zone.cleaningEscalated) {
          zone.cleaningEscalated = true;
          zone.waitMinutes = Math.max(zone.waitMinutes, Math.ceil(elapsedMin));
          const ticket: EscalationTicket = {
            id: makeId('tkt'),
            userId: null,
            userName: 'Sistem SLA Bilik',
            userEmail: null,
            category: 'cleaning_sla',
            severity: 'high',
            summary: `${zone.shortLabel} melewati batas pembersihan ${CLEANING_SLA_MINUTES} menit (${Math.floor(elapsedMin)} mnt). Perlu verifikasi petugas.`,
            status: 'open',
            createdByAgent: 'Kebersihan & Operasional',
            createdAt: new Date().toISOString(),
          };
          this.db.tickets.unshift(ticket);
          this.addLog(
            'Kebersihan & Operasional',
            `Peringatan eskalasi ${zone.shortLabel} (> ${CLEANING_SLA_MINUTES} menit)`,
            'Turnaround melewati SLA 5 menit. AI diblokir dari mengubah status ke Tersedia tanpa verifikasi manusia.',
            'blocked_policy',
            zone.id,
            'delegate_hygiene_ops_agent',
          );
        }
      }
    }
  }

  getSnapshot(forUser?: PublicUser | null): HubStateSnapshot {
    this.evaluateOperationalSla();
    const showers = this.db.zones.filter((z) => z.kind === 'shower');
    const showersAvailable = showers.filter((z) => z.status === 'available').length;
    const showersCleaning = showers.filter((z) => z.status === 'cleaning').length;
    const showersOccupied = showers.filter((z) => z.status === 'occupied').length;
    const advanceBoothsTotal = showers.filter((z) => z.bookingMode === 'advance').length;
    const walkinBoothsTotal = showers.filter((z) => z.bookingMode === 'walkin').length;
    const femaleAvailable = showers.filter((z) => z.gender === 'female' && z.status === 'available').length;
    const maleAvailable = showers.filter((z) => z.gender === 'male' && z.status === 'available').length;

    const otwCount = showers.filter((z) => z.otwActive).length;
    const predictedWaitMinutes =
      showersAvailable > 0 ? 0 : Math.min(...showers.map((s) => Math.max(2, s.waitMinutes)));
    const noShowRiskPercent = Math.max(4, Math.min(28, 12 - otwCount * 3 + showersOccupied * 2));
    const pendingApprovals =
      this.db.restockDrafts.filter((r) => r.status === 'pending').length +
      this.db.pricingProposals.filter((p) => p.status === 'pending').length;
    const openTickets = this.db.tickets.filter((t) => t.status === 'open').length;

    const visibleBookings =
      forUser?.role === 'admin'
        ? this.db.bookings
        : forUser
          ? this.db.bookings.filter((b) => b.userId === forUser.id)
          : [];

    const activeWaitlist = this.db.waitlist
      .filter((w) => w.status === 'waiting' || w.status === 'otw')
      .map((w, idx) => ({ ...w, position: idx + 1 }));
    const avgRating =
      this.db.ratings.length > 0
        ? Number((this.db.ratings.reduce((s, r) => s + r.stars, 0) / this.db.ratings.length).toFixed(1))
        : 5.0;

    return {
      zones: this.db.zones,
      services: this.db.services,
      inventory: this.db.inventory,
      restockDrafts: this.db.restockDrafts,
      pricingProposals: this.db.pricingProposals,
      activeDiscount: this.getActiveDiscount(),
      demandPricing: this.computeDemandPricing(),
      tickets: this.db.tickets,
      waitlist: activeWaitlist,
      communityEvents: this.db.communityEvents,
      ratings: this.db.ratings,
      aiLogs: this.db.aiLogs.slice(0, 45),
      bookings: visibleBookings,
      manualFallback: this.db.manualFallback,
      serverTime: new Date().toISOString(),
      summary: {
        showersAvailable,
        showersCleaning,
        showersOccupied,
        advanceBoothsTotal,
        walkinBoothsTotal,
        femaleAvailable,
        maleAvailable,
        predictedWaitMinutes,
        noShowRiskPercent,
        waitlistCount: activeWaitlist.length,
        averageRating: avgRating,
        pendingApprovals,
        openTickets,
      },
    };
  }

  getZone(zoneId: string): HubZone | null {
    return this.db.zones.find((z) => z.id === zoneId) ?? null;
  }

  getService(serviceId: string): ServiceCatalogItem | null {
    return this.db.services.find((s) => s.id === serviceId) ?? null;
  }

  async createBooking(params: {
    userId: string;
    serviceId: string;
    zoneId?: string;
    bookingMode?: BookingMode;
    gender?: ShowerGender;
    bookingDate?: string;
    bookingTimeSlot?: string;
    addons?: string[];
    instantItemChoice?: string;
    paymentMethod: 'qris' | 'freshpass' | 'wallet';
    notes?: string;
  }): Promise<BookingRecord> {
    const user = this.db.users.find((u) => u.id === params.userId);
    if (!user) throw new Error('Sesi pengguna perlu dimuat ulang. Silakan login kembali.');

    const service = this.getService(params.serviceId);
    if (!service) throw new Error('Layanan tidak ditemukan di katalog.');

    const isShowerBooking = service.category === 'shower' || service.category === 'bundle';
    const mode: BookingMode = isShowerBooking ? (params.bookingMode ?? 'walkin') : 'walkin';
    const bookingDate = params.bookingDate || todayDateString();
    const bookingTimeSlot =
      mode === 'advance' ? params.bookingTimeSlot || '08:00' : 'Sekarang (Walk-in)';

    // Resolve zone strictly obeying 50/50 split (advance vs walkin) and separated gender
    let targetZone: HubZone | undefined;

    if (isShowerBooking) {
      const showers = this.db.zones.filter((z) => z.kind === 'shower');
      if (params.zoneId) {
        const requested = showers.find((z) => z.id === params.zoneId);
        if (requested) {
          if (requested.bookingMode !== mode) {
            throw new Error(
              mode === 'advance'
                ? `${requested.shortLabel} khusus pesan langsung di tempat (Walk-In). Pilih bilik bertanda Booking Jauh Hari (P1, P2, L1, atau L2).`
                : `${requested.shortLabel} khusus kuota Booking Jauh Hari. Pilih bilik Walk-In (P3, P4, L3, atau L4) atau ubah mode ke Booking Jauh Hari.`,
            );
          }
          if (mode === 'walkin' && requested.status !== 'available') {
            const alt = showers.find(
              (z) =>
                z.bookingMode === 'walkin' &&
                z.status === 'available' &&
                (!params.gender || z.gender === params.gender),
            );
            targetZone = alt ?? undefined;
          } else {
            targetZone = requested;
          }
        }
      }

      if (!targetZone) {
        targetZone = showers.find(
          (z) =>
            z.bookingMode === mode &&
            (!params.gender || z.gender === params.gender) &&
            (mode === 'advance' || z.status === 'available'),
        );
      }
      if (!targetZone && mode === 'advance') {
        targetZone = showers.find((z) => z.bookingMode === 'advance');
      }
      if (!targetZone) {
        throw new Error(
          mode === 'walkin'
            ? 'Semua bilik Walk-In sedang terisi/dibersihkan. Coba pilih tanggal pada Booking Jauh Hari (50% kuota reservasi).'
            : 'Slot Booking Jauh Hari untuk tanggal tersebut belum tersedia.',
        );
      }

      // Check date+slot collision only for advance bookings
      if (mode === 'advance') {
        const clash = this.db.bookings.some(
          (b) =>
            b.zoneId === targetZone!.id &&
            b.bookingMode === 'advance' &&
            b.bookingDate === bookingDate &&
            b.bookingTimeSlot === bookingTimeSlot &&
            b.status !== 'cancelled' &&
            b.status !== 'completed',
        );
        if (clash) {
          throw new Error(
            `${targetZone.shortLabel} sudah dipesan pada ${bookingDate} jam ${bookingTimeSlot}. Silakan pilih jam atau bilik lain.`,
          );
        }
      }
    } else if (service.category === 'vending') {
      targetZone = this.db.zones.find((z) => z.id === 'vending-station') ?? this.db.zones[0];
    } else {
      targetZone = this.db.zones.find((z) => z.id === 'smart-locker') ?? this.db.zones[0];
    }

    const addonItems = (params.addons ?? [])
      .map((id) => this.getService(id))
      .filter((x): x is ServiceCatalogItem => x !== null)
      .filter((x) => x.id !== service.id);

    const addonTotal = addonItems.reduce((sum, a) => sum + a.price, 0);
    const demand = this.computeDemandPricing(bookingDate);
    // Lock exact dynamic shower price within [minShowerTariff..maxShowerTariff]
    let effectiveServicePrice = service.price;
    let dynamicAdjustmentPercent = 0;
    let dynamicAdjustmentAmount = 0;

    if (service.category === 'shower') {
      const targetTariff =
        user.freshPassActive && demand.effectiveShowerPrice > demand.baseShowerPrice
          ? demand.baseShowerPrice
          : demand.effectiveShowerPrice;
      effectiveServicePrice = targetTariff;
      dynamicAdjustmentAmount = targetTariff - service.price;
      dynamicAdjustmentPercent = Math.round(((targetTariff - service.price) / Math.max(1, service.price)) * 100);
    } else if (service.eligibleForDynamicPricing) {
      let pct = demand.adjustmentPercent;
      if (user.freshPassActive && pct > 0) pct = 0;
      dynamicAdjustmentPercent = pct;
      dynamicAdjustmentAmount = Math.round((service.price * pct) / 100 / 500) * 500;
      effectiveServicePrice = service.price + dynamicAdjustmentAmount;
    }

    const basePrice = service.price + addonTotal;

    // Extra approved admin promo discount (capped <= 20%)
    const activeDiscount = this.getActiveDiscount();
    const discountPercent =
      activeDiscount && service.eligibleForDynamicPricing
        ? Math.min(MAX_DYNAMIC_DISCOUNT_PERCENT, activeDiscount.discountPercent)
        : 0;
    const discountAmount = Math.round((effectiveServicePrice * discountPercent) / 100);

    let finalPrice = Math.max(0, effectiveServicePrice + addonTotal - discountAmount);
    let paidWithFreshPass = false;

    if (params.paymentMethod === 'freshpass') {
      if (!user.freshPassActive || user.freshPassQuotaRemaining <= 0 || !isShowerBooking) {
        throw new Error('Kuota Member FreshPass tidak mencukupi atau tidak berlaku untuk layanan ini.');
      }
      user.freshPassQuotaRemaining -= 1;
      paidWithFreshPass = true;
      finalPrice = addonTotal; // paid extras if any are separate
    } else if (params.paymentMethod === 'wallet') {
      if (user.walletBalance < finalPrice) {
        throw new Error('Saldo kredit FreshHub tidak mencukupi. Pilih QRIS atau FreshPass.');
      }
      user.walletBalance -= finalPrice;
    }

    if (service.category === 'membership') {
      user.freshPassActive = true;
      user.freshPassQuotaRemaining = 8;
      user.freshPassQuotaTotal = 8;
      user.freshPassExpiresAt = new Date(Date.now() + 30 * 86400000).toISOString();
    }

    const code = `FH-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const lockerSlot = `L-${String.fromCharCode(65 + Math.floor(Math.random() * 3))}${String(1 + Math.floor(Math.random() * 12)).padStart(2, '0')}`;
    const qrPayload = `FRESHHUB|${code}|${targetZone.id}|${bookingDate}|${bookingTimeSlot}|${lockerSlot}`;
    const qrDataUrl = await generateQrDataUrl(qrPayload);

    const scheduledIso =
      mode === 'advance'
        ? new Date(`${bookingDate}T${bookingTimeSlot}:00+07:00`).toISOString()
        : new Date(Date.now() + 10 * 60000).toISOString();

    const booking: BookingRecord = {
      id: makeId('bk'),
      code,
      userId: user.id,
      userName: user.name,
      zoneId: targetZone.id,
      zoneName: targetZone.name,
      serviceId: service.id,
      serviceName: service.name,
      bookingMode: mode,
      gender: targetZone.gender,
      bookingDate,
      bookingTimeSlot,
      addons: addonItems.map((a) => a.name),
      instantItemChoice:
        params.instantItemChoice ??
        (service.category === 'bundle' || service.category === 'vending'
          ? 'Kopi Instan Aren Panas'
          : undefined),
      scheduledAt: scheduledIso,
      arrivalDeadlineAt: new Date(new Date(scheduledIso).getTime() + 15 * 60000).toISOString(),
      status: 'confirmed',
      basePrice,
      dynamicAdjustmentPercent,
      dynamicAdjustmentAmount,
      discountPercent,
      discountAmount,
      finalPrice,
      paidWithFreshPass,
      priceLocked: true,
      paymentMethod: params.paymentMethod,
      qrPayload,
      qrDataUrl,
      guaranteeCreditIssued: false,
      createdAt: new Date().toISOString(),
      notes: params.notes,
    };

    this.db.bookings.unshift(booking);
    user.points += paidWithFreshPass ? 80 : 120;
    if (user.streakDays === 0) user.streakDays = 1;

    // Only immediately occupy live booth if walk-in for right now!
    if (isShowerBooking && mode === 'walkin') {
      targetZone.status = 'occupied';
      targetZone.waitMinutes = 15;
      targetZone.currentBookingId = booking.id;
      targetZone.currentUserName = user.name;
    }

    if (service.category === 'bundle' || addonItems.some((a) => a.id === 'addon-locker')) {
      const locker = this.db.zones.find((z) => z.id === 'smart-locker');
      if (locker) {
        locker.lockerAvailable = Math.max(0, (locker.lockerAvailable ?? 24) - 1);
        locker.capacityLabel = `${locker.lockerAvailable} / ${locker.lockerTotal ?? 36} loker tersedia`;
      }
    }

    if (service.category === 'bundle' || service.category === 'vending') {
      const vend = this.db.inventory.find((i) => i.id === 'inv-vending');
      if (vend) vend.stock = Math.max(0, vend.stock - 1);
    }

    if (service.category === 'bundle' || addonItems.some((a) => a.id === 'addon-towel')) {
      const towel = this.db.inventory.find((i) => i.id === 'inv-towel');
      if (towel) towel.stock = Math.max(0, towel.stock - 1);
    }

    if (addonItems.some((a) => a.id === 'addon-oral-care')) {
      const oral = this.db.inventory.find((i) => i.id === 'inv-oral');
      if (oral) oral.stock = Math.max(0, oral.stock - 1);
    }

    this.addLog(
      'Concierge',
      `Booking ${code} (${mode === 'advance' ? `${bookingDate} ${bookingTimeSlot}` : 'Walk-in'}) · ${targetZone.shortLabel}`,
      `${user.name} memesan ${service.name}. Penyesuaian keramaian: ${dynamicAdjustmentPercent >= 0 ? `+${dynamicAdjustmentPercent}` : dynamicAdjustmentPercent}%. QR akses diterbitkan.`,
      'autonomous',
      booking.id,
      'delegate_concierge_booking',
    );

    return booking;
  }

  subscribeFreshPass(userId: string): PublicUser {
    const user = this.db.users.find((u) => u.id === userId);
    if (!user) throw new Error('Pengguna tidak ditemukan.');
    user.freshPassActive = true;
    user.freshPassQuotaRemaining = 8;
    user.freshPassQuotaTotal = 8;
    user.freshPassExpiresAt = new Date(Date.now() + 30 * 86400000).toISOString();
    user.points += 250;
    this.addLog(
      'Concierge',
      `Aktivasi Member FreshPass untuk ${user.name}`,
      'Kuota 8x mandi/bulan, gratis handuk & loker, bebas surge pricing jam ramai diaktifkan.',
      'autonomous',
      user.id,
    );
    return toPublicUser(user);
  }

  triggerOtwForZone(zoneId: string, user?: PublicUser | null, etaMinutes = 8): HubZone {
    const zone = this.db.zones.find((z) => z.id === zoneId);
    if (!zone) throw new Error('Zona tidak ditemukan.');
    zone.otwActive = true;
    zone.otwEtaMinutes = etaMinutes;
    if (zone.kind === 'shower') {
      zone.temperatureC = 39;
    }

    const linkedBooking = this.db.bookings.find(
      (b) =>
        b.zoneId === zoneId &&
        b.status === 'confirmed' &&
        (!user || b.userId === user.id || user.role === 'admin'),
    );
    if (linkedBooking) {
      linkedBooking.status = 'otw';
    }

    this.addLog(
      'Slot & Antrean',
      `Sinkron "Saya OTW" pada ${zone.shortLabel} (ETA ${etaMinutes} mnt)`,
      `${user?.name ?? 'Pelanggan'} mengonfirmasi kedatangan. Water heater disiapkan 39°C.`,
      'autonomous',
      zone.id,
      'delegate_slot_queue_agent',
    );
    return zone;
  }

  rescheduleBooking(bookingId: string, newMinutesFromNow: number, user: PublicUser): BookingRecord {
    const bk = this.db.bookings.find((b) => b.id === bookingId);
    if (!bk) throw new Error('Booking tidak ditemukan.');
    if (bk.userId !== user.id && user.role !== 'admin') {
      throw new Error('Tidak memiliki akses ke booking ini.');
    }
    const clamped = Math.max(5, Math.min(240, newMinutesFromNow));
    bk.scheduledAt = new Date(Date.now() + clamped * 60000).toISOString();
    bk.arrivalDeadlineAt = new Date(Date.now() + (clamped + 15) * 60000).toISOString();
    this.addLog(
      'Slot & Antrean',
      `Jadwal ulang booking ${bk.code} (+${clamped} menit)`,
      `Permintaan ubah jadwal oleh ${user.name} disetujui otomatis tanpa biaya tambahan.`,
      'autonomous',
      bk.id,
    );
    return bk;
  }

  finishShowerSession(zoneId: string, actorName = 'Sistem / Petugas'): HubZone {
    const zone = this.db.zones.find((z) => z.id === zoneId && z.kind === 'shower');
    if (!zone) throw new Error('Bilik tidak ditemukan.');
    if (zone.currentBookingId) {
      const bk = this.db.bookings.find((b) => b.id === zone.currentBookingId);
      if (bk && bk.status !== 'completed') {
        bk.status = 'completed';
      }
    }
    zone.status = 'cleaning';
    zone.waitMinutes = 4;
    zone.cleaningStartedAt = new Date().toISOString();
    zone.cleaningEscalated = false;
    zone.currentBookingId = null;
    zone.currentUserName = null;
    zone.otwActive = false;
    zone.otwEtaMinutes = null;

    this.addLog(
      'Kebersihan & Operasional',
      `Tiket pembersihan otomatis dibuat untuk ${zone.shortLabel}`,
      `Sesi selesai (${actorName}). Turnaround target < 5 menit; menunggu verifikasi "Siap" oleh petugas.`,
      'awaiting_human',
      zone.id,
      'delegate_hygiene_ops_agent',
    );
    return zone;
  }

  verifyZoneReadyByHuman(zoneId: string, adminUser: PublicUser): HubZone {
    if (adminUser.role !== 'admin') {
      throw new Error('Hanya Admin/Staf terverifikasi yang dapat menandai bilik Siap.');
    }
    const zone = this.db.zones.find((z) => z.id === zoneId && z.kind === 'shower');
    if (!zone) throw new Error('Bilik tidak ditemukan.');
    zone.status = 'available';
    zone.waitMinutes = 0;
    zone.cleaningStartedAt = null;
    zone.cleaningEscalated = false;
    zone.lastCleanedBy = adminUser.name;
    zone.lastCleanedAt = new Date().toISOString();
    zone.waterPressure = 'Optimal';

    for (const t of this.db.tickets) {
      if (t.status === 'open' && t.category === 'cleaning_sla' && t.summary.includes(zone.shortLabel)) {
        t.status = 'resolved';
        t.resolutionNote = `Diverifikasi siap oleh ${adminUser.name}.`;
        t.resolvedAt = new Date().toISOString();
      }
    }

    this.addLog(
      'Kebersihan & Operasional',
      `Verifikasi manusia: ${zone.shortLabel} kini Tersedia`,
      `Petugas ${adminUser.name} mengonfirmasi sanitasi selesai. Status bilik dibuka.`,
      'autonomous',
      zone.id,
    );
    return zone;
  }

  simulateDelayGuarantee(bookingId: string, user: PublicUser): { booking: BookingRecord; user: PublicUser } {
    const bk = this.db.bookings.find((b) => b.id === bookingId);
    if (!bk) throw new Error('Booking tidak ditemukan.');
    if (bk.userId !== user.id && user.role !== 'admin') {
      throw new Error('Tidak memiliki akses ke booking ini.');
    }
    const owner = this.db.users.find((u) => u.id === bk.userId);
    if (!owner) throw new Error('Pemilik booking tidak ditemukan.');
    if (!bk.guaranteeCreditIssued) {
      bk.guaranteeCreditIssued = true;
      owner.walletBalance += GUARANTEE_CREDIT_AMOUNT;
      this.addLog(
        'Slot & Antrean',
        `Jaminan Siap Saat Tiba aktif: kredit Rp10.000 ke ${owner.name}`,
        `Bilik ${bk.zoneName} terlambat > 5 menit dari waktu tiba booking ${bk.code}. Kredit otomatis ditambahkan.`,
        'autonomous',
        bk.id,
      );
    }
    return { booking: bk, user: toPublicUser(owner) };
  }

  triggerCleaningSlaDemo(zoneId: string): HubZone {
    const zone = this.db.zones.find((z) => z.id === zoneId && z.kind === 'shower');
    if (!zone) throw new Error('Bilik tidak ditemukan.');
    zone.status = 'cleaning';
    zone.cleaningStartedAt = new Date(Date.now() - 6 * 60000).toISOString();
    zone.cleaningEscalated = false;
    zone.waitMinutes = 6;
    this.evaluateOperationalSla();
    return zone;
  }

  createRestockDraft(itemId: string, suggestedQty: number, reason: string): RestockDraft {
    const item = this.db.inventory.find((i) => i.id === itemId);
    if (!item) throw new Error('Item stok tidak ditemukan.');
    const safeQty = Math.max(1, Math.min(item.maxCapacity, Math.round(suggestedQty)));
    const draft: RestockDraft = {
      id: makeId('rst'),
      itemId: item.id,
      itemName: item.name,
      suggestedQty: safeQty,
      unit: item.unit,
      estimatedCost: safeQty * item.unitCost,
      reason,
      status: 'pending',
      proposedBy: 'Stok & Pasok',
      createdAt: new Date().toISOString(),
    };
    this.db.restockDrafts.unshift(draft);
    this.addLog(
      'Stok & Pasok',
      `Draf restock ${item.name} (${safeQty} ${item.unit})`,
      reason,
      'awaiting_human',
      draft.id,
      'delegate_inventory_agent',
    );
    return draft;
  }

  reviewRestockDraft(draftId: string, decision: 'approved' | 'rejected', adminUser: PublicUser): RestockDraft {
    const draft = this.db.restockDrafts.find((r) => r.id === draftId);
    if (!draft) throw new Error('Draf restock tidak ditemukan.');
    draft.status = decision;
    draft.reviewedBy = adminUser.name;
    draft.reviewedAt = new Date().toISOString();
    if (decision === 'approved') {
      const item = this.db.inventory.find((i) => i.id === draft.itemId);
      if (item) {
        item.stock = Math.min(item.maxCapacity, Number((item.stock + draft.suggestedQty).toFixed(2)));
        item.updatedAt = new Date().toISOString();
      }
    }
    this.addLog(
      'Stok & Pasok',
      `Draf restock ${draft.itemName} ${decision === 'approved' ? 'disetujui' : 'ditolak'} oleh ${adminUser.name}`,
      decision === 'approved'
        ? `Stok diperbarui (+${draft.suggestedQty} ${draft.unit}).`
        : 'Usulan restock ditunda oleh supervisor.',
      'autonomous',
      draft.id,
    );
    return draft;
  }

  createPricingProposal(params: {
    title: string;
    timeWindow: string;
    discountPercent: number;
    reason: string;
    targetCategory?: string;
  }): DynamicPricingProposal {
    const capped = Math.min(MAX_DYNAMIC_DISCOUNT_PERCENT, Math.max(5, Math.round(params.discountPercent)));
    const proposal: DynamicPricingProposal = {
      id: makeId('prc'),
      title: params.title,
      timeWindow: params.timeWindow,
      discountPercent: capped,
      reason: params.reason,
      targetCategory: params.targetCategory ?? 'Smart Shower, Paket Fresh & Go, Vending Instan',
      status: 'pending',
      proposedBy: 'Harga & Retensi',
      createdAt: new Date().toISOString(),
    };
    this.db.pricingProposals.unshift(proposal);
    this.addLog(
      'Harga & Retensi',
      `Usulan diskon dinamis ${capped}% (${params.timeWindow})`,
      `${params.reason} (Batas maksimal 20%; menunggu persetujuan manajer).`,
      'awaiting_human',
      proposal.id,
      'delegate_pricing_agent',
    );
    return proposal;
  }

  reviewPricingProposal(
    proposalId: string,
    decision: 'approved' | 'rejected',
    adminUser: PublicUser,
  ): DynamicPricingProposal {
    const proposal = this.db.pricingProposals.find((p) => p.id === proposalId);
    if (!proposal) throw new Error('Usulan harga tidak ditemukan.');
    if (decision === 'approved') {
      for (const p of this.db.pricingProposals) {
        if (p.id !== proposal.id && p.status === 'approved') {
          p.status = 'rejected';
        }
      }
    }
    proposal.status = decision;
    proposal.reviewedBy = adminUser.name;
    proposal.reviewedAt = new Date().toISOString();
    this.addLog(
      'Harga & Retensi',
      `Promo ${proposal.title} ${decision === 'approved' ? 'diaktifkan' : 'ditolak'} oleh ${adminUser.name}`,
      decision === 'approved'
        ? `Diskon ${proposal.discountPercent}% aktif otomatis di katalog.`
        : 'Usulan diskon ditolak oleh manajer.',
      'autonomous',
      proposal.id,
    );
    return proposal;
  }

  createEscalationTicket(params: {
    userId: string | null;
    userName: string;
    userEmail: string | null;
    category: EscalationTicket['category'];
    severity: EscalationTicket['severity'];
    summary: string;
    createdByAgent: AgentName;
  }): EscalationTicket {
    const ticket: EscalationTicket = {
      id: makeId('tkt'),
      ...params,
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    this.db.tickets.unshift(ticket);
    this.addLog(
      params.createdByAgent,
      `Eskalasi tiket staf (${params.category})`,
      params.summary,
      'escalated',
      ticket.id,
      'escalate_to_human_staff',
    );
    return ticket;
  }

  resolveTicket(
    ticketId: string,
    note: string,
    adminUser: PublicUser,
    refundAmount = 0,
  ): EscalationTicket {
    const ticket = this.db.tickets.find((t) => t.id === ticketId);
    if (!ticket) throw new Error('Tiket tidak ditemukan.');
    ticket.status = 'resolved';
    ticket.resolutionNote = note.trim() || `Diselesaikan oleh ${adminUser.name}.`;
    ticket.resolvedAt = new Date().toISOString();

    const safeRefund = Math.max(0, Math.min(500000, Math.round(refundAmount)));
    if (safeRefund > 0 && ticket.userId && !ticket.refundProcessed) {
      const owner = this.db.users.find((u) => u.id === ticket.userId);
      if (owner) {
        owner.walletBalance += safeRefund;
      }
      ticket.refundAmount = safeRefund;
      ticket.refundProcessed = true;
      ticket.resolutionNote = `${ticket.resolutionNote} (Refund kredit Rp${safeRefund.toLocaleString('id-ID')} dikirim).`;
    }

    this.addLog(
      'Orkestrator',
      `Tiket ${ticket.id} diselesaikan oleh ${adminUser.name}`,
      ticket.resolutionNote,
      'autonomous',
      ticket.id,
    );
    return ticket;
  }

  // --- WAITLIST / ANTREAN ---
  joinWaitlist(
    user: PublicUser,
    gender: ShowerGender,
    preferredZoneId?: string | null,
  ): WaitlistEntry {
    const existing = this.db.waitlist.find(
      (w) => w.userId === user.id && (w.status === 'waiting' || w.status === 'otw'),
    );
    if (existing) return existing;
    const entry: WaitlistEntry = {
      id: makeId('wl'),
      userId: user.id,
      userName: user.name,
      gender,
      preferredZoneId: preferredZoneId ?? null,
      status: 'waiting',
      etaMinutes: null,
      position: this.db.waitlist.filter((w) => w.status === 'waiting' || w.status === 'otw').length + 1,
      createdAt: new Date().toISOString(),
    };
    this.db.waitlist.push(entry);
    this.addLog(
      'Slot & Antrean',
      `${user.name} masuk daftar tunggu (${gender === 'female' ? 'Wanita' : 'Pria'})`,
      'Sistem antrean otomatis memberi prioritas saat bilik selesai diverifikasi Siap.',
      'autonomous',
      entry.id,
      'delegate_slot_queue_agent',
    );
    return entry;
  }

  markWaitlistOtw(entryId: string, user: PublicUser, etaMinutes = 10): WaitlistEntry {
    const entry = this.db.waitlist.find((w) => w.id === entryId);
    if (!entry) throw new Error('Data antrean tidak ditemukan.');
    if (entry.userId !== user.id && user.role !== 'admin') {
      throw new Error('Tidak memiliki akses ke antrean ini.');
    }
    entry.status = 'otw';
    entry.etaMinutes = etaMinutes;
    this.addLog(
      'Slot & Antrean',
      `${entry.userName} menekan tombol Berangkat (ETA ${etaMinutes} mnt)`,
      'Prediksi kedatangan disinkronkan dengan antrean bilik & water heater.',
      'autonomous',
      entry.id,
    );
    return entry;
  }

  cancelWaitlist(entryId: string, user: PublicUser): void {
    const entry = this.db.waitlist.find((w) => w.id === entryId);
    if (!entry) throw new Error('Data antrean tidak ditemukan.');
    if (entry.userId !== user.id && user.role !== 'admin') {
      throw new Error('Tidak memiliki akses ke antrean ini.');
    }
    entry.status = 'cancelled';
  }

  // --- COMMUNITY RUNNING EVENTS ---
  toggleCommunityEvent(eventId: string, user: PublicUser): CommunityEvent {
    const evt = this.db.communityEvents.find((e) => e.id === eventId);
    if (!evt) throw new Error('Kegiatan komunitas tidak ditemukan.');
    const idx = evt.participants.indexOf(user.id);
    if (idx === -1) {
      evt.participants.push(user.id);
      evt.participantCount += 1;
      const stored = this.db.users.find((u) => u.id === user.id);
      if (stored) stored.points += 25;
      this.addLog(
        'Concierge',
        `${user.name} bergabung ke kegiatan lari "${evt.title}"`,
        'Bonus 25 poin komunitas diberikan ke profil pelanggan.',
        'autonomous',
        evt.id,
      );
    } else {
      evt.participants.splice(idx, 1);
      evt.participantCount = Math.max(0, evt.participantCount - 1);
    }
    return evt;
  }

  // --- RATING & KOMPLAIN ---
  submitRating(params: {
    user: PublicUser;
    stars: number;
    comment: string;
    bookingCode?: string | null;
  }): RatingEntry {
    const safeStars = Math.max(1, Math.min(5, Math.round(params.stars)));
    const entry: RatingEntry = {
      id: makeId('rt'),
      userId: params.user.id,
      userName: params.user.name,
      bookingCode: params.bookingCode ?? null,
      stars: safeStars,
      comment: params.comment.trim() || 'Pelayanan memuaskan.',
      createdAt: new Date().toISOString(),
    };
    this.db.ratings.unshift(entry);
    const stored = this.db.users.find((u) => u.id === params.user.id);
    if (stored) stored.points += 20;
    this.addLog(
      'Concierge',
      `Ulasan bintang ${safeStars}/5 dari ${params.user.name}`,
      entry.comment,
      'autonomous',
      entry.id,
    );
    return entry;
  }

  setManualFallback(enabled: boolean, adminUser: PublicUser): boolean {
    this.db.manualFallback = enabled;
    this.addLog(
      'Orkestrator',
      enabled ? 'Mode Manual (Fallback) DIAKTIFKAN' : 'Mode AI Orkestrator DIAKTIFKAN kembali',
      enabled
        ? `Otomasi AI dijeda oleh ${adminUser.name}.`
        : `Agen AI kembali beroperasi di bawah batas wewenang human-in-the-loop.`,
      'autonomous',
    );
    return enabled;
  }
}

export const store = new FreshHubStore();
