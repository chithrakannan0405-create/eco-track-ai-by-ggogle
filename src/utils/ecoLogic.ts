import {
  RECYCLABILITY_STATUSES,
  WASTE_CATEGORIES,
  type EcoTier,
  type MilestoneBadgeDefinition,
  type MilestoneBadgeStatus,
  type RecyclabilityStatus,
  type RewardItem,
  type WasteCategory,
  type WasteClassificationPayload,
  type WasteScanRecord,
} from '../types/waste';

export const MILESTONE_BADGES: MilestoneBadgeDefinition[] = [
  {
    id: 'first_scan',
    title: 'First Scan',
    description: 'Completed your very first AI waste classification scan.',
    category: 'scans',
    target: 1,
    unitLabel: 'scan',
  },
  {
    id: 'sorter_10',
    title: 'Dedicated Sorter',
    description: 'Classified 10 waste items across your household streams.',
    category: 'scans',
    target: 10,
    unitLabel: 'scans',
  },
  {
    id: 'recovery_25',
    title: 'Recovery Specialist',
    description: 'Reached 25 total waste scans with verified material guidance.',
    category: 'scans',
    target: 25,
    unitLabel: 'scans',
  },
  {
    id: 'champion_50',
    title: 'Zero-Waste Champion',
    description: 'Classified 50 waste items to sustain circular material recovery.',
    category: 'scans',
    target: 50,
    unitLabel: 'scans',
  },
  {
    id: 'streak_3',
    title: '3-Day Eco Streak',
    description: 'Scanned waste items on 3 consecutive days.',
    category: 'streak',
    target: 3,
    unitLabel: 'days',
  },
  {
    id: 'streak_7',
    title: 'Weekly Habit',
    description: 'Maintained a consistent 7-day daily scanning streak.',
    category: 'streak',
    target: 7,
    unitLabel: 'days',
  },
  {
    id: 'streak_14',
    title: 'Fortnight Guardian',
    description: 'Sustained a 14-day consecutive daily sorting routine.',
    category: 'streak',
    target: 14,
    unitLabel: 'days',
  },
  {
    id: 'verified_10',
    title: 'Verified Recycler',
    description: 'Confirmed proper disposal for 10 scanned items.',
    category: 'disposal',
    target: 10,
    unitLabel: 'disposals',
  },
];

export function formatUtcDateString(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseIsoDayMs(dateStr: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function computeDailyStreakUpdate(
  lastScanDate: string | undefined,
  currentStreakDays: number,
  longestStreakDays: number,
  todayDateStr: string
): {
  currentStreakDays: number;
  longestStreakDays: number;
  lastScanDate: string;
} {
  const safeCurrent = Math.max(0, Math.floor(currentStreakDays || 0));
  const safeLongest = Math.max(safeCurrent, Math.floor(longestStreakDays || 0));
  const lastMs = lastScanDate ? parseIsoDayMs(lastScanDate) : null;
  const todayMs = parseIsoDayMs(todayDateStr);

  if (todayMs === null) {
    return {
      currentStreakDays: safeCurrent,
      longestStreakDays: safeLongest,
      lastScanDate: lastScanDate ?? '',
    };
  }

  let nextStreak = 1;
  if (lastMs !== null) {
    const diffDays = Math.round((todayMs - lastMs) / 86_400_000);
    if (diffDays === 0) {
      nextStreak = Math.max(1, safeCurrent);
    } else if (diffDays === 1) {
      nextStreak = safeCurrent + 1;
    } else if (diffDays < 0) {
      nextStreak = Math.max(1, safeCurrent);
    } else {
      nextStreak = 1;
    }
  }

  return {
    currentStreakDays: nextStreak,
    longestStreakDays: Math.max(safeLongest, nextStreak),
    lastScanDate: todayDateStr,
  };
}

export function evaluateMilestoneBadges(stats: {
  totalScans: number;
  totalDisposals: number;
  longestStreakDays: number;
  earnedBadges?: string[];
}): {
  badges: MilestoneBadgeStatus[];
  unlockedIds: string[];
} {
  const persisted = new Set(stats.earnedBadges ?? []);
  const totalScans = Math.max(0, Math.floor(stats.totalScans || 0));
  const totalDisposals = Math.max(0, Math.floor(stats.totalDisposals || 0));
  const longestStreak = Math.max(0, Math.floor(stats.longestStreakDays || 0));

  const badges: MilestoneBadgeStatus[] = MILESTONE_BADGES.map((def) => {
    const metric =
      def.category === 'scans'
        ? totalScans
        : def.category === 'streak'
          ? longestStreak
          : totalDisposals;

    const unlocked = persisted.has(def.id) || metric >= def.target;
    const progressCurrent = unlocked ? def.target : Math.min(def.target, metric);
    const progressPercent = unlocked
      ? 100
      : Math.min(100, Math.round((progressCurrent / def.target) * 100));

    return {
      ...def,
      unlocked,
      progressCurrent,
      progressPercent,
    };
  });

  const unlockedIds = badges.filter((b) => b.unlocked).map((b) => b.id);
  return { badges, unlockedIds };
}

export const TIER_THRESHOLDS: { tier: EcoTier; minPoints: number; summary: string }[] = [
  { tier: 'Seedling', minPoints: 0, summary: 'Starting your smart sorting journey' },
  { tier: 'Sprout', minPoints: 150, summary: 'Building consistent recycling habits' },
  { tier: 'Steward', minPoints: 500, summary: 'Diverting measurable household waste' },
  { tier: 'Guardian', minPoints: 1200, summary: 'Leading local circularity efforts' },
  { tier: 'Canopy Architect', minPoints: 2500, summary: 'Championing high-impact waste recovery' },
];

export const REWARDS_CATALOG: RewardItem[] = [
  {
    id: 'reward_sapling_1',
    title: 'Plant 1 Native Sapling',
    partner: 'Urban Canopy Initiative',
    description: 'Funds one native tree sapling planted and monitored in a municipal watershed.',
    pointsCost: 120,
    impactLabel: '~21 kg CO2/yr offset',
    category: 'Reforestation',
  },
  {
    id: 'reward_compost_starter',
    title: 'Countertop Compost Filter Kit',
    partner: 'Civic Organics Co-op',
    description: 'Set of 4 activated charcoal compost bin filters and biodegradable liners.',
    pointsCost: 220,
    impactLabel: 'Supports organic diversion',
    category: 'Zero Waste',
  },
  {
    id: 'reward_ewaste_pickup',
    title: 'Certified E-Waste Courier Credit',
    partner: 'TerraCycle Depot',
    description: 'Covers safe transport of batteries, cables, and small electronics to an R2 recycler.',
    pointsCost: 350,
    impactLabel: 'Prevents heavy metal leaching',
    category: 'Recycling Credit',
  },
  {
    id: 'reward_community_grant',
    title: 'Neighborhood Sorting Station Micro-Grant',
    partner: 'GreenGrid Civic Fund',
    description: 'Contributes funding toward color-coded public recycling bins in local parks.',
    pointsCost: 600,
    impactLabel: 'Shared civic infrastructure',
    category: 'Community',
  },
];

export function calculateEcoTierProgress(lifetimePoints: number): {
  tier: EcoTier;
  nextTier: EcoTier | null;
  pointsToNext: number;
  progressPercent: number;
} {
  const safePoints = Math.max(0, Math.floor(Number.isFinite(lifetimePoints) ? lifetimePoints : 0));
  let currentIndex = 0;

  for (let i = 0; i < TIER_THRESHOLDS.length; i++) {
    if (safePoints >= TIER_THRESHOLDS[i].minPoints) {
      currentIndex = i;
    }
  }

  const current = TIER_THRESHOLDS[currentIndex];
  const next = TIER_THRESHOLDS[currentIndex + 1] ?? null;

  if (!next) {
    return {
      tier: current.tier,
      nextTier: null,
      pointsToNext: 0,
      progressPercent: 100,
    };
  }

  const span = next.minPoints - current.minPoints;
  const gained = safePoints - current.minPoints;
  const progressPercent = Math.min(100, Math.max(0, Math.round((gained / span) * 100)));

  return {
    tier: current.tier,
    nextTier: next.tier,
    pointsToNext: Math.max(0, next.minPoints - safePoints),
    progressPercent,
  };
}

const CATEGORY_CO2_MAP: Record<WasteCategory, number> = {
  Plastic: 0.45,
  Paper: 0.35,
  Cardboard: 0.55,
  Glass: 0.4,
  Metal: 1.25,
  'Organic waste': 0.6,
  'Electronic waste': 2.4,
  Textile: 1.1,
  Rubber: 0.75,
  'Mixed waste': 0.2,
  Other: 0.15,
};

export function calculateScanRewards(
  category: WasteCategory,
  recyclability: RecyclabilityStatus,
  confidenceScore: number
): {
  scanPoints: number;
  disposalBonusPoints: number;
  co2SavedKg: number;
} {
  const clampedConf = Math.min(100, Math.max(0, confidenceScore));
  // Scan reward: 15-30 pts (capped well within Firestore rule max 50)
  const confidenceBonus = clampedConf >= 85 ? 10 : clampedConf >= 65 ? 5 : 0;
  const scanPoints = 15 + confidenceBonus;

  // Disposal bonus reward: 20-55 pts depending on circular recovery priority (capped <= 100)
  let disposalBonusPoints = 25;
  if (recyclability === 'Recyclable') {
    disposalBonusPoints = 40;
  } else if (recyclability === 'Special Disposal Required') {
    disposalBonusPoints = 55;
  } else if (recyclability === 'Compostable') {
    disposalBonusPoints = 35;
  } else if (recyclability === 'Conditionally Recyclable') {
    disposalBonusPoints = 30;
  } else {
    disposalBonusPoints = 20;
  }

  const co2SavedKg = Number((CATEGORY_CO2_MAP[category] ?? 0.2).toFixed(2));
  return { scanPoints, disposalBonusPoints, co2SavedKg };
}

function clampString(value: unknown, maxLen: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim().replace(/\s+/g, ' ');
  return trimmed.slice(0, maxLen) || fallback;
}

function normalizeStringList(value: unknown, maxItems: number, maxLen: number, fallbackItem: string): string[] {
  if (!Array.isArray(value)) return [fallbackItem];
  const cleaned = value
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((item) => item.trim().slice(0, maxLen))
    .slice(0, maxItems);
  return cleaned.length > 0 ? cleaned : [fallbackItem];
}

export function normalizeGeminiScanPayload(raw: unknown): WasteClassificationPayload {
  if (!raw || typeof raw !== 'object') {
    throw new Error('AI classification returned an empty response.');
  }

  const obj = raw as Record<string, unknown>;
  const identifiable = obj.identifiable === true;

  if (!identifiable) {
    return {
      identifiable: false,
      unidentifiableReason: clampString(
        obj.unidentifiableReason,
        400,
        'The image does not show a clearly identifiable waste item or material. Please retake the photo in brighter light with the item centered.'
      ),
      materialCategory: 'Other',
      identifiedObject: 'Unidentifiable item',
      confidenceScore: 0,
      explanation: clampString(
        obj.unidentifiableReason,
        400,
        'Could not reliably identify the object without guessing.'
      ),
      recyclability: 'Non-Recyclable',
      disposalMethod: 'Capture a clearer photo before sorting.',
      reuseSuggestions: ['Retake photo with clearer focus and lighting'],
      environmentalTips: ['Accurate sorting starts with clear material identification'],
    };
  }

  const rawCategory = clampString(obj.materialCategory, 40, 'Other');
  const materialCategory: WasteCategory = (WASTE_CATEGORIES as readonly string[]).includes(rawCategory)
    ? (rawCategory as WasteCategory)
    : 'Other';

  const rawRecyclability = clampString(obj.recyclability, 40, 'Non-Recyclable');
  const recyclability: RecyclabilityStatus = (RECYCLABILITY_STATUSES as readonly string[]).includes(rawRecyclability)
    ? (rawRecyclability as RecyclabilityStatus)
    : 'Non-Recyclable';

  const rawConfidence = typeof obj.confidenceScore === 'number' ? obj.confidenceScore : Number(obj.confidenceScore);
  const confidenceScore = Number.isFinite(rawConfidence)
    ? Math.min(100, Math.max(0, Math.round(rawConfidence)))
    : 50;

  return {
    identifiable: true,
    materialCategory,
    identifiedObject: clampString(obj.identifiedObject, 140, 'Unclassified item'),
    confidenceScore,
    explanation: clampString(obj.explanation, 800, 'Material classification based on visual surface and structure.'),
    recyclability,
    disposalMethod: clampString(obj.disposalMethod, 500, 'Follow local municipal waste sorting rules.'),
    reuseSuggestions: normalizeStringList(
      obj.reuseSuggestions,
      4,
      240,
      'Check if this item can be repurposed safely before disposal.'
    ),
    environmentalTips: normalizeStringList(
      obj.environmentalTips,
      4,
      240,
      'Clean and dry recyclable items help prevent batch contamination.'
    ),
  };
}

export function validateLoginForm(email: string, password: string): string | null {
  const cleanEmail = email.trim();
  if (!cleanEmail) {
    return 'Please enter your email address.';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return 'Please enter a valid email address (for example, name@domain.com).';
  }
  if (!password) {
    return 'Please enter your password.';
  }
  if (password.length < 6) {
    return 'Password must be at least 6 characters long.';
  }
  return null;
}

export function validateRegisterForm(
  displayName: string,
  email: string,
  password: string,
  confirmPassword: string
): string | null {
  const cleanName = displayName.trim();
  if (cleanName.length < 2) {
    return 'Please enter your full name (at least 2 characters).';
  }
  if (cleanName.length > 80) {
    return 'Name must be 80 characters or fewer.';
  }
  const baseErr = validateLoginForm(email, password);
  if (baseErr) return baseErr;
  if (password !== confirmPassword) {
    return 'Passwords do not match. Please re-enter them carefully.';
  }
  return null;
}

function escapeCsvCell(value: string | number | boolean): string {
  const raw = String(value);
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function formatScansCsv(scans: WasteScanRecord[]): string {
  const headers = [
    'Scan ID',
    'Date',
    'Identified Object',
    'Material Category',
    'Confidence (%)',
    'Recyclability',
    'Disposal Confirmed',
    'Points Awarded',
    'CO2 Saved (kg)',
  ];
  const rows = scans.map((s) => [
    escapeCsvCell(s.id),
    escapeCsvCell(s.createdAt ? s.createdAt.toISOString() : ''),
    escapeCsvCell(s.identifiedObject),
    escapeCsvCell(s.materialCategory),
    escapeCsvCell(s.confidenceScore),
    escapeCsvCell(s.recyclability),
    escapeCsvCell(s.disposalConfirmed ? 'Yes' : 'Pending'),
    escapeCsvCell(s.pointsAwarded),
    escapeCsvCell(s.co2SavedKg.toFixed(2)),
  ]);
  return [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\n');
}
