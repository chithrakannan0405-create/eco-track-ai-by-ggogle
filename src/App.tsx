import React, { useEffect, useState } from 'react';
import { getRedirectResult, onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { Loader2, ScanLine } from 'lucide-react';
import { auth } from './services/firebase';
import {
  ensureUserProfileAndLeaderboard,
  subscribeToLeaderboard,
  subscribeToRedemptions,
  subscribeToUserProfile,
  subscribeToUserScans,
} from './services/firestoreService';
import type {
  AppRoute,
  LeaderboardEntry,
  RewardRedemption,
  UserProfile as UserProfileType,
  WasteScanRecord,
} from './types/waste';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthScreen } from './components/AuthScreen';
import { SidebarNav } from './components/SidebarNav';
import { DashboardOverview } from './components/DashboardOverview';
import { WasteScanner } from './components/WasteScanner';
import { ScanHistory } from './components/ScanHistory';
import { RewardsImpact } from './components/RewardsImpact';
import { UserProfile } from './components/UserProfile';

const VALID_ROUTES: AppRoute[] = ['/dashboard', '/scanner', '/history', '/rewards', '/profile'];

function resolveInitialRoute(): { route: AppRoute; attemptedProtected: boolean } {
  const path = window.location.pathname;
  if ((VALID_ROUTES as string[]).includes(path)) {
    return { route: path as AppRoute, attemptedProtected: true };
  }
  return { route: '/dashboard', attemptedProtected: false };
}

const ROUTE_TITLES: Record<AppRoute, string> = {
  '/dashboard': 'Dashboard',
  '/scanner': 'AI Waste Scanner',
  '/history': 'Scan History',
  '/rewards': 'Rewards & Impact',
  '/profile': 'Account Profile',
};

function EcoTrackApp() {
  const initial = resolveInitialRoute();
  const [route, setRoute] = useState<AppRoute>(initial.route);
  const [attemptedProtectedRoute] = useState<boolean>(initial.attemptedProtected);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [profile, setProfile] = useState<UserProfileType | null>(null);
  const [scans, setScans] = useState<WasteScanRecord[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [loadingLeaderboard, setLoadingLeaderboard] = useState(true);
  const [redemptions, setRedemptions] = useState<RewardRedemption[]>([]);

  useEffect(() => {
    const onPopState = () => {
      const next = resolveInitialRoute().route;
      setRoute(next);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = (nextRoute: AppRoute) => {
    setRoute(nextRoute);
    if (window.location.pathname !== nextRoute) {
      window.history.pushState({}, '', nextRoute);
    }
  };

  useEffect(() => {
    void getRedirectResult(auth).catch(() => {
      // Redirect errors are handled if the user remains unauthenticated
    });
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        try {
          await ensureUserProfileAndLeaderboard(firebaseUser);
        } catch (err) {
          console.error('Failed to ensure profile:', err);
        }
      } else {
        setProfile(null);
        setScans([]);
        setLeaderboard([]);
        setRedemptions([]);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!authReady || !user) return;

    setLoadingLeaderboard(true);
    const unsubProfile = subscribeToUserProfile(user.uid, (p) => setProfile(p));
    const unsubScans = subscribeToUserScans(user.uid, (items) => setScans(items));
    const unsubLb = subscribeToLeaderboard((entries) => {
      setLeaderboard(entries);
      setLoadingLeaderboard(false);
    });
    const unsubRedemptions = subscribeToRedemptions(user.uid, (items) => setRedemptions(items));

    return () => {
      unsubProfile();
      unsubScans();
      unsubLb();
      unsubRedemptions();
    };
  }, [authReady, user]);

  const handleLogout = async () => {
    await signOut(auth);
    navigate('/dashboard');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F6F8F6] flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-7 h-7 text-[#143D2B] animate-spin" aria-hidden="true" />
        <p className="text-sm font-medium text-[#4A5A50]">Loading EcoTrack AI...</p>
      </div>
    );
  }

  // Protected route guard: unauthenticated visitors see AuthScreen
  if (!user) {
    const redirectNotice = attemptedProtectedRoute
      ? `Please sign in to access ${ROUTE_TITLES[route]}. Protected EcoTrack AI routes require an authenticated account.`
      : null;
    return <AuthScreen redirectNotice={redirectNotice} />;
  }

  return (
    <div className="min-h-screen bg-[#F6F8F6] text-[#111C16] flex">
      <SidebarNav
        currentRoute={route}
        onNavigate={navigate}
        onLogout={() => void handleLogout()}
        profile={profile}
      />

      <div className="flex-1 min-w-0 flex flex-col pb-20 lg:pb-0">
        {/* Top Header */}
        <header className="bg-white border-b border-[#DCE3DD] px-6 lg:px-8 py-4 flex items-center justify-between gap-6">
          <div className="flex items-center gap-2 text-sm min-w-0">
            <span className="font-semibold text-[#143D2B] whitespace-nowrap">EcoTrack AI</span>
            <span className="text-[#9AA89F]" aria-hidden="true">/</span>
            <span className="font-medium text-[#4A5A50] truncate">{ROUTE_TITLES[route]}</span>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <span className="hidden sm:inline text-xs font-mono tabular-nums font-semibold text-[#143D2B]">
              {(profile?.totalPoints ?? 0).toLocaleString()} pts
            </span>
            {route !== '/scanner' && (
              <button
                type="button"
                onClick={() => navigate('/scanner')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#143D2B] text-white text-xs font-semibold hover:bg-[#1A4D36] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ScanLine className="w-3.5 h-3.5" aria-hidden="true" />
                Scan Waste
              </button>
            )}
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-6 lg:px-8 py-7">
          {route === '/dashboard' && (
            <DashboardOverview
              profile={profile}
              scans={scans}
              leaderboard={leaderboard}
              loadingLeaderboard={loadingLeaderboard}
              onNavigate={navigate}
            />
          )}
          {route === '/scanner' && <WasteScanner userId={user.uid} />}
          {route === '/history' && (
            <ScanHistory userId={user.uid} scans={scans} onNavigate={navigate} />
          )}
          {route === '/rewards' && (
            <RewardsImpact
              profile={profile}
              redemptions={redemptions}
              leaderboard={leaderboard}
              loadingLeaderboard={loadingLeaderboard}
            />
          )}
          {route === '/profile' && (
            <UserProfile profile={profile} onLogout={() => void handleLogout()} />
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <EcoTrackApp />
    </ErrorBoundary>
  );
}
