import React from 'react';
import {
  LayoutDashboard,
  ScanLine,
  History,
  Award,
  UserCircle,
  LogOut,
  Leaf,
} from 'lucide-react';
import type { AppRoute, UserProfile } from '../types/waste';

interface SidebarNavProps {
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  onLogout: () => void;
  profile: UserProfile | null;
}

const NAV_ITEMS: { route: AppRoute; label: string; icon: React.FC<{ className?: string }> }[] = [
  { route: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { route: '/scanner', label: 'AI Scanner', icon: ScanLine },
  { route: '/history', label: 'Scan History', icon: History },
  { route: '/rewards', label: 'Rewards', icon: Award },
  { route: '/profile', label: 'Profile', icon: UserCircle },
];

export const SidebarNav: React.FC<SidebarNavProps> = ({
  currentRoute,
  onNavigate,
  onLogout,
  profile,
}) => {
  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-[#143D2B] text-white min-h-screen justify-between border-r border-[#0E2D1F]">
        <div>
          <div className="px-6 py-5 border-b border-white/10">
            <button
              type="button"
              onClick={() => onNavigate('/dashboard')}
              className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-white whitespace-nowrap cursor-pointer"
            >
              <span className="w-8 h-8 rounded-lg bg-emerald-500 text-[#0B2419] flex items-center justify-center">
                <Leaf className="w-4 h-4" aria-hidden="true" />
              </span>
              EcoTrack AI
            </button>
          </div>

          <nav aria-label="Primary dashboard navigation" className="px-3 py-5 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = currentRoute === item.route;
              return (
                <button
                  key={item.route}
                  type="button"
                  onClick={() => onNavigate(item.route)}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-white/15 text-white'
                      : 'text-white/75 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-white/10 space-y-3">
          {profile && (
            <div className="px-2 py-1">
              <p className="text-xs font-medium text-white truncate">{profile.displayName}</p>
              <p className="text-xs text-emerald-200/80 font-mono tabular-nums mt-0.5">
                {profile.totalPoints.toLocaleString()} pts · {profile.ecoTier}
              </p>
            </div>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-lg text-sm font-medium text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Bottom Navigation (compact <= 64px, well below 15% cap) */}
      <nav
        aria-label="Mobile dashboard navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#DCE3DD] px-2 py-1.5 flex items-center justify-around"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = currentRoute === item.route;
          return (
            <button
              key={item.route}
              type="button"
              onClick={() => onNavigate(item.route)}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium min-h-[44px] cursor-pointer whitespace-nowrap ${
                active ? 'text-[#143D2B] bg-[#EEF4F0]' : 'text-[#5D6E64]'
              }`}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
};
