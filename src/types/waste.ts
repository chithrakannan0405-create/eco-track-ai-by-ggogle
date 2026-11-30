export const WASTE_CATEGORIES = [
  'Plastic',
  'Paper',
  'Cardboard',
  'Glass',
  'Metal',
  'Organic waste',
  'Electronic waste',
  'Textile',
  'Rubber',
  'Mixed waste',
  'Other',
] as const;

export type WasteCategory = (typeof WASTE_CATEGORIES)[number];

export const RECYCLABILITY_STATUSES = [
  'Recyclable',
  'Conditionally Recyclable',
  'Compostable',
  'Special Disposal Required',
  'Non-Recyclable',
] as const;

export type RecyclabilityStatus = (typeof RECYCLABILITY_STATUSES)[number];

export const ECO_TIERS = [
  'Seedling',
  'Sprout',
  'Steward',
  'Guardian',
  'Canopy Architect',
] as const;

export type EcoTier = (typeof ECO_TIERS)[number];

export type ScanSourceType = 'camera' | 'upload' | 'sample';

export interface WasteClassificationPayload {
  identifiable: boolean;
  unidentifiableReason?: string;
  materialCategory: WasteCategory;
  identifiedObject: string;
  confidenceScore: number;
  explanation: string;
  recyclability: RecyclabilityStatus;
  disposalMethod: string;
  reuseSuggestions: string[];
  environmentalTips: string[];
}

export interface WasteScanRecord {
  id: string;
  userId: string;
  materialCategory: WasteCategory;
  identifiedObject: string;
  confidenceScore: number;
  explanation: string;
  recyclability: RecyclabilityStatus;
  disposalMethod: string;
  reuseSuggestions: string[];
  environmentalTips: string[];
  disposalConfirmed: boolean;
  pointsAwarded: number;
  co2SavedKg: number;
  sourceType: ScanSourceType;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export type BadgeCategory = 'scans' | 'streak' | 'disposal';

export interface MilestoneBadgeDefinition {
  id: string;
  title: string;
  description: string;
  category: BadgeCategory;
  target: number;
  unitLabel: string;
}

export interface MilestoneBadgeStatus extends MilestoneBadgeDefinition {
  unlocked: boolean;
  progressCurrent: number;
  progressPercent: number;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  location?: string;
  householdSize?: number;
  optInLeaderboard: boolean;
  totalPoints: number;
  lifetimePointsEarned: number;
  totalScans: number;
  totalDisposals: number;
  co2SavedKg: number;
  ecoTier: EcoTier;
  currentStreakDays: number;
  longestStreakDays: number;
  lastScanDate: string;
  earnedBadges: string[];
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface LeaderboardEntry {
  uid: string;
  displayName: string;
  ecoTier: EcoTier;
  optInLeaderboard: boolean;
  totalPoints: number;
  lifetimePointsEarned: number;
  totalScans: number;
  totalDisposals: number;
  co2SavedKg: number;
  updatedAt: Date | null;
}

export interface RewardItem {
  id: string;
  title: string;
  partner: string;
  description: string;
  pointsCost: number;
  impactLabel: string;
  category: 'Reforestation' | 'Zero Waste' | 'Community' | 'Recycling Credit';
}

export interface RewardRedemption {
  id: string;
  userId: string;
  rewardId: string;
  rewardTitle: string;
  pointsCost: number;
  status: 'claimed';
  createdAt: Date | null;
}

export type AppRoute = '/dashboard' | '/scanner' | '/history' | '/rewards' | '/profile';
