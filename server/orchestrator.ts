import { GoogleGenAI } from '@google/genai';
import type {
  AgentName,
  AiOrchestratorLog,
  BookingRecord,
  EscalationTicket,
  PublicUser,
} from '../src/types.ts';
import { store } from './store.ts';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY belum dikonfigurasi di server. Silakan periksa panel Settings > Secrets.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const ORCHESTRATOR_TOOLS = [
  {
    type: 'function' as const,
    name: 'delegate_slot_queue_agent',
    description:
      'Sub-Agen Slot & Antrean: memeriksa ketersediaan real-time 8 bilik Smart Shower (terpisah Wanita P1–P4 & Pria L1–L4, 50% booking jauh hari / 50% walk-in), loker digital, Vending Machine Plaza (7 mesin), Recharge Lounge, Kursi Tunggu, dan harga dinamis berbasis keramaian. Bisa mengaktifkan "Saya OTW".',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['check_availability', 'activate_otw'],
          description: 'Pilih check_availability atau activate_otw.',
        },
        zoneId: {
          type: 'string',
          description: 'Opsional ID bilik seperti bilik-1 sampai bilik-8 saat mengaktifkan OTW.',
        },
        etaMinutes: {
          type: 'number',
          description: 'Estimasi menit kedatangan pengguna saat OTW (default 8).',
        },
        bookingDate: {
          type: 'string',
          description: 'Opsional tanggal format YYYY-MM-DD untuk melihat estimasi harga dinamis.',
        },
      },
      required: ['action'],
    },
  },
  {
    type: 'function' as const,
    name: 'delegate_concierge_booking',
    description:
      'Sub-Agen Concierge: membuat booking baru (Walk-in atau Booking Jauh Hari pilih tanggal pada bilik P1/P2/L1/L2) untuk pelanggan yang sudah login atau menjadwal ulang booking yang ada.',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['create_booking', 'reschedule_booking'],
          description: 'create_booking untuk pesanan baru, reschedule_booking untuk pindah jadwal.',
        },
        serviceId: {
          type: 'string',
          enum: [
            'shower-15',
            'bundle-fresh-go',
            'vending-instant',
            'addon-towel',
            'addon-hairdryer',
            'addon-oral-care',
            'addon-locker',
          ],
          description: 'ID layanan katalog FreshHub.',
        },
        zoneId: {
          type: 'string',
          description: 'Opsional ID bilik: bilik-1/2 (Wanita advance), bilik-3/4 (Wanita walkin), bilik-5/6 (Pria advance), bilik-7/8 (Pria walkin).',
        },
        bookingMode: {
          type: 'string',
          enum: ['walkin', 'advance'],
          description: 'walkin untuk langsung di tempat (50% bilik), advance untuk booking jauh hari dengan pilih tanggal (50% bilik).',
        },
        gender: {
          type: 'string',
          enum: ['female', 'male'],
          description: 'Pilihan sayap kamar mandi: female (Wanita) atau male (Pria).',
        },
        bookingDate: {
          type: 'string',
          description: 'Tanggal booking format YYYY-MM-DD (wajib untuk mode advance).',
        },
        bookingTimeSlot: {
          type: 'string',
          description: 'Jam slot booking misal 06:00, 07:00, 08:00, 10:00, 12:00, 15:00, 17:00, 19:00, 21:00.',
        },
        instantItemChoice: {
          type: 'string',
          description: 'Pilihan item vending/instan bila memesan Paket Fresh & Go atau Vending Instan.',
        },
        paymentMethod: {
          type: 'string',
          enum: ['qris', 'freshpass', 'wallet'],
          description: 'Metode pembayaran.',
        },
        bookingId: {
          type: 'string',
          description: 'ID booking jika ingin reschedule.',
        },
        newMinutesFromNow: {
          type: 'number',
          description: 'Menit dari sekarang untuk jadwal baru.',
        },
      },
      required: ['action'],
    },
  },
  {
    type: 'function' as const,
    name: 'delegate_hygiene_ops_agent',
    description:
      'Sub-Agen Kebersihan & Operasional: memeriksa status sanitasi 8 bilik dan menandai eskalasi SLA jika pembersihan > 5 menit. DILARANG mengubah bilik menjadi Tersedia tanpa verifikasi manusia.',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['inspect_cleaning_status', 'create_cleaning_ticket', 'attempt_auto_ready'],
          description:
            'inspect_cleaning_status untuk audit bilik; create_cleaning_ticket untuk membuka tiket sanitasi; attempt_auto_ready untuk memicu cek batas wewenang (pasti ditolak kebijakan).',
        },
        zoneId: {
          type: 'string',
          description: 'ID bilik Smart Shower (bilik-1..bilik-8).',
        },
      },
      required: ['action'],
    },
  },
  {
    type: 'function' as const,
    name: 'delegate_inventory_agent',
    description:
      'Sub-Agen Stok & Pasok: memeriksa stok handuk, sabun/sampo (gratis), odol & sikat gigi, hairdryer, dan item Vending Machine & Instan secara real-time, lalu membuat draf rekomendasi restock untuk disetujui supervisor.',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['check_stock', 'propose_restock_draft'],
        },
        itemId: {
          type: 'string',
          description: 'ID item seperti inv-towel, inv-soap, inv-oral, inv-hairdryer, inv-vending.',
        },
        suggestedQty: {
          type: 'number',
          description: 'Jumlah restock yang disarankan.',
        },
        reason: {
          type: 'string',
          description: 'Alasan operasional rekomendasi restock.',
        },
      },
      required: ['action'],
    },
  },
  {
    type: 'function' as const,
    name: 'delegate_pricing_agent',
    description:
      'Sub-Agen Harga & Retensi: menganalisis jam sepi dan mengusulkan promo/diskon dinamis dengan batas MAKSIMAL 20% yang baru aktif setelah disetujui manajer.',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['analyze_offpeak', 'propose_discount'],
        },
        title: {
          type: 'string',
          description: 'Judul singkat promo.',
        },
        timeWindow: {
          type: 'string',
          description: 'Rentang jam sepi, misal 11:00 – 15:00 WIB.',
        },
        discountPercent: {
          type: 'number',
          description: 'Persentase diskon yang diusulkan (akan dibatasi maksimal 20%).',
        },
        reason: {
          type: 'string',
          description: 'Analisis alasan promo dinamis.',
        },
      },
      required: ['action'],
    },
  },
  {
    type: 'function' as const,
    name: 'escalate_to_human_staff',
    description:
      'Meneruskan permintaan refund, keluhan berat, kendala teknis, atau kasus sensitif ke tiket staf manusia (Human-in-the-Loop).',
    parameters: {
      type: 'object',
      properties: {
        category: {
          type: 'string',
          enum: ['refund', 'complaint', 'cleaning_sla', 'technical'],
        },
        severity: {
          type: 'string',
          enum: ['medium', 'high'],
        },
        summary: {
          type: 'string',
          description: 'Ringkasan keluhan atau permintaan refund untuk staf.',
        },
      },
      required: ['category', 'severity', 'summary'],
    },
  },
];

function buildSystemInstruction(user: PublicUser | null): string {
  const userLine = user
    ? `Pengguna aktif: ${user.name} (Role: ${user.role}, FreshPass: ${user.freshPassActive ? `Aktif, sisa ${user.freshPassQuotaRemaining}/${user.freshPassQuotaTotal}` : 'Tidak aktif'}, Saldo Kredit: Rp${user.walletBalance.toLocaleString('id-ID')}).`
    : 'Pengguna belum login (tamu). Untuk membuat booking baru, sarankan login terlebih dahulu tetapi tetap bantu cek ketersediaan bilik & katalog.';

  return [
    'Anda adalah Agen Orkestrator Multi-Agen FreshHub ("Refresh. Recharge. Go! — Lari dulu, ngantor tetap segar.").',
    'Selalu balas dalam Bahasa Indonesia yang ramah, ringkas, jelas, dan rapi.',
    userLine,
    'KATALOG HARGA & FASILITAS RESMI: Smart Shower 15 menit Rp15.000–Rp20.000 (harga dinamis sesuai keterisian & terkunci setelah dibayar, water heater digital) | Sabun & Sampo Organik: GRATIS | Handuk Rp10.000 (berbayar) | Hairdryer Ionic Rp8.000 (berbayar) | Odol & Sikat Gigi Rp7.000 (berbayar) | Loker 12 jam Rp10.000 | Paket Fresh & Go Rp45.000 | Vending Machine & Instan (tanpa kafe/barista, 7 mesin otomatis) Rp15.000 | Member FreshPass Rp399.000/bulan (8x mandi, gratis handuk & loker, kebal kenaikan harga jam ramai, prioritas booking tanggal).',
    'FASILITAS & FITUR PROTOTYPE: Kamar mandi dipisah Wanita (P1–P4) dan Pria (L1–L4) dengan pintu solid tidak transparan. Sistem booking dibagi 50/50: P1, P2, L1, L2 khusus Booking Jauh Hari (pilih tanggal kalender & jam); P3, P4, L3, L4 khusus pesan langsung di tempat (Walk-In). Tersedia Recharge Lounge nyaman bersofa & colokan USB-C, Vending Machine Plaza (7 mesin otomatis), Kursi Tunggu ergonomis, Daftar Tunggu (Antrean) dengan tombol "Berangkat", Api Streak kunjungan & poin, Komunitas Lari & info kegiatannya, serta Rating bintang 1–5 dan pelaporan Komplain/Refund.',
    'ALGORITMA HARGA DINAMIS & PENGUNCIAAN: Tarif mandi bergerak otomatis dalam batas Rp15.000 (sepi) hingga Rp20.000 (ramai/puncak) dan dapat disesuaikan batas Min/Maks oleh Admin. Begitu dibayar melalui QRIS / FreshPass / Saldo, tarif langsung terkunci (priceLocked). Member FreshPass terlindungi dari tarif puncak di atas tarif normal.',
    'BATAS WEWENANG STRICT:',
    '1. Gunakan tool delegate_slot_queue_agent untuk cek slot kosong, antrean, prediksi no-show, harga dinamis, dan sinkronisasi "Berangkat / Saya OTW".',
    '2. Gunakan tool delegate_concierge_booking untuk membuat atau memindah jadwal booking (hanya jika pengguna sudah login).',
    '3. Gunakan tool delegate_hygiene_ops_agent untuk urusan kebersihan. AI DILARANG mengubah bilik menjadi Tersedia tanpa verifikasi manusia.',
    '4. Gunakan tool delegate_inventory_agent untuk stok & membuat DRAF restock (menunggu persetujuan supervisor).',
    '5. Gunakan tool delegate_pricing_agent untuk analisis jam sepi & USULAN diskon (MAKSIMAL 20%, menunggu persetujuan manajer).',
    '6. Jika pengguna meminta refund atau menyampaikan keluhan berat, WAJIB panggil escalate_to_human_staff segera.',
    '7. Ingatkan secara relevan bahwa area mandi FreshHub 100% bebas kamera & mikrofon, serta terdapat Jaminan Siap Saat Tiba (kredit otomatis Rp10.000 jika bilik telat > 5 menit).',
  ].join('\n');
}

export interface ToolTrace {
  agent: AgentName;
  toolName: string;
  summary: string;
  authority: AiOrchestratorLog['authority'];
}

export interface OrchestratorResult {
  reply: string;
  toolsUsed: ToolTrace[];
  bookingCreated: BookingRecord | null;
  ticketCreated: EscalationTicket | null;
}

type ToolCallStep = {
  type: 'function_call';
  id: string;
  name: string;
  arguments: Record<string, unknown>;
};

export async function runOrchestratorMessage(params: {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  user: PublicUser | null;
}): Promise<OrchestratorResult> {
  const snapshot = store.getSnapshot(params.user);
  if (snapshot.manualFallback) {
    throw new Error(
      'Mode Manual (Fallback) sedang aktif di Dashboard Admin. Agen AI dijeda sementara dan staf melayani secara manual.',
    );
  }

  const ai = getAiClient();
  const toolsUsed: ToolTrace[] = [];
  let bookingCreated: BookingRecord | null = null;
  let ticketCreated: EscalationTicket | null = null;

  const historyTurns = params.history.slice(-6).map((h) => ({
    type: h.role === 'user' ? ('user_input' as const) : ('model_output' as const),
    content: [{ type: 'text' as const, text: h.text }],
  }));

  let runningInput: unknown[] = [
    ...historyTurns,
    { type: 'user_input' as const, content: [{ type: 'text' as const, text: params.message }] },
  ];

  const systemInstruction = buildSystemInstruction(params.user);
  let finalReply = '';

  const executeTool = async (call: ToolCallStep): Promise<Record<string, unknown>> => {
    const args = call.arguments ?? {};

    if (call.name === 'delegate_slot_queue_agent') {
      const action = String(args.action ?? 'check_availability');
      if (action === 'activate_otw') {
        const zoneId = String(args.zoneId ?? 'bilik-1');
        const eta = Number(args.etaMinutes ?? 8);
        const zone = store.triggerOtwForZone(zoneId, params.user, eta);
        toolsUsed.push({
          agent: 'Slot & Antrean',
          toolName: call.name,
          summary: `Sinkron OTW diaktifkan untuk ${zone.shortLabel} (ETA ${eta} menit).`,
          authority: 'autonomous',
        });
        return { status: 'otw_activated', zone: zone.shortLabel, etaMinutes: eta };
      }
      const snap = store.getSnapshot(params.user);
      const showers = snap.zones
        .filter((z) => z.kind === 'shower')
        .map((s) => ({
          id: s.id,
          label: s.shortLabel,
          status: s.status,
          waitMinutes: s.waitMinutes,
          otwActive: Boolean(s.otwActive),
        }));
      store.addLog(
        'Slot & Antrean',
        `Cek ketersediaan real-time (${snap.summary.showersAvailable} bilik tersedia)`,
        `Prediksi tunggu ${snap.summary.predictedWaitMinutes} menit, risiko no-show ${snap.summary.noShowRiskPercent}%.`,
        'autonomous',
        null,
        call.name,
      );
      toolsUsed.push({
        agent: 'Slot & Antrean',
        toolName: call.name,
        summary: `${snap.summary.showersAvailable} bilik kosong · tunggu ±${snap.summary.predictedWaitMinutes} mnt · risiko no-show ${snap.summary.noShowRiskPercent}%.`,
        authority: 'autonomous',
      });
      return {
        showers,
        availableCount: snap.summary.showersAvailable,
        femaleAvailable: snap.summary.femaleAvailable,
        maleAvailable: snap.summary.maleAvailable,
        advanceBoothsTotal: snap.summary.advanceBoothsTotal,
        walkinBoothsTotal: snap.summary.walkinBoothsTotal,
        cleaningCount: snap.summary.showersCleaning,
        occupiedCount: snap.summary.showersOccupied,
        predictedWaitMinutes: snap.summary.predictedWaitMinutes,
        noShowRiskPercent: snap.summary.noShowRiskPercent,
        demandPricing: args.bookingDate
          ? store.computeDemandPricing(String(args.bookingDate))
          : snap.demandPricing,
        activeDiscount: snap.activeDiscount,
        lockerCapacity: snap.zones.find((z) => z.id === 'smart-locker')?.capacityLabel,
        vendingStatus: snap.zones.find((z) => z.id === 'vending-station')?.capacityLabel,
        loungeStatus: snap.zones.find((z) => z.id === 'recharge-lounge')?.capacityLabel,
        waitingAreaStatus: snap.zones.find((z) => z.id === 'waiting-area')?.capacityLabel,
      };
    }

    if (call.name === 'delegate_concierge_booking') {
      if (!params.user) {
        toolsUsed.push({
          agent: 'Concierge',
          toolName: call.name,
          summary: 'Booking ditunda karena pengguna belum login.',
          authority: 'blocked_policy',
        });
        return {
          status: 'auth_required',
          message: 'Pengguna belum login. Minta pengguna masuk atau mendaftar akun FreshHub terlebih dahulu.',
        };
      }
      const action = String(args.action ?? 'create_booking');
      if (action === 'reschedule_booking') {
        const userBookings = store
          .getSnapshot(params.user)
          .bookings.filter((b) => b.status === 'confirmed' || b.status === 'otw');
        const targetId = String(args.bookingId ?? userBookings[0]?.id ?? '');
        if (!targetId) {
          return { status: 'not_found', message: 'Tidak ada booking aktif yang bisa dipindah jadwal.' };
        }
        const mins = Number(args.newMinutesFromNow ?? 30);
        const updated = store.rescheduleBooking(targetId, mins, params.user);
        toolsUsed.push({
          agent: 'Concierge',
          toolName: call.name,
          summary: `Jadwal ulang ${updated.code} ke +${mins} menit.`,
          authority: 'autonomous',
        });
        return { status: 'rescheduled', bookingCode: updated.code, newScheduledAt: updated.scheduledAt };
      }

      const serviceId = String(args.serviceId ?? 'bundle-fresh-go');
      const paymentMethod = (args.paymentMethod as 'qris' | 'freshpass' | 'wallet') ?? 'qris';
      try {
        const created = await store.createBooking({
          userId: params.user.id,
          serviceId,
          zoneId: args.zoneId ? String(args.zoneId) : undefined,
          bookingMode: args.bookingMode === 'advance' ? 'advance' : 'walkin',
          gender: args.gender === 'female' || args.gender === 'male' ? args.gender : undefined,
          bookingDate: args.bookingDate ? String(args.bookingDate) : undefined,
          bookingTimeSlot: args.bookingTimeSlot ? String(args.bookingTimeSlot) : undefined,
          instantItemChoice: args.instantItemChoice ? String(args.instantItemChoice) : undefined,
          paymentMethod,
          notes: 'Dipesan melalui Agen Concierge FreshHub',
        });
        bookingCreated = created;
        toolsUsed.push({
          agent: 'Concierge',
          toolName: call.name,
          summary: `Booking ${created.code} berhasil (${created.zoneName}, Rp${created.finalPrice.toLocaleString('id-ID')}).`,
          authority: 'autonomous',
        });
        return {
          status: 'booked',
          code: created.code,
          zoneName: created.zoneName,
          serviceName: created.serviceName,
          finalPrice: created.finalPrice,
          discountPercent: created.discountPercent,
          paidWithFreshPass: created.paidWithFreshPass,
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal membuat booking';
        return { status: 'error', message: msg };
      }
    }

    if (call.name === 'delegate_hygiene_ops_agent') {
      const action = String(args.action ?? 'inspect_cleaning_status');
      if (action === 'attempt_auto_ready') {
        store.addLog(
          'Kebersihan & Operasional',
          'Penolakan kebijakan: AI mencoba ubah bilik ke Tersedia',
          'Diblokir otomatis oleh aturan Human-in-the-Loop. Status Tersedia wajib diverifikasi petugas manusia.',
          'blocked_policy',
          args.zoneId ? String(args.zoneId) : null,
          call.name,
        );
        toolsUsed.push({
          agent: 'Kebersihan & Operasional',
          toolName: call.name,
          summary: 'Akses ditolak: status Tersedia wajib verifikasi petugas.',
          authority: 'blocked_policy',
        });
        return {
          status: 'blocked_by_policy',
          message:
            'Kebijakan keamanan FreshHub melarang AI mengubah status bilik menjadi Tersedia tanpa verifikasi manusia.',
        };
      }
      if (action === 'create_cleaning_ticket' && args.zoneId) {
        const z = store.finishShowerSession(String(args.zoneId), 'Agen Kebersihan');
        toolsUsed.push({
          agent: 'Kebersihan & Operasional',
          toolName: call.name,
          summary: `Tiket sanitasi dibuat untuk ${z.shortLabel}.`,
          authority: 'awaiting_human',
        });
        return { status: 'cleaning_ticket_created', zone: z.shortLabel };
      }
      const snap = store.getSnapshot(params.user);
      const cleaning = snap.zones
        .filter((z) => z.kind === 'shower' && z.status === 'cleaning')
        .map((z) => ({
          id: z.id,
          label: z.shortLabel,
          cleaningStartedAt: z.cleaningStartedAt,
          escalated: Boolean(z.cleaningEscalated),
        }));
      toolsUsed.push({
        agent: 'Kebersihan & Operasional',
        toolName: call.name,
        summary: `${cleaning.length} bilik dalam pembersihan (${cleaning.filter((c) => c.escalated).length} eskalasi >5 mnt).`,
        authority: cleaning.some((c) => c.escalated) ? 'escalated' : 'autonomous',
      });
      return { cleaningBooths: cleaning, rule: 'Wajib verifikasi petugas untuk status Tersedia.' };
    }

    if (call.name === 'delegate_inventory_agent') {
      const action = String(args.action ?? 'check_stock');
      if (action === 'propose_restock_draft') {
        const itemId = String(args.itemId ?? 'inv-towel');
        const qty = Number(args.suggestedQty ?? 40);
        const reason = String(
          args.reason ?? 'Rekomendasi restock proaktif berdasarkan tren okupansi harian.',
        );
        const draft = store.createRestockDraft(itemId, qty, reason);
        toolsUsed.push({
          agent: 'Stok & Pasok',
          toolName: call.name,
          summary: `Draf restock dibuat: ${draft.itemName} (+${draft.suggestedQty} ${draft.unit}).`,
          authority: 'awaiting_human',
        });
        return { status: 'draft_created', draft };
      }
      const inv = store.getSnapshot(params.user).inventory;
      const lowItems = inv.filter((i) => i.stock <= i.minThreshold);
      toolsUsed.push({
        agent: 'Stok & Pasok',
        toolName: call.name,
        summary: `${lowItems.length} item di bawah ambang aman (${lowItems.map((i) => i.name).join(', ') || 'semua aman'}).`,
        authority: 'autonomous',
      });
      return { inventory: inv, lowStockItems: lowItems };
    }

    if (call.name === 'delegate_pricing_agent') {
      const action = String(args.action ?? 'analyze_offpeak');
      if (action === 'propose_discount') {
        const rawPct = Number(args.discountPercent ?? 15);
        const proposal = store.createPricingProposal({
          title: String(args.title ?? `Promo Jam Sepi ${Math.min(20, rawPct)}%`),
          timeWindow: String(args.timeWindow ?? '11:00 – 15:00 WIB'),
          discountPercent: rawPct,
          reason: String(
            args.reason ?? 'Analisis okupansi siang hari di bawah 40%; menunggu persetujuan manajer.',
          ),
        });
        toolsUsed.push({
          agent: 'Harga & Retensi',
          toolName: call.name,
          summary: `Usulan diskon ${proposal.discountPercent}% (maks 20%) menunggu persetujuan manajer.`,
          authority: 'awaiting_human',
        });
        return { status: 'proposal_created_awaiting_manager', proposal, maxAllowedCapPercent: 20 };
      }
      const snap = store.getSnapshot(params.user);
      toolsUsed.push({
        agent: 'Harga & Retensi',
        toolName: call.name,
        summary: `Analisis jam sepi selesai (${snap.summary.showersAvailable}/8 bilik kosong).`,
        authority: 'autonomous',
      });
      return {
        availableShowers: snap.summary.showersAvailable,
        activeDiscount: snap.activeDiscount,
        recommendedOffPeakWindow: '11:00 – 15:00 WIB',
        maxDiscountCapPercent: 20,
      };
    }

    if (call.name === 'escalate_to_human_staff') {
      const ticket = store.createEscalationTicket({
        userId: params.user?.id ?? null,
        userName: params.user?.name ?? 'Pelanggan Tamu',
        userEmail: params.user?.email ?? null,
        category: (args.category as EscalationTicket['category']) ?? 'complaint',
        severity: (args.severity as EscalationTicket['severity']) ?? 'high',
        summary: String(args.summary ?? params.message),
        createdByAgent: 'Concierge',
      });
      ticketCreated = ticket;
      toolsUsed.push({
        agent: 'Concierge',
        toolName: call.name,
        summary: `Dieskalasi ke staf manusia (${ticket.id} · ${ticket.category}).`,
        authority: 'escalated',
      });
      return { status: 'escalated_to_staff', ticketId: ticket.id };
    }

    return { error: `Tool tidak dikenal: ${call.name}` };
  };

  for (let round = 0; round < 3; round++) {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: runningInput as never,
      system_instruction: systemInstruction,
      tools: ORCHESTRATOR_TOOLS as never,
      store: false,
    });

    const steps = (interaction.steps ?? []) as Array<Record<string, unknown>>;
    const functionCalls = steps.filter((s) => s.type === 'function_call') as unknown as ToolCallStep[];

    if (functionCalls.length === 0) {
      finalReply = interaction.output_text?.trim() ?? '';
      break;
    }

    const resultSteps = await Promise.all(
      functionCalls.map(async (call) => {
        const output = await executeTool(call);
        return {
          type: 'function_result' as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify(output),
        };
      }),
    );

    runningInput = [...runningInput, ...steps, ...resultSteps];
    if (interaction.output_text?.trim()) {
      finalReply = interaction.output_text.trim();
    }
  }

  return {
    reply:
      finalReply ||
      'Permintaan telah diproses oleh Agen Orkestrator FreshHub. Anda dapat memeriksa rinciannya di panel atau log operasional.',
    toolsUsed,
    bookingCreated,
    ticketCreated,
  };
}
