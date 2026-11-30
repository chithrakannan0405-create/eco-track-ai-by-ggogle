import React, { useState } from 'react';
import { Award, CheckCircle2, Sprout, AlertCircle } from 'lucide-react';
import type { LeaderboardEntry, RewardItem, RewardRedemption, UserProfile } from '../types/waste';
import {
  calculateEcoTierProgress,
  REWARDS_CATALOG,
  TIER_THRESHOLDS,
} from '../utils/ecoLogic';
import { redeemEcoReward } from '../services/firestoreService';
import { LeaderboardPanel } from './LeaderboardPanel';

interface RewardsImpactProps {
  profile: UserProfile | null;
  redemptions: RewardRedemption[];
  leaderboard: LeaderboardEntry[];
  loadingLeaderboard: boolean;
}

export const RewardsImpact: React.FC<RewardsImpactProps> = ({
  profile,
  redemptions,
  leaderboard,
  loadingLeaderboard,
}) => {
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );
  const [saplingImgFailed, setSaplingImgFailed] = useState(false);

  const lifetimePoints = profile?.lifetimePointsEarned ?? 0;
  const availablePoints = profile?.totalPoints ?? 0;
  const tierInfo = calculateEcoTierProgress(lifetimePoints);

  const handleClaim = async (reward: RewardItem) => {
    if (!profile) return;
    setFeedback(null);
    setClaimingId(reward.id);
    try {
      await redeemEcoReward(profile.uid, reward);
      setFeedback({
        type: 'success',
        message: `Claimed "${reward.title}" for ${reward.pointsCost} eco-points.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to redeem this reward right now.',
      });
    } finally {
      setClaimingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Eco Tier Hero Banner */}
      <section className="bg-white border border-[#DCE3DD] rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(17,28,22,0.04)] grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-8 p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div>
            <p className="text-xs font-semibold text-[#15803D]">
              Cumulative Eco-Rewards &amp; Tier Progression
            </p>
            <h1 className="text-2xl font-bold text-[#111C16] mt-1">
              {tierInfo.tier} Tier
            </h1>
            <p className="text-sm text-[#4A5A50] mt-1 max-w-xl">
              Earn points on every valid AI waste scan and confirm safe disposal to unlock bonus points, climb the community leaderboard, and redeem real-world sustainability rewards.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-4 border-t border-[#EEF2EE]">
            <div>
              <p className="text-xs text-[#5D6E64]">Spendable Balance</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#143D2B] mt-0.5">
                {availablePoints.toLocaleString()} pts
              </p>
            </div>
            <div>
              <p className="text-xs text-[#5D6E64]">Cumulative Lifetime</p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#111C16] mt-0.5">
                {lifetimePoints.toLocaleString()} pts
              </p>
            </div>
            <div>
              <p className="text-xs text-[#5D6E64]">Next Tier</p>
              <p className="text-sm font-semibold text-[#111C16] mt-1.5">
                {tierInfo.nextTier
                  ? `${tierInfo.nextTier} (${tierInfo.pointsToNext.toLocaleString()} pts away)`
                  : 'Maximum Tier Reached'}
              </p>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs text-[#4A5A50] mb-1.5">
              <span>Tier Progress</span>
              <span className="font-mono tabular-nums font-semibold">{tierInfo.progressPercent}%</span>
            </div>
            <div className="h-2.5 rounded-full bg-[#EEF2EE] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#15803D] transition-all duration-300"
                style={{ width: `${tierInfo.progressPercent}%` }}
              />
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 bg-[#EEF4F0] min-h-[220px]">
          {!saplingImgFailed ? (
            <img
              src="/src/assets/images/rewards_eco_sapling_1796017885284.jpg"
              alt="Young green sapling in a recycled ceramic planter representing EcoTrack AI environmental rewards"
              referrerPolicy="no-referrer"
              onError={() => setSaplingImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center p-8 text-[#143D2B]">
              <Sprout className="w-12 h-12" aria-hidden="true" />
            </div>
          )}
        </div>
      </section>

      {/* Tier Roadmap */}
      <section className="bg-white border border-[#DCE3DD] rounded-xl p-6 shadow-[0_1px_2px_rgba(17,28,22,0.04)]">
        <h2 className="text-base font-semibold text-[#111C16] mb-4">Eco-Tier Milestones</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {TIER_THRESHOLDS.map((item) => {
            const unlocked = lifetimePoints >= item.minPoints;
            const current = tierInfo.tier === item.tier;
            return (
              <div
                key={item.tier}
                className={`rounded-lg border p-3.5 ${
                  current
                    ? 'border-[#15803D] bg-[#EEF6F0]'
                    : unlocked
                      ? 'border-[#DCE3DD] bg-[#FAFBF9]'
                      : 'border-[#E5EBE6] bg-white opacity-75'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#111C16]">{item.tier}</span>
                  <span className="text-xs font-mono tabular-nums text-[#143D2B]">
                    {item.minPoints}+ pts
                  </span>
                </div>
                <p className="text-xs text-[#5D6E64] mt-1 leading-relaxed">{item.summary}</p>
              </div>
            );
          })}
        </div>
      </section>

      {feedback && (
        <div
          role="status"
          className={`flex items-start gap-2.5 p-4 rounded-xl border text-sm ${
            feedback.type === 'success'
              ? 'bg-[#EEF6F0] border-[#C6DFCD] text-[#143D2B]'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#15803D]" aria-hidden="true" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Redeemable Catalog & Claim History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-8 bg-white border border-[#DCE3DD] rounded-xl p-6 shadow-[0_1px_2px_rgba(17,28,22,0.04)]">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-[#111C16]">Redeem Eco-Rewards</h2>
            <p className="text-xs text-[#5D6E64]">
              Convert your earned eco-points into verified environmental actions
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {REWARDS_CATALOG.map((reward) => {
              const affordable = availablePoints >= reward.pointsCost;
              const claiming = claimingId === reward.id;
              return (
                <div
                  key={reward.id}
                  className="border border-[#DCE3DD] rounded-xl p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <p className="text-xs text-[#5D6E64]">
                      {reward.category} · {reward.partner}
                    </p>
                    <h3 className="text-base font-semibold text-[#111C16] mt-1">
                      {reward.title}
                    </h3>
                    <p className="text-xs text-[#4A5A50] mt-1.5 leading-relaxed">
                      {reward.description}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-[#EEF2EE] flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold font-mono tabular-nums text-[#143D2B]">
                        {reward.pointsCost} pts
                      </p>
                      <p className="text-[11px] text-[#5D6E64]">{reward.impactLabel}</p>
                    </div>
                    <button
                      type="button"
                      disabled={!affordable || claiming}
                      onClick={() => void handleClaim(reward)}
                      className="px-3.5 py-2 rounded-lg bg-[#143D2B] text-white text-xs font-semibold hover:bg-[#1A4D36] disabled:opacity-45 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {claiming ? 'Claiming...' : affordable ? 'Claim Reward' : 'Need More Pts'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-4 bg-white border border-[#DCE3DD] rounded-xl p-6 shadow-[0_1px_2px_rgba(17,28,22,0.04)]">
          <div className="flex items-center gap-2 mb-4">
            <Award className="w-4 h-4 text-[#143D2B]" aria-hidden="true" />
            <h2 className="text-base font-semibold text-[#111C16]">Claimed Rewards</h2>
          </div>

          {redemptions.length === 0 ? (
            <p className="text-xs text-[#5D6E64] py-8 text-center leading-relaxed">
              No rewards claimed yet. Earn points by scanning and confirming disposals to redeem your first reward.
            </p>
          ) : (
            <ul className="divide-y divide-[#EEF2EE]">
              {redemptions.map((item) => (
                <li key={item.id} className="py-3 flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-[#111C16]">{item.rewardTitle}</p>
                    <p className="text-xs text-[#5D6E64] mt-0.5">
                      {item.createdAt ? item.createdAt.toLocaleDateString() : 'Just now'} · Claimed
                    </p>
                  </div>
                  <span className="text-xs font-mono tabular-nums font-semibold text-[#143D2B] shrink-0">
                    -{item.pointsCost} pts
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Leaderboard on Rewards Page as well */}
      <LeaderboardPanel
        entries={leaderboard}
        currentUserId={profile?.uid ?? ''}
        loading={loadingLeaderboard}
      />
    </div>
  );
};
