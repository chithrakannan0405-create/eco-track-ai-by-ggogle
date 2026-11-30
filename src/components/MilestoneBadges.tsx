import React, { useMemo, useState } from 'react';
import {
  Award,
  CalendarCheck,
  CheckCircle2,
  Flame,
  Lock,
  Recycle,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Trophy,
} from 'lucide-react';
import type { MilestoneBadgeStatus, UserProfile } from '../types/waste';
import { evaluateMilestoneBadges } from '../utils/ecoLogic';

interface MilestoneBadgesProps {
  profile: UserProfile | null;
}

const BADGE_ICONS: Record<string, React.FC<{ className?: string }>> = {
  first_scan: ScanLine,
  sorter_10: Recycle,
  recovery_25: Sparkles,
  champion_50: Trophy,
  streak_3: Flame,
  streak_7: CalendarCheck,
  streak_14: ShieldCheck,
  verified_10: Award,
};

export const MilestoneBadges: React.FC<MilestoneBadgesProps> = ({ profile }) => {
  const [filter, setFilter] = useState<'all' | 'unlocked' | 'locked'>('all');

  const { badges, unlockedCount } = useMemo(() => {
    const evaluated = evaluateMilestoneBadges({
      totalScans: profile?.totalScans ?? 0,
      totalDisposals: profile?.totalDisposals ?? 0,
      longestStreakDays: profile?.longestStreakDays ?? 0,
      earnedBadges: profile?.earnedBadges ?? [],
    });
    return {
      badges: evaluated.badges,
      unlockedCount: evaluated.unlockedIds.length,
    };
  }, [profile]);

  const filteredBadges = useMemo(() => {
    if (filter === 'unlocked') return badges.filter((b) => b.unlocked);
    if (filter === 'locked') return badges.filter((b) => !b.unlocked);
    return badges;
  }, [badges, filter]);

  return (
    <section
      aria-labelledby="milestone-badges-heading"
      className="bg-white border border-[#DCE3DD] rounded-xl p-6 sm:p-8 shadow-[0_1px_2px_rgba(17,28,22,0.04)] space-y-6"
    >
      {/* Header & Streak Summary */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#EEF2EE] pb-5">
        <div>
          <h2 id="milestone-badges-heading" className="text-xl font-bold text-[#111C16]">
            Milestone Badges
          </h2>
          <p className="text-xs text-[#5D6E64] mt-0.5">
            Earned automatically as you reach scan milestones, verify disposals, and sustain daily streaks
          </p>
        </div>

        {/* Filter Segmented Control */}
        <div
          className="inline-grid grid-cols-3 gap-1 p-1 bg-[#EEF2EE] rounded-lg shrink-0"
          role="tablist"
          aria-label="Filter milestone badges"
        >
          {(['all', 'unlocked', 'locked'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={filter === tab}
              onClick={() => setFilter(tab)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md capitalize transition-colors cursor-pointer whitespace-nowrap ${
                filter === tab
                  ? 'bg-white text-[#143D2B] shadow-xs'
                  : 'text-[#4A5A50] hover:text-[#111C16]'
              }`}
            >
              {tab === 'all' ? 'All' : tab === 'unlocked' ? 'Earned' : 'In Progress'}
            </button>
          ))}
        </div>
      </div>

      {/* Activity Streak & Unlock Summary Strip */}
      <div className="grid grid-cols-3 gap-4 bg-[#FAFBF9] border border-[#E5EBE6] rounded-xl p-4">
        <div>
          <p className="text-xs text-[#5D6E64]">Badges Earned</p>
          <p className="text-lg font-bold font-mono tabular-nums text-[#143D2B] mt-0.5">
            {unlockedCount} / {badges.length}
          </p>
        </div>
        <div>
          <p className="text-xs text-[#5D6E64]">Current Streak</p>
          <p className="text-lg font-bold font-mono tabular-nums text-[#111C16] mt-0.5">
            {profile?.currentStreakDays ?? 0} {(profile?.currentStreakDays ?? 0) === 1 ? 'day' : 'days'}
          </p>
        </div>
        <div>
          <p className="text-xs text-[#5D6E64]">Longest Streak</p>
          <p className="text-lg font-bold font-mono tabular-nums text-[#15803D] mt-0.5">
            {profile?.longestStreakDays ?? 0} {(profile?.longestStreakDays ?? 0) === 1 ? 'day' : 'days'}
          </p>
        </div>
      </div>

      {/* Badge Grid */}
      {filteredBadges.length === 0 ? (
        <div className="py-10 text-center">
          <p className="text-sm font-medium text-[#111C16]">
            {filter === 'unlocked'
              ? 'No milestone badges earned yet'
              : 'You have unlocked every milestone badge'}
          </p>
          <p className="text-xs text-[#5D6E64] mt-1">
            {filter === 'unlocked'
              ? 'Scan your first waste item in the AI Scanner to unlock the First Scan badge.'
              : 'Keep scanning daily to maintain your sorting streak.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {filteredBadges.map((badge: MilestoneBadgeStatus) => {
            const Icon = BADGE_ICONS[badge.id] ?? Award;
            return (
              <article
                key={badge.id}
                className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                  badge.unlocked
                    ? 'border-[#BBD9C4] bg-[#F4FAF6]'
                    : 'border-[#E5EBE6] bg-white'
                }`}
              >
                <div className="flex items-start gap-3.5">
                  <div
                    className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                      badge.unlocked
                        ? 'bg-[#143D2B] text-white'
                        : 'bg-[#EEF2EE] text-[#6B7B71]'
                    }`}
                  >
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-[#111C16] truncate">
                        {badge.title}
                      </h3>
                      {badge.unlocked ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D] shrink-0">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Earned
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[#6B7B71] shrink-0">
                          <Lock className="w-3 h-3" aria-hidden="true" />
                          Locked
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#4A5A50] mt-1 leading-relaxed">
                      {badge.description}
                    </p>
                  </div>
                </div>

                {/* Progress Bar */}
                <div>
                  <div className="flex items-center justify-between text-[11px] text-[#5D6E64] mb-1">
                    <span>
                      {badge.category === 'scans'
                        ? 'Scan milestone'
                        : badge.category === 'streak'
                          ? 'Daily activity'
                          : 'Disposal milestone'}
                    </span>
                    <span className="font-mono tabular-nums font-medium text-[#111C16]">
                      {badge.progressCurrent} / {badge.target} {badge.unitLabel}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#DCE3DD] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        badge.unlocked ? 'bg-[#15803D]' : 'bg-[#6B8F78]'
                      }`}
                      style={{ width: `${badge.progressPercent}%` }}
                    />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
