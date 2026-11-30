import React from 'react';
import { ScanLine, ArrowRight, CheckCircle2, Clock } from 'lucide-react';
import type { AppRoute, LeaderboardEntry, UserProfile, WasteScanRecord } from '../types/waste';
import { calculateEcoTierProgress } from '../utils/ecoLogic';
import { LeaderboardPanel } from './LeaderboardPanel';

interface DashboardOverviewProps {
  profile: UserProfile | null;
  scans: WasteScanRecord[];
  leaderboard: LeaderboardEntry[];
  loadingLeaderboard: boolean;
  onNavigate: (route: AppRoute) => void;
}

export const DashboardOverview: React.FC<DashboardOverviewProps> = ({
  profile,
  scans,
  leaderboard,
  loadingLeaderboard,
  onNavigate,
}) => {
  const tierInfo = calculateEcoTierProgress(profile?.lifetimePointsEarned ?? 0);

  // Aggregate material counts from user's scans
  const categoryCounts = scans.reduce<Record<string, number>>((acc, scan) => {
    acc[scan.materialCategory] = (acc[scan.materialCategory] ?? 0) + 1;
    return acc;
  }, {});

  const sortedCategories = Object.entries(categoryCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);

  const maxCategoryCount = sortedCategories[0]?.[1] ?? 1;
  const recentScans = scans.slice(0, 5);
  const disposalRate =
    profile && profile.totalScans > 0
      ? Math.round((profile.totalDisposals / profile.totalScans) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Welcome & Quick Action Strip */}
      <div className="bg-white border border-[#DCE3DD] rounded-xl p-6 shadow-[0_1px_2px_rgba(17,28,22,0.04)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#15803D]">
            {tierInfo.tier} Tier · {profile?.location ? profile.location : 'EcoTrack Member'}
          </p>
          <h1 className="text-2xl font-bold text-[#111C16] mt-1">
            Welcome back, {profile?.displayName ?? 'Recycler'}
          </h1>
          <p className="text-sm text-[#4A5A50] mt-1">
            {tierInfo.nextTier
              ? `${tierInfo.pointsToNext.toLocaleString()} cumulative points to reach ${tierInfo.nextTier}.`
              : 'You have reached the highest Canopy Architect eco-tier.'}
          </p>
          <p className="text-xs text-[#5D6E64] mt-2 font-mono tabular-nums">
            {profile?.currentStreakDays ?? 0}-day active streak ·{' '}
            <button
              type="button"
              onClick={() => onNavigate('/profile')}
              className="font-sans font-semibold text-[#15803D] hover:underline cursor-pointer"
            >
              {(profile?.earnedBadges ?? []).length} milestone badges in Profile
            </button>
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('/scanner')}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#143D2B] text-white text-sm font-semibold hover:bg-[#1A4D36] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ScanLine className="w-4 h-4" aria-hidden="true" />
          <span>Scan Waste Item</span>
        </button>
      </div>

      {/* 4-Column KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#DCE3DD] rounded-xl p-5 shadow-[0_1px_2px_rgba(17,28,22,0.04)]">
          <p className="text-xs font-medium text-[#5D6E64]">Available Points</p>
          <p className="text-2xl font-bold text-[#143D2B] font-mono tabular-nums mt-1.5">
            {(profile?.totalPoints ?? 0).toLocaleString()}
          </p>
          <p className="text-xs text-[#5D6E64] font-mono tabular-nums mt-1">
            {(profile?.lifetimePointsEarned ?? 0).toLocaleString()} lifetime earned
          </p>
        </div>

        <div className="bg-white border border-[#DCE3DD] rounded-xl p-5 shadow-[0_1px_2px_rgba(17,28,22,0.04)]">
          <p className="text-xs font-medium text-[#5D6E64]">Items Scanned</p>
          <p className="text-2xl font-bold text-[#111C16] font-mono tabular-nums mt-1.5">
            {profile?.totalScans ?? 0}
          </p>
          <p className="text-xs text-[#5D6E64] mt-1">Across 11 material streams</p>
        </div>

        <div className="bg-white border border-[#DCE3DD] rounded-xl p-5 shadow-[0_1px_2px_rgba(17,28,22,0.04)]">
          <p className="text-xs font-medium text-[#5D6E64]">Confirmed Disposals</p>
          <p className="text-2xl font-bold text-[#111C16] font-mono tabular-nums mt-1.5">
            {profile?.totalDisposals ?? 0}
          </p>
          <p className="text-xs text-[#5D6E64] font-mono tabular-nums mt-1">
            {disposalRate}% verification rate
          </p>
        </div>

        <div className="bg-white border border-[#DCE3DD] rounded-xl p-5 shadow-[0_1px_2px_rgba(17,28,22,0.04)]">
          <p className="text-xs font-medium text-[#5D6E64]">Estimated CO2 Diverted</p>
          <p className="text-2xl font-bold text-[#15803D] font-mono tabular-nums mt-1.5">
            {(profile?.co2SavedKg ?? 0).toFixed(1)} kg
          </p>
          <p className="text-xs text-[#5D6E64] mt-1">Verified recovery impact</p>
        </div>
      </div>

      {/* Material Breakdown + Recent Scans */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 bg-white border border-[#DCE3DD] rounded-xl p-6 shadow-[0_1px_2px_rgba(17,28,22,0.04)]">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-base font-semibold text-[#111C16]">Material Breakdown</h2>
              <p className="text-xs text-[#5D6E64]">Top identified waste streams</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/history')}
              className="text-xs font-semibold text-[#15803D] hover:underline cursor-pointer whitespace-nowrap"
            >
              View all
            </button>
          </div>

          {sortedCategories.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-[#111C16]">No material data yet</p>
              <p className="text-xs text-[#5D6E64] mt-1 mb-4">
                Scan your first item to build your material breakdown.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('/scanner')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#EEF4F0] text-[#143D2B] text-xs font-semibold hover:bg-[#DFEBE3] transition-colors cursor-pointer"
              >
                Open Scanner
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <div className="space-y-3.5">
              {sortedCategories.map(([category, count]) => {
                const widthPct = Math.round((count / maxCategoryCount) * 100);
                return (
                  <div key={category}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-[#111C16]">{category}</span>
                      <span className="font-mono tabular-nums text-[#4A5A50]">
                        {count} {count === 1 ? 'scan' : 'scans'}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#EEF2EE] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#15803D] transition-all duration-300"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="lg:col-span-7 bg-white border border-[#DCE3DD] rounded-xl p-6 shadow-[0_1px_2px_rgba(17,28,22,0.04)]">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-[#111C16]">Recent Scans</h2>
              <p className="text-xs text-[#5D6E64]">Latest classifications &amp; disposal confirmations</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/history')}
              className="text-xs font-semibold text-[#15803D] hover:underline cursor-pointer whitespace-nowrap"
            >
              Manage history
            </button>
          </div>

          {recentScans.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-[#111C16]">No scans recorded yet</p>
              <p className="text-xs text-[#5D6E64] mt-1">
                Upload or capture a waste item in the AI Scanner to earn points.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#EEF2EE]">
              {recentScans.map((scan) => (
                <div key={scan.id} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#111C16] truncate">
                      {scan.identifiedObject}
                    </p>
                    <p className="text-xs text-[#5D6E64] mt-0.5">
                      {scan.materialCategory} · {scan.recyclability} ·{' '}
                      <span className="font-mono tabular-nums">{scan.confidenceScore}% confidence</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-xs font-mono tabular-nums font-semibold text-[#143D2B]">
                      +{scan.pointsAwarded} pts
                    </span>
                    {scan.disposalConfirmed ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#15803D]">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Disposed
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700">
                        <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                        Pending
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Community Top Recyclers Leaderboard */}
      <LeaderboardPanel
        entries={leaderboard}
        currentUserId={profile?.uid ?? ''}
        loading={loadingLeaderboard}
      />
    </div>
  );
};
