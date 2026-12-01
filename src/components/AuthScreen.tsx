import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  updateProfile,
} from 'firebase/auth';
import { Leaf, ArrowRight, Eye, EyeOff, ShieldCheck, ScanLine, Award, AlertCircle } from 'lucide-react';
import { auth, googleProvider, mapAuthErrorToFriendlyMessage } from '../services/firebase';
import { ensureUserProfileAndLeaderboard } from '../services/firestoreService';
import { validateLoginForm, validateRegisterForm } from '../utils/ecoLogic';

interface AuthScreenProps {
  redirectNotice?: string | null;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ redirectNotice }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [popupBlocked, setPopupBlocked] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const isTopLevelWindow =
    typeof window !== 'undefined' && (() => {
      try {
        return window.self === window.top;
      } catch {
        return false;
      }
    })();

  const switchMode = (nextMode: 'login' | 'register') => {
    setMode(nextMode);
    setError(null);
    setPopupBlocked(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setPopupBlocked(false);

    const validationError =
      mode === 'login'
        ? validateLoginForm(email, password)
        : validateRegisterForm(displayName, email, password, confirmPassword);

    if (validationError) {
      setError(validationError);
      return;
    }

    setIsSubmitting(true);
    try {
      if (mode === 'login') {
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        await ensureUserProfileAndLeaderboard(cred.user);
      } else {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        const cleanName = displayName.trim();
        await updateProfile(cred.user, { displayName: cleanName });
        await ensureUserProfileAndLeaderboard(cred.user, cleanName);
      }
    } catch (err) {
      setError(mapAuthErrorToFriendlyMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setPopupBlocked(false);
    setIsSubmitting(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await ensureUserProfileAndLeaderboard(cred.user);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      if (code === 'auth/popup-blocked') {
        setPopupBlocked(true);
      }
      setError(mapAuthErrorToFriendlyMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleRedirectSignIn = async () => {
    setError(null);
    setPopupBlocked(false);
    setIsSubmitting(true);
    try {
      await signInWithRedirect(auth, googleProvider);
    } catch (err) {
      setError(mapAuthErrorToFriendlyMessage(err));
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8F6] text-[#111C16] flex flex-col">
      {/* Top Bar Contract: 3 zones */}
      <header className="w-full bg-white border-b border-[#DCE3DD] px-6 lg:px-10 py-4 flex items-center justify-between gap-8">
        <a
          href="#top"
          className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-[#143D2B] whitespace-nowrap shrink-0"
        >
          <span className="w-8 h-8 rounded-lg bg-[#143D2B] text-white flex items-center justify-center">
            <Leaf className="w-4 h-4" aria-hidden="true" />
          </span>
          EcoTrack AI
        </a>

        <nav aria-label="Platform capabilities" className="hidden md:flex items-center gap-7 text-sm font-medium text-[#4A5A50]">
          <a href="#features" className="hover:text-[#143D2B] transition-colors whitespace-nowrap shrink-0">
            Vision Scanner
          </a>
          <a href="#materials" className="hover:text-[#143D2B] transition-colors whitespace-nowrap shrink-0">
            11 Materials
          </a>
          <a href="#rewards" className="hover:text-[#143D2B] transition-colors whitespace-nowrap shrink-0">
            Eco Rewards
          </a>
          <a href="#leaderboard" className="hover:text-[#143D2B] transition-colors whitespace-nowrap shrink-0">
            Leaderboard
          </a>
        </nav>

        <button
          type="button"
          onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
          className="px-4 py-2 text-xs font-semibold text-white bg-[#143D2B] rounded-lg hover:bg-[#1A4D36] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {mode === 'login' ? 'Create Account' : 'Sign In'}
        </button>
      </header>

      {/* Main Split Viewport */}
      <main id="top" className="flex-1 max-w-7xl w-full mx-auto px-6 lg:px-10 py-8 lg:py-14 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
        {/* Left Story & Visual Showcase */}
        <section className={`lg:col-span-7 flex flex-col justify-between gap-8 ${redirectNotice ? 'order-2 lg:order-1' : ''}`}>
          <div className="space-y-5">
            <p className="text-xs font-semibold tracking-wide text-[#15803D]">
              Intelligent Waste Classification &amp; Circular Rewards
            </p>
            <h1 className="text-4xl lg:text-5xl font-bold tracking-tight text-[#111C16] leading-[1.12] [text-wrap:balance] max-w-2xl">
              Scan Smart. Recycle Better. Protect Tomorrow.
            </h1>
            <p className="text-base text-[#4A5A50] leading-relaxed max-w-xl">
              Identify 11 waste material streams in seconds with Gemini Vision, follow verified disposal and reuse guidance, and earn cumulative eco-points across every scan and confirmed disposal.
            </p>
          </div>

          <div className="relative rounded-xl overflow-hidden border border-[#DCE3DD] bg-[#E8EFEA] aspect-[16/9]">
            {!heroImgFailed ? (
              <img
                src="/src/assets/images/hero_eco_sorting_1796017884539.jpg"
                alt="Modern EcoTrack AI smart recycling sorting station with forest green and glass material separation"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#143D2B] to-[#235D43] flex items-center justify-center p-8 text-white">
                <div className="text-center space-y-2">
                  <Leaf className="w-10 h-10 mx-auto text-emerald-300" aria-hidden="true" />
                  <p className="font-display text-lg font-semibold">Precision Material Recovery</p>
                </div>
              </div>
            )}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/50 to-transparent p-5 sm:p-6 text-white">
              <p className="text-xs sm:text-sm font-medium text-white drop-shadow-xs">
                Zero guesswork sorting · 11 recognized material streams · Verified disposal rewards
              </p>
            </div>
          </div>

          {/* 3-Column Feature Strip */}
          <div id="features" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white border border-[#DCE3DD] rounded-xl p-4">
              <div className="w-8 h-8 rounded-lg bg-[#EEF4F0] text-[#143D2B] flex items-center justify-center mb-3">
                <ScanLine className="w-4 h-4" aria-hidden="true" />
              </div>
              <h2 className="text-sm font-semibold text-[#111C16] mb-1">Gemini Vision Scan</h2>
              <p className="text-xs text-[#4A5A50] leading-relaxed">
                Live camera or photo upload with honest confidence scoring and disposal instructions.
              </p>
            </div>

            <div id="rewards" className="bg-white border border-[#DCE3DD] rounded-xl p-4">
              <div className="w-8 h-8 rounded-lg bg-[#EEF4F0] text-[#143D2B] flex items-center justify-center mb-3">
                <Award className="w-4 h-4" aria-hidden="true" />
              </div>
              <h2 className="text-sm font-semibold text-[#111C16] mb-1">Points &amp; Eco Tiers</h2>
              <p className="text-xs text-[#4A5A50] leading-relaxed">
                Earn points per scan and confirm disposal to unlock higher tiers and eco-rewards.
              </p>
            </div>

            <div id="leaderboard" className="bg-white border border-[#DCE3DD] rounded-xl p-4">
              <div className="w-8 h-8 rounded-lg bg-[#EEF4F0] text-[#143D2B] flex items-center justify-center mb-3">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              </div>
              <h2 className="text-sm font-semibold text-[#111C16] mb-1">Top Recyclers</h2>
              <p className="text-xs text-[#4A5A50] leading-relaxed">
                Track cumulative impact on the live community leaderboard with opt-in privacy.
              </p>
            </div>
          </div>
        </section>

        {/* Right Auth Card */}
        <section className={`lg:col-span-5 flex flex-col justify-center ${redirectNotice ? 'order-1 lg:order-2' : ''}`}>
          <div className="bg-white border border-[#DCE3DD] rounded-xl p-7 sm:p-8 shadow-[0_1px_3px_rgba(17,28,22,0.06)]">
            {redirectNotice && (
              <div
                role="status"
                className="mb-5 flex items-start gap-2.5 p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs leading-relaxed"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
                <span>{redirectNotice}</span>
              </div>
            )}

            {/* Mode Segmented Control */}
            <div className="grid grid-cols-2 gap-1 p-1 bg-[#EEF2EE] rounded-lg mb-6" role="tablist" aria-label="Authentication mode">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                onClick={() => switchMode('login')}
                className={`py-2 px-3 text-sm font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'login'
                    ? 'bg-white text-[#143D2B] shadow-xs'
                    : 'text-[#4A5A50] hover:text-[#111C16]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'register'}
                onClick={() => switchMode('register')}
                className={`py-2 px-3 text-sm font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'register'
                    ? 'bg-white text-[#143D2B] shadow-xs'
                    : 'text-[#4A5A50] hover:text-[#111C16]'
                }`}
              >
                Create Account
              </button>
            </div>

            <div className="mb-6">
              <h2 className="text-xl font-semibold text-[#111C16]">
                {mode === 'login' ? 'Welcome back to EcoTrack AI' : 'Join EcoTrack AI'}
              </h2>
              <p className="text-sm text-[#4A5A50] mt-1">
                {mode === 'login'
                  ? 'Sign in to access your waste scanner, history, and rewards.'
                  : 'Create your account to start scanning waste and earning eco-points.'}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-5 flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-900 text-xs leading-relaxed"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
                <div className="space-y-2 flex-1">
                  <p>{error}</p>
                  {popupBlocked && isTopLevelWindow && (
                    <button
                      type="button"
                      onClick={handleGoogleRedirectSignIn}
                      disabled={isSubmitting}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white border border-red-300 text-red-900 font-semibold hover:bg-red-100/60 transition-colors cursor-pointer"
                    >
                      Continue with Redirect Sign-In
                    </button>
                  )}
                  {popupBlocked && !isTopLevelWindow && (
                    <p className="text-[11px] text-red-800">
                      Tip: Allow popups for this site in your browser address bar, or open the app in its own browser tab.
                    </p>
                  )}
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label htmlFor="auth-name" className="block text-xs font-semibold text-[#2A3B31] mb-1.5">
                    Full Name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    autoComplete="name"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Maya Lin"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#CBD5CD] bg-white text-[#111C16] placeholder:text-[#7D8C82] focus:outline-none focus:ring-2 focus:ring-[#15803D]/30 focus:border-[#15803D]"
                  />
                </div>
              )}

              <div>
                <label htmlFor="auth-email" className="block text-xs font-semibold text-[#2A3B31] mb-1.5">
                  Email Address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#CBD5CD] bg-white text-[#111C16] placeholder:text-[#7D8C82] focus:outline-none focus:ring-2 focus:ring-[#15803D]/30 focus:border-[#15803D]"
                />
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-xs font-semibold text-[#2A3B31] mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full px-3.5 py-2.5 pr-10 text-sm rounded-lg border border-[#CBD5CD] bg-white text-[#111C16] placeholder:text-[#7D8C82] focus:outline-none focus:ring-2 focus:ring-[#15803D]/30 focus:border-[#15803D]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#5D6E64] hover:text-[#111C16] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {mode === 'register' && (
                <div>
                  <label htmlFor="auth-confirm" className="block text-xs font-semibold text-[#2A3B31] mb-1.5">
                    Confirm Password
                  </label>
                  <input
                    id="auth-confirm"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#CBD5CD] bg-white text-[#111C16] placeholder:text-[#7D8C82] focus:outline-none focus:ring-2 focus:ring-[#15803D]/30 focus:border-[#15803D]"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full mt-2 inline-flex items-center justify-center gap-2 py-2.5 px-5 rounded-lg bg-[#143D2B] text-white text-sm font-semibold hover:bg-[#1A4D36] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <span>
                  {isSubmitting
                    ? mode === 'login'
                      ? 'Signing in...'
                      : 'Creating account...'
                    : mode === 'login'
                      ? 'Sign In to Dashboard'
                      : 'Create Free Account'}
                </span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </form>

            <div className="my-5 flex items-center gap-3">
              <div className="flex-1 h-px bg-[#E2E8E3]" />
              <span className="text-xs text-[#6B7B71]">or</span>
              <div className="flex-1 h-px bg-[#E2E8E3]" />
            </div>

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={isSubmitting}
              className="w-full inline-flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-lg border border-[#CBD5CD] bg-white text-[#111C16] text-sm font-medium hover:bg-[#F6F8F6] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              Continue with Google
            </button>

            <p id="materials" className="mt-5 text-xs text-[#5D6E64] text-center leading-relaxed">
              Classifies Plastic · Paper · Cardboard · Glass · Metal · Organic · E-Waste · Textile · Rubber · Mixed · Other
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#DCE3DD] bg-white px-6 lg:px-10 py-4 text-xs text-[#5D6E64] flex flex-wrap items-center justify-between gap-4">
        <span>EcoTrack AI · Scan Smart. Recycle Better. Protect Tomorrow.</span>
        <span>Protected by Firebase Auth &amp; Server-Side Gemini Vision</span>
      </footer>
    </div>
  );
};
