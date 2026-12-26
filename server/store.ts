import crypto from 'node:crypto';
import QRCode from 'qrcode';
import type {
  AgentName,
  AiOrchestratorLog,
  BookingRecord,
  DynamicPricingProposal,
  EscalationTicket,
  HubStateSnapshot,
  HubZone,
  InventoryItem,
  PublicUser,
  RestockDraft,
  ServiceCatalogItem,
  UserRole,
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
  aiLogs: AiOrchestratorLog[];
  bookings: BookingRecord[];
  manualFallback: boolean;
}

const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const MAX_DYNAMIC_DISCOUNT_PERCENT = 20;
const CLEANING_SLA_MINUTES = 5;
const GUARANTEE_CREDIT_AMOUNT = 10000;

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

export function signSessionToken(userId: string, role: UserRole): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: userId,
      role,
      exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
    }),
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string): { userId: string; role: UserRole } | null {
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
      exp?: number;
    };
    if (!decoded.sub || !decoded.role || !decoded.exp || decoded.exp < Date.now()) {
      return null;
    }
    return { userId: decoded.sub, role: decoded.role };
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
    price: 35000,
    unitLabel: 'per sesi',
    description: 'Bilik mandi privat dengan kontrol suhu digital, rainfall shower, dan pengering rambut.',
    includes: ['Akses QR bilik privat 15 menit', 'Sabun & sampo organik', 'Jaminan Siap Saat Tiba'],
    eligibleForDiscount: true,
  },
  {
    id: 'addon-towel',
    name: 'Add-on Handuk',
    category: 'addon',
    price: 10000,
    unitLabel: 'per handuk',
    description: 'Handuk mikrofiber hangat higienis yang disterilisasi UV setiap selesai pakai.',
    includes: ['Handuk mikrofiber ukuran besar', 'Sterilisasi UV tertutup'],
    eligibleForDiscount: false,
  },
  {
    id: 'addon-locker',
    name: 'Loker Digital 12 Jam',
    category: 'addon',
    price: 10000,
    unitLabel: '12 jam',
    description: 'Smart Locker dengan kunci QR dinamis untuk tas kerja, laptop, atau perlengkapan lari.',
    includes: ['Kapasitas ransel & sepatu', 'Port pengisian daya USB-C'],
    eligibleForDiscount: false,
  },
  {
    id: 'bundle-fresh-brew',
    name: 'Paket Fresh & Brew',
    category: 'bundle',
    price: 65000,
    unitLabel: 'paket lengkap',
    description: 'Solusi komplit habis lari langsung ngantor: mandi, handuk, loker, dan kopi pilihan.',
    includes: ['Smart Shower 15 menit', 'Handuk mikrofiber', 'Loker 12 jam', '1 minuman Brew Bar'],
    eligibleForDiscount: true,
  },
  {
    id: 'freshpass-monthly',
    name: 'FreshPass Bulanan',
    category: 'membership',
    price: 399000,
    unitLabel: 'per bulan',
    description: 'Langganan hemat untuk pelari & komuter rutin dengan prioritas slot otomatis.',
    includes: ['8x sesi Smart Shower / bulan', 'Gratis handuk & loker 12 jam', 'Prioritas antrean & OTW'],
    eligibleForDiscount: false,
  },
  {
    id: 'brew-bar-item',
    name: 'Brew Bar',
    category: 'brew',
    price: 22000,
    unitLabel: 'per gelas',
    description: 'Es kopi susu gula aren, americano, matcha latte, atau cold brew siap saat kamu keluar bilik.',
    includes: ['Diseduh sinkron fitur Saya OTW', 'Pilihan es atau panas'],
    eligibleForDiscount: true,
  },
  {
    id: 'shoe-care',
    name: 'Sandal & Shoe Care',
    category: 'care',
    price: 15000,
    unitLabel: 'per layanan',
    description: 'Sandal bersih sekali pakai serta layanan kilat pengeringan & penyegar sepatu lari.',
    includes: ['Sandal anti-slip', 'Spray antibakteri & pengering UV'],
    eligibleForDiscount: false,
  },
];

function createInitialDb(): FreshHubDb {
  const now = Date.now();
  const minsAgo = (m: number) => new Date(now - m * 60000).toISOString();
  const minsAhead = (m: number) => new Date(now + m * 60000).toISOString();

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

  const zones: HubZone[] = [
    {
      id: 'bilik-1',
      name: 'Smart Shower — Bilik 1',
      shortLabel: 'Bilik 1',
      kind: 'shower',
      status: 'available',
      waitMinutes: 0,
      capacityLabel: '1 orang · 15 mnt',
      description: 'Bilik sudut luas dengan rainfall shower digital, rak tas kering, dan kontrol suhu otomatis.',
      temperatureC: 39,
      waterPressure: 'Optimal',
      privacyNote: 'Bebas kamera & mikrofon. Akses hanya dengan QR dinamis.',
      lastCleanedBy: 'Dimas (Staf)',
      lastCleanedAt: minsAgo(12),
      otwActive: false,
      otwEtaMinutes: null,
      currentBookingId: null,
      currentUserName: null,
    },
    {
      id: 'bilik-2',
      name: 'Smart Shower — Bilik 2',
      shortLabel: 'Bilik 2',
      kind: 'shower',
      status: 'occupied',
      waitMinutes: 9,
      capacityLabel: '1 orang · 15 mnt',
      description: 'Bilik reguler dilengkapi dispenser sabun organik & hair dryer ionic.',
      temperatureC: 40,
      waterPressure: 'Optimal',
      privacyNote: 'Bebas kamera & mikrofon. Akses hanya dengan QR dinamis.',
      currentBookingId: 'bk-active-02',
      currentUserName: 'Raka Pratama',
      lastCleanedBy: 'Dimas (Staf)',
      lastCleanedAt: minsAgo(25),
      otwActive: false,
      otwEtaMinutes: null,
    },
    {
      id: 'bilik-3',
      name: 'Smart Shower — Bilik 3',
      shortLabel: 'Bilik 3',
      kind: 'shower',
      status: 'cleaning',
      waitMinutes: 3,
      capacityLabel: '1 orang · 15 mnt',
      description: 'Bilik sedang disanitasi & dikeringkan oleh petugas. Target selesai < 5 menit.',
      temperatureC: 38,
      waterPressure: 'Siaga',
      privacyNote: 'Bebas kamera & mikrofon. Akses hanya dengan QR dinamis.',
      cleaningStartedAt: minsAgo(2),
      cleaningEscalated: false,
      lastCleanedBy: 'Rina (Staf)',
      lastCleanedAt: minsAgo(38),
      otwActive: false,
      otwEtaMinutes: null,
    },
    {
      id: 'bilik-4',
      name: 'Smart Shower — Bilik 4',
      shortLabel: 'Bilik 4',
      kind: 'shower',
      status: 'available',
      waitMinutes: 0,
      capacityLabel: '1 orang · 15 mnt',
      description: 'Bilik dekat vanity mirror dengan exhaust cepat & penerangan daylight hangat.',
      temperatureC: 39,
      waterPressure: 'Optimal',
      privacyNote: 'Bebas kamera & mikrofon. Akses hanya dengan QR dinamis.',
      lastCleanedBy: 'Rina (Staf)',
      lastCleanedAt: minsAgo(8),
      otwActive: false,
      otwEtaMinutes: null,
    },
    {
      id: 'bilik-5',
      name: 'Smart Shower — Bilik 5',
      shortLabel: 'Bilik 5',
      kind: 'shower',
      status: 'available',
      waitMinutes: 0,
      capacityLabel: '1 orang · 15 mnt',
      description: 'Bilik sayap kanan dengan pemanas instan dan pengait perlengkapan lari.',
      temperatureC: 38,
      waterPressure: 'Optimal',
      privacyNote: 'Bebas kamera & mikrofon. Akses hanya dengan QR dinamis.',
      lastCleanedBy: 'Dimas (Staf)',
      lastCleanedAt: minsAgo(15),
      otwActive: false,
      otwEtaMinutes: null,
    },
    {
      id: 'bilik-6',
      name: 'Smart Shower — Bilik 6',
      shortLabel: 'Bilik 6',
      kind: 'shower',
      status: 'occupied',
      waitMinutes: 6,
      capacityLabel: '1 orang · 15 mnt',
      description: 'Bilik dekat area Brew Bar, ideal untuk paket Fresh & Brew ekspres.',
      temperatureC: 39,
      waterPressure: 'Optimal',
      privacyNote: 'Bebas kamera & mikrofon. Akses hanya dengan QR dinamis.',
      currentBookingId: 'bk-active-06',
      currentUserName: 'Nadia Safitri',
      lastCleanedBy: 'Rina (Staf)',
      lastCleanedAt: minsAgo(31),
      otwActive: false,
      otwEtaMinutes: null,
    },
    {
      id: 'bilik-7',
      name: 'Smart Shower — Bilik 7',
      shortLabel: 'Bilik 7',
      kind: 'shower',
      status: 'cleaning',
      waitMinutes: 5,
      capacityLabel: '1 orang · 15 mnt',
      description: 'Menunggu verifikasi petugas setelah sanitasi melewati batas 5 menit.',
      temperatureC: 39,
      waterPressure: 'Siaga',
      privacyNote: 'Bebas kamera & mikrofon. Akses hanya dengan QR dinamis.',
      cleaningStartedAt: minsAgo(7),
      cleaningEscalated: true,
      lastCleanedBy: 'Dimas (Staf)',
      lastCleanedAt: minsAgo(52),
      otwActive: false,
      otwEtaMinutes: null,
    },
    {
      id: 'bilik-8',
      name: 'Smart Shower — Bilik 8',
      shortLabel: 'Bilik 8',
      kind: 'shower',
      status: 'available',
      waitMinutes: 0,
      capacityLabel: '1 orang · 15 mnt',
      description: 'Bilik ujung yang tenang dengan ventilasi ganda & keran tekanan tinggi.',
      temperatureC: 40,
      waterPressure: 'Optimal',
      privacyNote: 'Bebas kamera & mikrofon. Akses hanya dengan QR dinamis.',
      lastCleanedBy: 'Rina (Staf)',
      lastCleanedAt: minsAgo(6),
      otwActive: false,
      otwEtaMinutes: null,
    },
    {
      id: 'smart-locker',
      name: 'Smart Locker Digital (12 Jam)',
      shortLabel: 'Smart Locker',
      kind: 'locker',
      status: 'available',
      waitMinutes: 0,
      capacityLabel: '24 / 36 loker tersedia',
      description: 'Tiga baris loker digital dengan akses QR dinamis, kompartemen tas laptop, dan colokan USB-C.',
      lockerAvailable: 24,
      lockerTotal: 36,
      privacyNote: 'Area publik koridor dengan akses kunci digital terenkripsi.',
    },
    {
      id: 'brew-bar',
      name: 'Brew Bar & Vending Machine',
      shortLabel: 'Brew Bar',
      kind: 'brewbar',
      status: 'available',
      waitMinutes: 3,
      capacityLabel: '2 antrean · racik ±3 mnt',
      description: 'Bar kopi spesialti & 3 mesin vending otomatis. Sinkron dengan tombol "Saya OTW" agar siap saat selesai mandi.',
      queueCount: 2,
      drinkPrepMinutes: 3,
    },
    {
      id: 'lobby-lounge',
      name: 'Lounge, Lobby & Check-in QR',
      shortLabel: 'Lobby & Lounge',
      kind: 'lounge',
      status: 'available',
      waitMinutes: 0,
      capacityLabel: '3 kios mandiri aktif',
      description: 'Resepsionis, ruang tunggu nyaman dengan sofa, dan 3 kios check-in QR mandiri 24 jam.',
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
      name: 'Sabun & Sampo Organik',
      category: 'amenity',
      stock: 14,
      minThreshold: 12,
      maxCapacity: 40,
      unit: 'botol 1L',
      unitCost: 65000,
      updatedAt: minsAgo(25),
    },
    {
      id: 'inv-sandal',
      name: 'Sandal Anti-Slip Disposable',
      category: 'care',
      stock: 28,
      minThreshold: 30,
      maxCapacity: 150,
      unit: 'pasang',
      unitCost: 6500,
      updatedAt: minsAgo(14),
    },
    {
      id: 'inv-coffee',
      name: 'Biji Kopi Arabika House Blend',
      category: 'brewbar',
      stock: 2.4,
      minThreshold: 4,
      maxCapacity: 15,
      unit: 'kg',
      unitCost: 185000,
      updatedAt: minsAgo(18),
    },
    {
      id: 'inv-oatmilk',
      name: 'Susu Oat Barista',
      category: 'brewbar',
      stock: 9,
      minThreshold: 8,
      maxCapacity: 36,
      unit: 'liter',
      unitCost: 42000,
      updatedAt: minsAgo(22),
    },
    {
      id: 'inv-shoecare',
      name: 'Shoe Care Antibacterial Spray',
      category: 'care',
      stock: 7,
      minThreshold: 5,
      maxCapacity: 24,
      unit: 'kaleng',
      unitCost: 38000,
      updatedAt: minsAgo(40),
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
      itemId: 'inv-coffee',
      itemName: 'Biji Kopi Arabika House Blend',
      suggestedQty: 8,
      unit: 'kg',
      estimatedCost: 1480000,
      reason: 'Sisa 2,4 kg cukup untuk ±1,5 hari operasional Brew Bar pada tren pesanan paket Fresh & Brew.',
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
      reason: 'Prediksi okupansi bilik 32% pada jam makan siang. Diskon 15% (di bawah batas 20%) berpotensi menaikkan utilisasi bilik +24%.',
      targetCategory: 'Smart Shower, Paket Fresh & Brew, Brew Bar',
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
      summary: 'Bilik 7 belum diverifikasi "Siap" lebih dari 5 menit setelah pembersihan dimulai.',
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
      action: 'Eskalasi SLA Bilik 7 (> 5 menit)',
      reasoning: 'Durasi turnaround melewati batas 5 menit. Sesuai batas wewenang, AI tidak mengubah status bilik menjadi Tersedia tanpa verifikasi petugas.',
      authority: 'blocked_policy',
      targetId: 'bilik-7',
      toolName: 'delegate_hygiene_ops_agent',
    },
    {
      id: 'log-02',
      timestamp: minsAgo(18),
      agent: 'Stok & Pasok',
      action: 'Draf restock Biji Kopi Arabika (8 kg)',
      reasoning: 'Stok 2,4 kg berada di bawah batas minimum 4 kg. Draf dikirim ke supervisor untuk persetujuan manusia.',
      authority: 'awaiting_human',
      targetId: 'rst-02',
      toolName: 'delegate_inventory_agent',
    },
    {
      id: 'log-03',
      timestamp: minsAgo(24),
      agent: 'Stok & Pasok',
      action: 'Draf restock Handuk Mikrofiber (60 lembar)',
      reasoning: 'Prediksi lonjakan komuter pagi besok membutuhkan buffer 60 handuk steril tambahan.',
      authority: 'awaiting_human',
      targetId: 'rst-01',
      toolName: 'delegate_inventory_agent',
    },
    {
      id: 'log-04',
      timestamp: minsAgo(35),
      agent: 'Harga & Retensi',
      action: 'Usulan Promo Jam Sepi 15% (11:00–15:00)',
      reasoning: 'Okupansi historis siang hari di bawah 35%. Usulan diskon dijaga maksimal 20% dan menunggu persetujuan manajer.',
      authority: 'awaiting_human',
      targetId: 'prc-01',
      toolName: 'delegate_pricing_agent',
    },
    {
      id: 'log-05',
      timestamp: minsAgo(48),
      agent: 'Slot & Antrean',
      action: 'Kalkulasi ulang risiko no-show',
      reasoning: '4 bilik kosong, 2 terisi, 2 pembersihan. Prediksi waktu tunggu rata-rata 2 menit dengan risiko no-show 8%.',
      authority: 'autonomous',
      toolName: 'delegate_slot_queue_agent',
    },
  ];

  const bookings: BookingRecord[] = [
    {
      id: 'bk-hist-01',
      code: 'FH-2026-8812',
      userId: 'user-budi',
      userName: 'Budi Santoso',
      zoneId: 'bilik-1',
      zoneName: 'Smart Shower — Bilik 1',
      serviceId: 'bundle-fresh-brew',
      serviceName: 'Paket Fresh & Brew',
      addons: ['Handuk Mikrofiber', 'Loker 12 Jam'],
      drinkChoice: 'Es Kopi Susu Gula Aren',
      scheduledAt: minsAgo(60 * 24),
      arrivalDeadlineAt: minsAgo(60 * 24 - 15),
      status: 'completed',
      basePrice: 65000,
      discountPercent: 0,
      discountAmount: 0,
      finalPrice: 0,
      paidWithFreshPass: true,
      paymentMethod: 'freshpass',
      qrPayload: 'FRESHHUB|FH-2026-8812|bilik-1|LOCKER-A12',
      qrDataUrl: '',
      guaranteeCreditIssued: false,
      createdAt: minsAgo(60 * 24 + 10),
    },
    {
      id: 'bk-active-01',
      code: 'FH-2026-9045',
      userId: 'user-budi',
      userName: 'Budi Santoso',
      zoneId: 'bilik-4',
      zoneName: 'Smart Shower — Bilik 4',
      serviceId: 'bundle-fresh-brew',
      serviceName: 'Paket Fresh & Brew',
      addons: ['Handuk Mikrofiber', 'Loker 12 Jam'],
      drinkChoice: 'Iced Americano',
      scheduledAt: minsAhead(10),
      arrivalDeadlineAt: minsAhead(25),
      status: 'confirmed',
      basePrice: 65000,
      discountPercent: 0,
      discountAmount: 0,
      finalPrice: 65000,
      paidWithFreshPass: false,
      paymentMethod: 'qris',
      qrPayload: 'FRESHHUB|FH-2026-9045|bilik-4|LOCKER-B07',
      qrDataUrl: '',
      guaranteeCreditIssued: false,
      createdAt: minsAgo(6),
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
    aiLogs,
    bookings,
    manualFallback: false,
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

  getUserById(userId: string): PublicUser | null {
    const user = this.db.users.find((u) => u.id === userId);
    return user ? toPublicUser(user) : null;
  }

  authenticate(email: string, password: string): { user: PublicUser; token: string } | null {
    const normalized = email.trim().toLowerCase();
    const user = this.db.users.find((u) => u.email.toLowerCase() === normalized);
    if (!user) return null;
    if (!verifyPassword(password, user.passwordHash, user.passwordSalt)) return null;
    return { user: toPublicUser(user), token: signSessionToken(user.id, user.role) };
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
    return { user: toPublicUser(created), token: signSessionToken(created.id, created.role) };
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

    return {
      zones: this.db.zones,
      services: this.db.services,
      inventory: this.db.inventory,
      restockDrafts: this.db.restockDrafts,
      pricingProposals: this.db.pricingProposals,
      activeDiscount: this.getActiveDiscount(),
      tickets: this.db.tickets,
      aiLogs: this.db.aiLogs.slice(0, 45),
      bookings: visibleBookings,
      manualFallback: this.db.manualFallback,
      serverTime: new Date().toISOString(),
      summary: {
        showersAvailable,
        showersCleaning,
        showersOccupied,
        predictedWaitMinutes,
        noShowRiskPercent,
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
    addons?: string[];
    drinkChoice?: string;
    paymentMethod: 'qris' | 'freshpass' | 'wallet';
    notes?: string;
  }): Promise<BookingRecord> {
    const user = this.db.users.find((u) => u.id === params.userId);
    if (!user) throw new Error('Pengguna tidak ditemukan.');

    const service = this.getService(params.serviceId);
    if (!service) throw new Error('Layanan tidak valid.');

    // Auto-select available shower when booking a shower/bundle
    let targetZone: HubZone | undefined;
    if (params.zoneId) {
      targetZone = this.db.zones.find((z) => z.id === params.zoneId);
    }
    if (!targetZone && (service.category === 'shower' || service.category === 'bundle')) {
      targetZone = this.db.zones.find((z) => z.kind === 'shower' && z.status === 'available');
    }
    if (!targetZone && service.category === 'brew') {
      targetZone = this.db.zones.find((z) => z.id === 'brew-bar');
    }
    if (!targetZone) {
      targetZone = this.db.zones.find((z) => z.id === 'smart-locker') ?? this.db.zones[0];
    }

    if (
      targetZone.kind === 'shower' &&
      (service.category === 'shower' || service.category === 'bundle') &&
      targetZone.status !== 'available'
    ) {
      const alt = this.db.zones.find((z) => z.kind === 'shower' && z.status === 'available');
      if (!alt) {
        throw new Error(
          `${targetZone.shortLabel} sedang ${targetZone.status === 'cleaning' ? 'dibersihkan' : 'terisi'} dan semua bilik penuh.`,
        );
      }
      targetZone = alt;
    }

    const addonItems = (params.addons ?? [])
      .map((id) => this.getService(id))
      .filter((x): x is ServiceCatalogItem => Boolean(x));

    const addonTotal = addonItems.reduce((sum, a) => sum + a.price, 0);
    const basePrice = service.price + addonTotal;

    const activeDiscount = this.getActiveDiscount();
    const discountPercent =
      activeDiscount && service.eligibleForDiscount
        ? Math.min(MAX_DYNAMIC_DISCOUNT_PERCENT, activeDiscount.discountPercent)
        : 0;
    const discountAmount = Math.round((service.price * discountPercent) / 100);
    let finalPrice = Math.max(0, basePrice - discountAmount);
    let paidWithFreshPass = false;

    if (params.paymentMethod === 'freshpass') {
      if (
        !user.freshPassActive ||
        user.freshPassQuotaRemaining <= 0 ||
        (service.category !== 'shower' && service.category !== 'bundle')
      ) {
        throw new Error('Kuota FreshPass tidak mencukupi atau layanan tidak termasuk langganan.');
      }
      user.freshPassQuotaRemaining -= 1;
      paidWithFreshPass = true;
      finalPrice = 0;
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
    const qrPayload = `FRESHHUB|${code}|${targetZone.id}|${lockerSlot}|${finalPrice}`;
    const qrDataUrl = await generateQrDataUrl(qrPayload);

    const booking: BookingRecord = {
      id: makeId('bk'),
      code,
      userId: user.id,
      userName: user.name,
      zoneId: targetZone.id,
      zoneName: targetZone.name,
      serviceId: service.id,
      serviceName: service.name,
      addons: addonItems.map((a) => a.name),
      drinkChoice:
        params.drinkChoice ??
        (service.category === 'bundle' || service.category === 'brew'
          ? 'Es Kopi Susu Gula Aren'
          : undefined),
      scheduledAt: new Date(Date.now() + 10 * 60000).toISOString(),
      arrivalDeadlineAt: new Date(Date.now() + 25 * 60000).toISOString(),
      status: 'confirmed',
      basePrice,
      discountPercent,
      discountAmount,
      finalPrice,
      paidWithFreshPass,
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

    if (targetZone.kind === 'shower' && (service.category === 'shower' || service.category === 'bundle')) {
      targetZone.status = 'occupied';
      targetZone.waitMinutes = 15;
      targetZone.currentBookingId = booking.id;
      targetZone.currentUserName = user.name;
    }

    if (
      (service.category === 'bundle' || addonItems.some((a) => a.id === 'addon-locker')) &&
      this.db.zones.find((z) => z.id === 'smart-locker')
    ) {
      const locker = this.db.zones.find((z) => z.id === 'smart-locker')!;
      locker.lockerAvailable = Math.max(0, (locker.lockerAvailable ?? 24) - 1);
      locker.capacityLabel = `${locker.lockerAvailable} / ${locker.lockerTotal ?? 36} loker tersedia`;
    }

    if (service.category === 'bundle' || service.category === 'brew') {
      const brew = this.db.zones.find((z) => z.id === 'brew-bar');
      if (brew) {
        brew.queueCount = (brew.queueCount ?? 0) + 1;
        brew.capacityLabel = `${brew.queueCount} antrean · racik ±${brew.drinkPrepMinutes ?? 3} mnt`;
      }
      const coffee = this.db.inventory.find((i) => i.id === 'inv-coffee');
      if (coffee) coffee.stock = Math.max(0, Number((coffee.stock - 0.1).toFixed(2)));
    }

    if (service.category === 'bundle' || addonItems.some((a) => a.id === 'addon-towel')) {
      const towel = this.db.inventory.find((i) => i.id === 'inv-towel');
      if (towel) towel.stock = Math.max(0, towel.stock - 1);
    }

    this.addLog(
      'Concierge',
      `Booking ${code} dibuat (${targetZone.shortLabel})`,
      `${user.name} memesan ${service.name} via ${params.paymentMethod.toUpperCase()}${discountPercent ? ` (diskon dinamis ${discountPercent}%)` : ''}. Kode QR akses diterbitkan.`,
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
      `Aktivasi FreshPass untuk ${user.name}`,
      'Kuota 8x mandi/bulan, handuk, loker 12 jam, dan prioritas slot diaktifkan (Rp399.000/bulan).',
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
      (b) => b.zoneId === zoneId && b.status === 'confirmed' && (!user || b.userId === user.id || user.role === 'admin'),
    );
    if (linkedBooking) {
      linkedBooking.status = 'otw';
    }

    this.addLog(
      'Slot & Antrean',
      `Sinkron "Saya OTW" pada ${zone.shortLabel} (ETA ${etaMinutes} mnt)`,
      `${user?.name ?? 'Pelanggan'} mengonfirmasi kedatangan. Risiko no-show diturunkan, suhu air disiapkan 39°C, dan bar kopi diberi aba-aba racik.`,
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
      `Sesi selesai (${actorName}). Turnaround target < 5 menit; menunggu verifikasi "Siap" oleh petugas sebelum bilik kembali Tersedia.`,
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

    // Auto-resolve related SLA ticket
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
      `Petugas ${adminUser.name} mengonfirmasi sanitasi & handuk selesai. Status bilik dibuka untuk booking.`,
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
        `Bilik ${bk.zoneName} terlambat > 5 menit dari waktu tiba booking ${bk.code}. Kredit otomatis masuk ke saldo pengguna.`,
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
      targetCategory: params.targetCategory ?? 'Smart Shower, Paket Fresh & Brew, Brew Bar',
      status: 'pending',
      proposedBy: 'Harga & Retensi',
      createdAt: new Date().toISOString(),
    };
    this.db.pricingProposals.unshift(proposal);
    this.addLog(
      'Harga & Retensi',
      `Usulan diskon dinamis ${capped}% (${params.timeWindow})`,
      `${params.reason} (Batas maksimal 20% dipatuhi; menunggu persetujuan manajer).`,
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
      // Only keep one approved promo active at a time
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
        ? `Diskon ${proposal.discountPercent}% kini otomatis diterapkan di katalog layanan.`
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

  resolveTicket(ticketId: string, note: string, adminUser: PublicUser): EscalationTicket {
    const ticket = this.db.tickets.find((t) => t.id === ticketId);
    if (!ticket) throw new Error('Tiket tidak ditemukan.');
    ticket.status = 'resolved';
    ticket.resolutionNote = note.trim() || `Diselesaikan oleh ${adminUser.name}.`;
    ticket.resolvedAt = new Date().toISOString();
    this.addLog(
      'Orkestrator',
      `Tiket ${ticket.id} diselesaikan oleh ${adminUser.name}`,
      ticket.resolutionNote,
      'autonomous',
      ticket.id,
    );
    return ticket;
  }

  setManualFallback(enabled: boolean, adminUser: PublicUser): boolean {
    this.db.manualFallback = enabled;
    this.addLog(
      'Orkestrator',
      enabled ? 'Mode Manual (Fallback) DIAKTIFKAN' : 'Mode AI Orkestrator DIAKTIFKAN kembali',
      enabled
        ? `Otomasi AI dijeda oleh ${adminUser.name}. Semua kontrol dilakukan manual oleh staf.`
        : `Agen AI kembali beroperasi di bawah batas wewenang human-in-the-loop atas izin ${adminUser.name}.`,
      'autonomous',
    );
    return enabled;
  }
}

export const store = new FreshHubStore();
