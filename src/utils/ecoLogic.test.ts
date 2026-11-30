import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateEcoTierProgress,
  calculateScanRewards,
  computeDailyStreakUpdate,
  evaluateMilestoneBadges,
  formatScansCsv,
  normalizeGeminiScanPayload,
  validateLoginForm,
  validateRegisterForm,
} from './ecoLogic';
import type { WasteScanRecord } from '../types/waste';

test('computeDailyStreakUpdate tracks consecutive days, same-day scans, and streak resets', () => {
  const day1 = computeDailyStreakUpdate('', 0, 0, '2026-11-28');
  assert.deepEqual(day1, {
    currentStreakDays: 1,
    longestStreakDays: 1,
    lastScanDate: '2026-11-28',
  });

  const sameDay = computeDailyStreakUpdate('2026-11-28', 1, 1, '2026-11-28');
  assert.equal(sameDay.currentStreakDays, 1);
  assert.equal(sameDay.longestStreakDays, 1);

  const day2 = computeDailyStreakUpdate('2026-11-28', 1, 1, '2026-11-29');
  assert.equal(day2.currentStreakDays, 2);
  assert.equal(day2.longestStreakDays, 2);

  const day3 = computeDailyStreakUpdate('2026-11-29', 2, 2, '2026-11-30');
  assert.equal(day3.currentStreakDays, 3);
  assert.equal(day3.longestStreakDays, 3);

  // Missed a day resets currentStreakDays but preserves longestStreakDays
  const afterGap = computeDailyStreakUpdate('2026-11-30', 3, 5, '2026-12-02');
  assert.equal(afterGap.currentStreakDays, 1);
  assert.equal(afterGap.longestStreakDays, 5);
});

test('evaluateMilestoneBadges unlocks scan, streak, and disposal badges accurately', () => {
  const { badges, unlockedIds } = evaluateMilestoneBadges({
    totalScans: 12,
    totalDisposals: 10,
    longestStreakDays: 7,
  });
  assert.ok(unlockedIds.includes('first_scan'));
  assert.ok(unlockedIds.includes('sorter_10'));
  assert.ok(!unlockedIds.includes('recovery_25'));
  assert.ok(unlockedIds.includes('streak_3'));
  assert.ok(unlockedIds.includes('streak_7'));
  assert.ok(!unlockedIds.includes('streak_14'));
  assert.ok(unlockedIds.includes('verified_10'));

  const recoveryBadge = badges.find((b) => b.id === 'recovery_25');
  assert.equal(recoveryBadge?.progressCurrent, 12);
  assert.equal(recoveryBadge?.progressPercent, 48);
});

test('calculateEcoTierProgress maps cumulative lifetime points accurately across tiers', () => {
  const seedling = calculateEcoTierProgress(0);
  assert.equal(seedling.tier, 'Seedling');
  assert.equal(seedling.nextTier, 'Sprout');
  assert.equal(seedling.pointsToNext, 150);
  assert.equal(seedling.progressPercent, 0);

  const midSprout = calculateEcoTierProgress(325);
  assert.equal(midSprout.tier, 'Sprout');
  assert.equal(midSprout.nextTier, 'Steward');
  assert.equal(midSprout.pointsToNext, 175);
  assert.equal(midSprout.progressPercent, 50);

  const canopy = calculateEcoTierProgress(3200);
  assert.equal(canopy.tier, 'Canopy Architect');
  assert.equal(canopy.nextTier, null);
  assert.equal(canopy.pointsToNext, 0);
  assert.equal(canopy.progressPercent, 100);
});

test('calculateScanRewards stays within Firestore rule bounds and scales with recyclability', () => {
  const plastic = calculateScanRewards('Plastic', 'Recyclable', 92);
  assert.equal(plastic.scanPoints, 25);
  assert.equal(plastic.disposalBonusPoints, 40);
  assert.ok(plastic.scanPoints <= 50);
  assert.ok(plastic.disposalBonusPoints <= 100);
  assert.equal(plastic.co2SavedKg, 0.45);

  const ewaste = calculateScanRewards('Electronic waste', 'Special Disposal Required', 88);
  assert.equal(ewaste.disposalBonusPoints, 55);
  assert.equal(ewaste.co2SavedKg, 2.4);
});

test('normalizeGeminiScanPayload refuses to invent classification when identifiable is false', () => {
  const result = normalizeGeminiScanPayload({
    identifiable: false,
    unidentifiableReason: 'Image is completely dark and blurred.',
    materialCategory: 'Plastic',
  });
  assert.equal(result.identifiable, false);
  assert.equal(result.identifiedObject, 'Unidentifiable item');
  assert.equal(result.confidenceScore, 0);
  assert.match(result.unidentifiableReason ?? '', /dark and blurred/i);
});

test('normalizeGeminiScanPayload validates and clamps valid waste classifications', () => {
  const result = normalizeGeminiScanPayload({
    identifiable: true,
    materialCategory: 'Electronic waste',
    identifiedObject: 'Discarded smartphone PCB and USB cable',
    confidenceScore: 94.4,
    explanation: 'Visible printed circuit board and copper USB connector.',
    recyclability: 'Special Disposal Required',
    disposalMethod: 'Drop off at a certified e-waste collection point.',
    reuseSuggestions: ['Harvest working USB cable if intact'],
    environmentalTips: ['Keep lithium components out of curbside bins'],
  });
  assert.equal(result.identifiable, true);
  assert.equal(result.materialCategory, 'Electronic waste');
  assert.equal(result.confidenceScore, 94);
  assert.equal(result.recyclability, 'Special Disposal Required');
  assert.equal(result.reuseSuggestions.length, 1);
});

test('auth form validators enforce required fields and friendly errors', () => {
  assert.match(validateLoginForm('', '123456') ?? '', /enter your email/i);
  assert.match(validateLoginForm('bad-email', '123456') ?? '', /valid email/i);
  assert.match(validateLoginForm('eco@example.com', '123') ?? '', /at least 6 characters/i);
  assert.equal(validateLoginForm('eco@example.com', 'securePass1'), null);

  assert.match(validateRegisterForm('A', 'eco@example.com', 'pass123', 'pass123') ?? '', /at least 2/i);
  assert.match(validateRegisterForm('Maya Lin', 'eco@example.com', 'pass123', 'pass999') ?? '', /do not match/i);
  assert.equal(validateRegisterForm('Maya Lin', 'eco@example.com', 'pass123', 'pass123'), null);
});

test('formatScansCsv escapes quotes and neutralizes spreadsheet formulas', () => {
  const scans: WasteScanRecord[] = [
    {
      id: 'scan_1',
      userId: 'user_1',
      materialCategory: 'Glass',
      identifiedObject: '=CMD("calc") Bottle',
      confidenceScore: 95,
      explanation: 'Clear glass bottle.',
      recyclability: 'Recyclable',
      disposalMethod: 'Place in glass bin.',
      reuseSuggestions: ['Reuse as vase'],
      environmentalTips: ['Glass recycles endlessly'],
      disposalConfirmed: true,
      pointsAwarded: 65,
      co2SavedKg: 0.4,
      sourceType: 'upload',
      createdAt: new Date('2026-11-30T00:00:00Z'),
      updatedAt: new Date('2026-11-30T00:00:00Z'),
    },
  ];
  const csv = formatScansCsv(scans);
  assert.match(csv, /"'=CMD\(""calc""\) Bottle"/);
});
