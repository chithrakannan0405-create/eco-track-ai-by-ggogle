import React from 'react';
import { Trophy, Users } from 'lucide-react';
import type { LeaderboardEntry } from '../types/waste';

interface LeaderboardPanelProps {
  entries: LeaderboardEntry[];
  currentUserId: string;
  loading?: boolean;
}

export const LeaderboardPanel: React.FC<LeaderboardPanelProps> = ({
  entries,
  currentUserId,
  loading = false,
}) => {
  return (
    <section
      aria-labelledby="leaderboard-heading"
      className="bg-white border border-[#DCE3DD] rounded-xl shadow-[0_1px_2px_rgba(17,28,22,0.04)] overflow-hidden"
    >
      <div className="px-6 py-4 border-b border-[#DCE3DD] flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-lg bg-[#EEF4F0] text-[#143D2B] flex items-center justify-center shrink-0">
            <Trophy className="w-4 h-4" aria-hidden="true" />
          </span>
          <div>
            <h2 id="leaderboard-heading" className="text-base font-semibold text-[#111C16]">
              Top Recyclers Leaderboard
            </h2>
            <p className="text-xs text-[#5D6E64]">
              Ranked by cumulative lifetime eco-points earned
            </p>
          </div>
        </div>
        <span className="text-xs text-[#5D6E64] font-mono tabular-nums whitespace-nowrap">
          {entries.length} {entries.length === 1 ? 'recycler' : 'recyclers'}
        </span>
      </div>

      {loading ? (
        <div className="p-6 space-y-3" aria-busy="true">
          {[1, 2, 3].map((row) => (
            <div key={row} className="h-11 rounded-lg bg-[#EEF2EE] animate-pulse" />
          ))}
        </div>
      ) : entries.length === 0 ? (
        <div className="p-8 text-center">
          <Users className="w-8 h-8 mx-auto text-[#7D8C82] mb-2.5" aria-hidden="true" />
          <p className="text-sm font-medium text-[#111C16]">No public recyclers listed yet</p>
          <p className="text-xs text-[#5D6E64] mt-1 max-w-sm mx-auto">
            Complete your first waste scan or enable leaderboard visibility in your profile to appear here.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E5EBE6] text-xs font-semibold text-[#5D6E64] bg-[#FAFBF9]">
                <th scope="col" className="py-3 pl-6 pr-3 w-14">Rank</th>
                <th scope="col" className="py-3 px-3">Recycler</th>
                <th scope="col" className="py-3 px-3">Eco Tier</th>
                <th scope="col" className="py-3 px-3 text-right">Disposals</th>
                <th scope="col" className="py-3 px-3 text-right">CO2 Saved</th>
                <th scope="col" className="py-3 pl-3 pr-6 text-right">Points</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2EE] text-sm">
              {entries.map((entry, idx) => {
                const rank = idx + 1;
                const isMe = entry.uid === currentUserId;
                return (
                  <tr
                    key={entry.uid}
                    className={isMe ? 'bg-[#EEF6F0]' : 'hover:bg-[#FAFBF9] transition-colors'}
                  >
                    <td className="py-3 pl-6 pr-3 font-mono tabular-nums font-semibold text-[#143D2B]">
                      #{rank}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-[#111C16] truncate max-w-[160px]">
                          {entry.displayName}
                        </span>
                        {isMe && (
                          <span className="text-xs font-semibold text-[#15803D]">
                            (You)
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-xs text-[#4A5A50] whitespace-nowrap">
                      {entry.ecoTier}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#4A5A50]">
                      {entry.totalDisposals}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#4A5A50]">
                      {entry.co2SavedKg.toFixed(1)} kg
                    </td>
                    <td className="py-3 pl-3 pr-6 text-right font-mono tabular-nums font-semibold text-[#143D2B]">
                      {entry.lifetimePointsEarned.toLocaleString()}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
