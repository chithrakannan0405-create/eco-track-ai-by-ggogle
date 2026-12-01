import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  calculateEcoTierProgress,
  calculateScanRewards,
  computeDailyStreakUpdate,
  evaluateMilestoneBadges,
  formatUtcDateString,
} from '../utils/ecoLogic';
import type {
  LeaderboardEntry,
  RewardItem,
  RewardRedemption,
  ScanSourceType,
  UserProfile,
  WasteClassificationPayload,
  WasteScanRecord,
} from '../types/waste';

function toDateOrNull(value: unknown): Date | null {
  if (value instanceof Timestamp) return value.toDate();
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate();
  }
  return null;
}

function generateId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`;
}

const inflightProfileEnsure = new Map<string, Promise<void>>();

export function ensureUserProfileAndLeaderboard(
  user: User,
  displayNameOverride?: string
): Promise<void> {
  const existingPromise = inflightProfileEnsure.get(user.uid);
  if (existingPromise) {
    return existingPromise;
  }

  const run = runEnsureUserProfileAndLeaderboard(user, displayNameOverride).finally(() => {
    inflightProfileEnsure.delete(user.uid);
  });
  inflightProfileEnsure.set(user.uid, run);
  return run;
}

async function runEnsureUserProfileAndLeaderboard(
  user: User,
  displayNameOverride?: string
): Promise<void> {
  const userRef = doc(db, 'users', user.uid);
  const lbRef = doc(db, 'leaderboard', user.uid);

  try {
    const existingSnap = await getDoc(userRef);
    if (existingSnap.exists()) {
      const lbSnap = await getDoc(lbRef);
      if (!lbSnap.exists()) {
        const d = existingSnap.data();
        const batch = writeBatch(db);
        batch.set(lbRef, {
          uid: user.uid,
          displayName: String(d.displayName ?? 'EcoTrack Member').slice(0, 80),
          ecoTier: d.ecoTier ?? 'Seedling',
          optInLeaderboard: Boolean(d.optInLeaderboard ?? true),
          totalPoints: Number(d.totalPoints ?? 0),
          lifetimePointsEarned: Number(d.lifetimePointsEarned ?? 0),
          totalScans: Number(d.totalScans ?? 0),
          totalDisposals: Number(d.totalDisposals ?? 0),
          co2SavedKg: Number(d.co2SavedKg ?? 0),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
      }
      return;
    }

    const fallbackName =
      displayNameOverride?.trim() ||
      user.displayName?.trim() ||
      user.email?.split('@')[0] ||
      'EcoTrack Member';
    const cleanName = fallbackName.slice(0, 80);
    const cleanEmail = (user.email ?? 'member@ecotrack.local').slice(0, 120);

    const batch = writeBatch(db);
    batch.set(userRef, {
      uid: user.uid,
      displayName: cleanName,
      email: cleanEmail,
      location: '',
      householdSize: 1,
      optInLeaderboard: true,
      totalPoints: 0,
      lifetimePointsEarned: 0,
      totalScans: 0,
      totalDisposals: 0,
      co2SavedKg: 0,
      ecoTier: 'Seedling',
      currentStreakDays: 0,
      longestStreakDays: 0,
      lastScanDate: '',
      earnedBadges: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(lbRef, {
      uid: user.uid,
      displayName: cleanName,
      ecoTier: 'Seedling',
      optInLeaderboard: true,
      totalPoints: 0,
      lifetimePointsEarned: 0,
      totalScans: 0,
      totalDisposals: 0,
      co2SavedKg: 0,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
  }
}

/**
 * Tracks cumulative points, scan/disposal counts, CO2 diverted, and eco-tier
 * atomically across both the private user profile and public leaderboard in Firestore.
 */
export async function trackCumulativePoints(
  uid: string,
  delta: {
    pointsDelta: number;
    scansDelta?: number;
    disposalsDelta?: number;
    co2DeltaKg?: number;
  }
): Promise<{ totalPoints: number; lifetimePointsEarned: number; ecoTier: string }> {
  const userRef = doc(db, 'users', uid);
  const lbRef = doc(db, 'leaderboard', uid);

  try {
    return await runTransaction(db, async (transaction) => {
      const userSnap = await transaction.get(userRef);
      const lbSnap = await transaction.get(lbRef);

      if (!userSnap.exists()) {
        throw new Error('User profile does not exist yet.');
      }

      const userData = userSnap.data();
      const currentTotal = Number(userData.totalPoints ?? 0);
      const currentLifetime = Number(userData.lifetimePointsEarned ?? 0);
      const currentScans = Number(userData.totalScans ?? 0);
      const currentDisposals = Number(userData.totalDisposals ?? 0);
      const currentCo2 = Number(userData.co2SavedKg ?? 0);

      const safePointsDelta = Math.max(0, Math.min(200, Math.round(delta.pointsDelta)));
      const nextTotalPoints = currentTotal + safePointsDelta;
      const nextLifetimePoints = currentLifetime + safePointsDelta;
      const nextScans = currentScans + (delta.scansDelta ?? 0);
      const nextDisposals = currentDisposals + (delta.disposalsDelta ?? 0);
      const nextCo2 = Number((currentCo2 + (delta.co2DeltaKg ?? 0)).toFixed(2));
      const { tier } = calculateEcoTierProgress(nextLifetimePoints);

      const streak =
        (delta.scansDelta ?? 0) > 0
          ? computeDailyStreakUpdate(
              typeof userData.lastScanDate === 'string' ? userData.lastScanDate : '',
              Number(userData.currentStreakDays ?? 0),
              Number(userData.longestStreakDays ?? 0),
              formatUtcDateString(new Date())
            )
          : {
              currentStreakDays: Number(userData.currentStreakDays ?? 0),
              longestStreakDays: Number(userData.longestStreakDays ?? 0),
              lastScanDate: typeof userData.lastScanDate === 'string' ? userData.lastScanDate : '',
            };

      const { unlockedIds } = evaluateMilestoneBadges({
        totalScans: nextScans,
        totalDisposals: nextDisposals,
        longestStreakDays: streak.longestStreakDays,
        earnedBadges: Array.isArray(userData.earnedBadges) ? userData.earnedBadges.map(String) : [],
      });

      transaction.update(userRef, {
        totalPoints: nextTotalPoints,
        lifetimePointsEarned: nextLifetimePoints,
        totalScans: nextScans,
        totalDisposals: nextDisposals,
        co2SavedKg: nextCo2,
        ecoTier: tier,
        currentStreakDays: streak.currentStreakDays,
        longestStreakDays: streak.longestStreakDays,
        lastScanDate: streak.lastScanDate,
        earnedBadges: unlockedIds,
        updatedAt: serverTimestamp(),
      });

      if (lbSnap.exists()) {
        transaction.update(lbRef, {
          totalPoints: nextTotalPoints,
          lifetimePointsEarned: nextLifetimePoints,
          totalScans: nextScans,
          totalDisposals: nextDisposals,
          co2SavedKg: nextCo2,
          ecoTier: tier,
          updatedAt: serverTimestamp(),
        });
      }

      return {
        totalPoints: nextTotalPoints,
        lifetimePointsEarned: nextLifetimePoints,
        ecoTier: tier,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function saveScanAndAwardPoints(
  uid: string,
  classification: WasteClassificationPayload,
  sourceType: ScanSourceType
): Promise<{ scanId: string; scanPoints: number; disposalBonusPoints: number; co2SavedKg: number }> {
  const scanId = generateId('scan');
  const scanRef = doc(db, 'scans', scanId);
  const { scanPoints, disposalBonusPoints, co2SavedKg } = calculateScanRewards(
    classification.materialCategory,
    classification.recyclability,
    classification.confidenceScore
  );

  try {
    await runTransaction(db, async (transaction) => {
      const userRef = doc(db, 'users', uid);
      const lbRef = doc(db, 'leaderboard', uid);
      const userSnap = await transaction.get(userRef);
      const lbSnap = await transaction.get(lbRef);

      if (!userSnap.exists()) {
        throw new Error('User profile not initialized.');
      }

      const userData = userSnap.data();
      const nextTotalPoints = Number(userData.totalPoints ?? 0) + scanPoints;
      const nextLifetimePoints = Number(userData.lifetimePointsEarned ?? 0) + scanPoints;
      const nextScans = Number(userData.totalScans ?? 0) + 1;
      const currentDisposals = Number(userData.totalDisposals ?? 0);
      const nextCo2 = Number((Number(userData.co2SavedKg ?? 0) + co2SavedKg).toFixed(2));
      const { tier } = calculateEcoTierProgress(nextLifetimePoints);
      const streak = computeDailyStreakUpdate(
        typeof userData.lastScanDate === 'string' ? userData.lastScanDate : '',
        Number(userData.currentStreakDays ?? 0),
        Number(userData.longestStreakDays ?? 0),
        formatUtcDateString(new Date())
      );
      const { unlockedIds } = evaluateMilestoneBadges({
        totalScans: nextScans,
        totalDisposals: currentDisposals,
        longestStreakDays: streak.longestStreakDays,
        earnedBadges: Array.isArray(userData.earnedBadges) ? userData.earnedBadges.map(String) : [],
      });

      transaction.set(scanRef, {
        id: scanId,
        userId: uid,
        materialCategory: classification.materialCategory,
        identifiedObject: classification.identifiedObject.slice(0, 140),
        confidenceScore: classification.confidenceScore,
        explanation: classification.explanation.slice(0, 800),
        recyclability: classification.recyclability,
        disposalMethod: classification.disposalMethod.slice(0, 500),
        reuseSuggestions: classification.reuseSuggestions.slice(0, 5).map((s) => s.slice(0, 240)),
        environmentalTips: classification.environmentalTips.slice(0, 5).map((s) => s.slice(0, 240)),
        disposalConfirmed: false,
        pointsAwarded: scanPoints,
        co2SavedKg,
        sourceType,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      transaction.update(userRef, {
        totalPoints: nextTotalPoints,
        lifetimePointsEarned: nextLifetimePoints,
        totalScans: nextScans,
        totalDisposals: currentDisposals,
        co2SavedKg: nextCo2,
        ecoTier: tier,
        currentStreakDays: streak.currentStreakDays,
        longestStreakDays: streak.longestStreakDays,
        lastScanDate: streak.lastScanDate,
        earnedBadges: unlockedIds,
        updatedAt: serverTimestamp(),
      });

      if (lbSnap.exists()) {
        transaction.update(lbRef, {
          totalPoints: nextTotalPoints,
          lifetimePointsEarned: nextLifetimePoints,
          totalScans: nextScans,
          totalDisposals: currentDisposals,
          co2SavedKg: nextCo2,
          ecoTier: tier,
          updatedAt: serverTimestamp(),
        });
      }
    });

    return { scanId, scanPoints, disposalBonusPoints, co2SavedKg };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `scans/${scanId}`);
  }
}

export async function confirmDisposalAndAwardBonus(
  uid: string,
  scan: Pick<WasteScanRecord, 'id' | 'materialCategory' | 'recyclability' | 'confidenceScore' | 'disposalConfirmed' | 'pointsAwarded'>
): Promise<number> {
  if (scan.disposalConfirmed) return 0;

  const scanRef = doc(db, 'scans', scan.id);
  const userRef = doc(db, 'users', uid);
  const lbRef = doc(db, 'leaderboard', uid);

  const { disposalBonusPoints } = calculateScanRewards(
    scan.materialCategory,
    scan.recyclability,
    scan.confidenceScore
  );

  try {
    await runTransaction(db, async (transaction) => {
      const scanSnap = await transaction.get(scanRef);
      const userSnap = await transaction.get(userRef);
      const lbSnap = await transaction.get(lbRef);

      if (!scanSnap.exists() || !userSnap.exists()) {
        throw new Error('Scan or user record not found.');
      }

      const scanData = scanSnap.data();
      if (scanData.disposalConfirmed === true) {
        return;
      }

      const userData = userSnap.data();
      const nextTotalPoints = Number(userData.totalPoints ?? 0) + disposalBonusPoints;
      const nextLifetimePoints = Number(userData.lifetimePointsEarned ?? 0) + disposalBonusPoints;
      const currentScans = Number(userData.totalScans ?? 0);
      const nextDisposals = Number(userData.totalDisposals ?? 0) + 1;
      const currentCo2 = Number(userData.co2SavedKg ?? 0);
      const { tier } = calculateEcoTierProgress(nextLifetimePoints);
      const longestStreak = Number(userData.longestStreakDays ?? 0);
      const { unlockedIds } = evaluateMilestoneBadges({
        totalScans: currentScans,
        totalDisposals: nextDisposals,
        longestStreakDays: longestStreak,
        earnedBadges: Array.isArray(userData.earnedBadges) ? userData.earnedBadges.map(String) : [],
      });

      transaction.update(scanRef, {
        disposalConfirmed: true,
        pointsAwarded: Number(scanData.pointsAwarded ?? 0) + disposalBonusPoints,
        updatedAt: serverTimestamp(),
      });

      transaction.update(userRef, {
        totalPoints: nextTotalPoints,
        lifetimePointsEarned: nextLifetimePoints,
        totalScans: currentScans,
        totalDisposals: nextDisposals,
        co2SavedKg: currentCo2,
        ecoTier: tier,
        earnedBadges: unlockedIds,
        updatedAt: serverTimestamp(),
      });

      if (lbSnap.exists()) {
        transaction.update(lbRef, {
          totalPoints: nextTotalPoints,
          lifetimePointsEarned: nextLifetimePoints,
          totalScans: currentScans,
          totalDisposals: nextDisposals,
          co2SavedKg: currentCo2,
          ecoTier: tier,
          updatedAt: serverTimestamp(),
        });
      }
    });

    return disposalBonusPoints;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `scans/${scan.id}`);
  }
}

export async function redeemEcoReward(uid: string, reward: RewardItem): Promise<string> {
  const redemptionId = generateId('red');
  const redemptionRef = doc(db, 'redemptions', redemptionId);
  const userRef = doc(db, 'users', uid);
  const lbRef = doc(db, 'leaderboard', uid);

  try {
    await runTransaction(db, async (transaction) => {
      const userSnap = await transaction.get(userRef);
      const lbSnap = await transaction.get(lbRef);

      if (!userSnap.exists()) {
        throw new Error('User profile not found.');
      }

      const currentPoints = Number(userSnap.data().totalPoints ?? 0);
      if (currentPoints < reward.pointsCost) {
        throw new Error(`You need ${reward.pointsCost - currentPoints} more eco-points to claim this reward.`);
      }

      const nextPoints = currentPoints - reward.pointsCost;

      transaction.set(redemptionRef, {
        id: redemptionId,
        userId: uid,
        rewardId: reward.id,
        rewardTitle: reward.title.slice(0, 120),
        pointsCost: reward.pointsCost,
        status: 'claimed',
        createdAt: serverTimestamp(),
      });

      transaction.update(userRef, {
        totalPoints: nextPoints,
        updatedAt: serverTimestamp(),
      });

      if (lbSnap.exists()) {
        transaction.update(lbRef, {
          totalPoints: nextPoints,
          updatedAt: serverTimestamp(),
        });
      }
    });

    return redemptionId;
  } catch (error) {
    if (error instanceof Error && error.message.includes('more eco-points')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `redemptions/${redemptionId}`);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: {
    displayName: string;
    location: string;
    householdSize: number;
    optInLeaderboard: boolean;
  }
): Promise<void> {
  const userRef = doc(db, 'users', uid);
  const lbRef = doc(db, 'leaderboard', uid);

  const cleanName = updates.displayName.trim().slice(0, 80);
  const cleanLocation = updates.location.trim().slice(0, 100);
  const cleanHousehold = Math.min(20, Math.max(1, Math.round(updates.householdSize)));

  try {
    const batch = writeBatch(db);
    batch.update(userRef, {
      displayName: cleanName,
      location: cleanLocation,
      householdSize: cleanHousehold,
      optInLeaderboard: updates.optInLeaderboard,
      updatedAt: serverTimestamp(),
    });
    batch.update(lbRef, {
      displayName: cleanName,
      optInLeaderboard: updates.optInLeaderboard,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function deleteScanRecord(scanId: string): Promise<void> {
  const scanRef = doc(db, 'scans', scanId);
  try {
    await deleteDoc(scanRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `scans/${scanId}`);
  }
}

export function subscribeToUserProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void
): Unsubscribe {
  const userRef = doc(db, 'users', uid);
  return onSnapshot(
    userRef,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data();
      onData({
        uid: String(d.uid),
        displayName: String(d.displayName ?? 'EcoTrack Member'),
        email: String(d.email ?? ''),
        location: typeof d.location === 'string' ? d.location : '',
        householdSize: typeof d.householdSize === 'number' ? d.householdSize : 1,
        optInLeaderboard: Boolean(d.optInLeaderboard ?? true),
        totalPoints: Number(d.totalPoints ?? 0),
        lifetimePointsEarned: Number(d.lifetimePointsEarned ?? 0),
        totalScans: Number(d.totalScans ?? 0),
        totalDisposals: Number(d.totalDisposals ?? 0),
        co2SavedKg: Number(d.co2SavedKg ?? 0),
        ecoTier: d.ecoTier ?? 'Seedling',
        currentStreakDays: Number(d.currentStreakDays ?? 0),
        longestStreakDays: Number(d.longestStreakDays ?? 0),
        lastScanDate: typeof d.lastScanDate === 'string' ? d.lastScanDate : '',
        earnedBadges: Array.isArray(d.earnedBadges) ? d.earnedBadges.map(String) : [],
        createdAt: toDateOrNull(d.createdAt),
        updatedAt: toDateOrNull(d.updatedAt),
      });
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, `users/${uid}`);
    }
  );
}

export function subscribeToUserScans(
  uid: string,
  onData: (scans: WasteScanRecord[]) => void
): Unsubscribe {
  const scansQuery = query(
    collection(db, 'scans'),
    where('userId', '==', uid),
    limit(100)
  );
  return onSnapshot(
    scansQuery,
    (snapshot) => {
      const items: WasteScanRecord[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: String(d.id ?? docSnap.id),
          userId: String(d.userId),
          materialCategory: d.materialCategory,
          identifiedObject: String(d.identifiedObject ?? ''),
          confidenceScore: Number(d.confidenceScore ?? 0),
          explanation: String(d.explanation ?? ''),
          recyclability: d.recyclability,
          disposalMethod: String(d.disposalMethod ?? ''),
          reuseSuggestions: Array.isArray(d.reuseSuggestions) ? d.reuseSuggestions.map(String) : [],
          environmentalTips: Array.isArray(d.environmentalTips) ? d.environmentalTips.map(String) : [],
          disposalConfirmed: Boolean(d.disposalConfirmed),
          pointsAwarded: Number(d.pointsAwarded ?? 0),
          co2SavedKg: Number(d.co2SavedKg ?? 0),
          sourceType: d.sourceType ?? 'upload',
          createdAt: toDateOrNull(d.createdAt),
          updatedAt: toDateOrNull(d.updatedAt),
        };
      });
      items.sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'scans');
    }
  );
}

export function subscribeToLeaderboard(
  onData: (entries: LeaderboardEntry[]) => void
): Unsubscribe {
  const lbQuery = query(
    collection(db, 'leaderboard'),
    where('optInLeaderboard', '==', true),
    limit(50)
  );
  return onSnapshot(
    lbQuery,
    (snapshot) => {
      const entries: LeaderboardEntry[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          uid: String(d.uid ?? docSnap.id),
          displayName: String(d.displayName ?? 'EcoTrack Member'),
          ecoTier: d.ecoTier ?? 'Seedling',
          optInLeaderboard: Boolean(d.optInLeaderboard ?? true),
          totalPoints: Number(d.totalPoints ?? 0),
          lifetimePointsEarned: Number(d.lifetimePointsEarned ?? 0),
          totalScans: Number(d.totalScans ?? 0),
          totalDisposals: Number(d.totalDisposals ?? 0),
          co2SavedKg: Number(d.co2SavedKg ?? 0),
          updatedAt: toDateOrNull(d.updatedAt),
        };
      });
      entries.sort((a, b) => b.lifetimePointsEarned - a.lifetimePointsEarned);
      onData(entries.slice(0, 20));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'leaderboard');
    }
  );
}

export function subscribeToRedemptions(
  uid: string,
  onData: (items: RewardRedemption[]) => void
): Unsubscribe {
  const redQuery = query(
    collection(db, 'redemptions'),
    where('userId', '==', uid),
    limit(50)
  );
  return onSnapshot(
    redQuery,
    (snapshot) => {
      const items: RewardRedemption[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: String(d.id ?? docSnap.id),
          userId: String(d.userId),
          rewardId: String(d.rewardId),
          rewardTitle: String(d.rewardTitle),
          pointsCost: Number(d.pointsCost ?? 0),
          status: 'claimed',
          createdAt: toDateOrNull(d.createdAt),
        };
      });
      items.sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'redemptions');
    }
  );
}
