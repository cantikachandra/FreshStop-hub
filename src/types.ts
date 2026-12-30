export type UserRole = 'customer' | 'admin';

export type ZoneKind = 'shower' | 'locker' | 'vending' | 'lounge' | 'waiting';

export type BoothStatus = 'available' | 'cleaning' | 'occupied';

export type ShowerGender = 'female' | 'male';

export type BookingMode = 'advance' | 'walkin';

export type AgentName =
  | 'Orkestrator'
  | 'Concierge'
  | 'Slot & Antrean'
  | 'Kebersihan & Operasional'
  | 'Stok & Pasok'
  | 'Harga & Retensi';

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  freshPassActive: boolean;
  freshPassQuotaRemaining: number;
  freshPassQuotaTotal: number;
  freshPassExpiresAt: string | null;
  streakDays: number;
  points: number;
  walletBalance: number;
  createdAt: string;
}

export interface HubZone {
  id: string;
  name: string;
  shortLabel: string;
  kind: ZoneKind;
  gender?: ShowerGender;
  bookingMode?: BookingMode;
  status: BoothStatus;
  waitMinutes: number;
  capacityLabel: string;
  description: string;
  temperatureC?: number;
  waterHeaterModel?: string;
  waterPressure?: string;
  privacyNote?: string;
  freeAmenities?: string[];
  paidAmenities?: string[];
  currentBookingId?: string | null;
  currentUserName?: string | null;
  cleaningStartedAt?: string | null;
  cleaningEscalated?: boolean;
  lastCleanedBy?: string | null;
  lastCleanedAt?: string | null;
  otwActive?: boolean;
  otwEtaMinutes?: number | null;
  lockerAvailable?: number;
  lockerTotal?: number;
  queueCount?: number;
  drinkPrepMinutes?: number;
  loungeSeats?: number;
  waitingSeats?: number;
}

export interface ServiceCatalogItem {
  id: string;
  name: string;
  category: 'shower' | 'addon' | 'bundle' | 'membership' | 'vending' | 'care';
  price: number;
  unitLabel: string;
  description: string;
  includes: string[];
  eligibleForDynamicPricing: boolean;
  isPaidAddon?: boolean;
}

export interface DemandPricingSnapshot {
  crowdPercent: number;
  tier: 'sepi' | 'normal' | 'ramai' | 'puncak';
  tierLabel: string;
  adjustmentPercent: number; // negative = cheaper, positive = surge more expensive
  multiplier: number;
  minShowerTariff: number;
  maxShowerTariff: number;
  effectiveShowerPrice: number;
  baseShowerPrice: number;
  formulaNote: string;
  activeDateBookings: number;
}

export interface BookingRecord {
  id: string;
  code: string;
  userId: string;
  userName: string;
  zoneId: string;
  zoneName: string;
  serviceId: string;
  serviceName: string;
  bookingMode: BookingMode;
  gender?: ShowerGender;
  bookingDate: string; // YYYY-MM-DD
  bookingTimeSlot: string; // HH:mm or 'Sekarang (Walk-in)'
  addons: string[];
  instantItemChoice?: string;
  scheduledAt: string;
  arrivalDeadlineAt: string;
  status: 'confirmed' | 'otw' | 'in_progress' | 'completed' | 'cancelled';
  basePrice: number;
  dynamicAdjustmentPercent: number;
  dynamicAdjustmentAmount: number;
  discountPercent: number;
  discountAmount: number;
  finalPrice: number;
  paidWithFreshPass: boolean;
  priceLocked: boolean;
  paymentMethod: 'qris' | 'freshpass' | 'wallet';
  qrPayload: string;
  qrDataUrl: string;
  guaranteeCreditIssued: boolean;
  createdAt: string;
  notes?: string;
}

export interface WaitlistEntry {
  id: string;
  userId: string;
  userName: string;
  gender: ShowerGender;
  preferredZoneId?: string | null;
  status: 'waiting' | 'otw' | 'seated' | 'cancelled';
  etaMinutes?: number | null;
  position: number;
  createdAt: string;
}

export interface CommunityEvent {
  id: string;
  title: string;
  dateLabel: string;
  meetingPoint: string;
  distanceLabel: string;
  paceLabel: string;
  description: string;
  participants: string[]; // userIds
  participantCount: number;
}

export interface RatingEntry {
  id: string;
  userId: string;
  userName: string;
  bookingCode?: string | null;
  stars: number; // 1-5
  comment: string;
  createdAt: string;
}

export interface InventoryItem {
  id: string;
  name: string;
  category: 'amenity' | 'vending' | 'care';
  stock: number;
  minThreshold: number;
  maxCapacity: number;
  unit: string;
  unitCost: number;
  updatedAt: string;
}

export interface RestockDraft {
  id: string;
  itemId: string;
  itemName: string;
  suggestedQty: number;
  unit: string;
  estimatedCost: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  proposedBy: AgentName;
  createdAt: string;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
}

export interface DynamicPricingProposal {
  id: string;
  title: string;
  timeWindow: string;
  discountPercent: number;
  reason: string;
  targetCategory: string;
  status: 'pending' | 'approved' | 'rejected';
  proposedBy: AgentName;
  createdAt: string;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
}

export interface EscalationTicket {
  id: string;
  userId: string | null;
  userName: string;
  userEmail: string | null;
  category: 'refund' | 'complaint' | 'cleaning_sla' | 'technical';
  severity: 'medium' | 'high';
  summary: string;
  status: 'open' | 'resolved';
  createdByAgent: AgentName;
  refundAmount?: number | null;
  refundProcessed?: boolean;
  resolutionNote?: string | null;
  createdAt: string;
  resolvedAt?: string | null;
}

export interface AiOrchestratorLog {
  id: string;
  timestamp: string;
  agent: AgentName;
  action: string;
  reasoning: string;
  authority: 'autonomous' | 'awaiting_human' | 'escalated' | 'blocked_policy';
  targetId?: string | null;
  toolName?: string | null;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  toolsUsed?: Array<{
    agent: AgentName;
    toolName: string;
    summary: string;
    authority: AiOrchestratorLog['authority'];
  }>;
  bookingCreated?: BookingRecord | null;
  ticketCreated?: EscalationTicket | null;
  error?: boolean;
}

export interface HubStateSnapshot {
  zones: HubZone[];
  services: ServiceCatalogItem[];
  inventory: InventoryItem[];
  restockDrafts: RestockDraft[];
  pricingProposals: DynamicPricingProposal[];
  activeDiscount: DynamicPricingProposal | null;
  demandPricing: DemandPricingSnapshot;
  tickets: EscalationTicket[];
  waitlist: WaitlistEntry[];
  communityEvents: CommunityEvent[];
  ratings: RatingEntry[];
  aiLogs: AiOrchestratorLog[];
  bookings: BookingRecord[];
  manualFallback: boolean;
  serverTime: string;
  summary: {
    showersAvailable: number;
    showersCleaning: number;
    showersOccupied: number;
    advanceBoothsTotal: number;
    walkinBoothsTotal: number;
    femaleAvailable: number;
    maleAvailable: number;
    predictedWaitMinutes: number;
    noShowRiskPercent: number;
    waitlistCount: number;
    averageRating: number;
    pendingApprovals: number;
    openTickets: number;
  };
}
