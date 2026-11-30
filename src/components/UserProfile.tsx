import React, { useEffect, useState } from 'react';
import { sendEmailVerification } from 'firebase/auth';
import { CheckCircle2, LogOut, Save, Mail, AlertCircle } from 'lucide-react';
import { auth } from '../services/firebase';
import { updateUserProfile } from '../services/firestoreService';
import type { UserProfile as UserProfileType } from '../types/waste';
import { MilestoneBadges } from './MilestoneBadges';

interface UserProfileProps {
  profile: UserProfileType | null;
  onLogout: () => void;
}

export const UserProfile: React.FC<UserProfileProps> = ({ profile, onLogout }) => {
  const [displayName, setDisplayName] = useState(profile?.displayName ?? '');
  const [location, setLocation] = useState(profile?.location ?? '');
  const [householdSize, setHouseholdSize] = useState(profile?.householdSize ?? 1);
  const [optInLeaderboard, setOptInLeaderboard] = useState(profile?.optInLeaderboard ?? true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [verificationSent, setVerificationSent] = useState(false);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName);
      setLocation(profile.location ?? '');
      setHouseholdSize(profile.householdSize ?? 1);
      setOptInLeaderboard(profile.optInLeaderboard);
    }
  }, [profile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setError(null);
    setSaveMessage(null);

    if (displayName.trim().length < 2) {
      setError('Display name must be at least 2 characters long.');
      return;
    }

    setIsSaving(true);
    try {
      await updateUserProfile(profile.uid, {
        displayName,
        location,
        householdSize,
        optInLeaderboard,
      });
      setSaveMessage('Profile preferences saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile changes.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSendVerification = async () => {
    if (!auth.currentUser) return;
    setError(null);
    try {
      await sendEmailVerification(auth.currentUser);
      setVerificationSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send verification email right now.');
    }
  };

  const currentUser = auth.currentUser;
  const emailVerified = currentUser?.emailVerified ?? false;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <section className="lg:col-span-5 bg-white border border-[#DCE3DD] rounded-xl p-6 sm:p-8 shadow-[0_1px_2px_rgba(17,28,22,0.04)] space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#EEF2EE] pb-5">
          <div>
            <h1 className="text-xl font-bold text-[#111C16]">Account Profile</h1>
            <p className="text-xs text-[#5D6E64] mt-0.5">
              Manage your recycler identity, municipal context, and leaderboard visibility
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#CBD5CD] text-xs font-semibold text-[#111C16] hover:bg-[#F6F8F6] cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            Sign Out
          </button>
        </div>

        {/* Account Email & Verification */}
        <div className="bg-[#FAFBF9] border border-[#E5EBE6] rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#5D6E64]">Signed-in Email</p>
            <p className="text-sm font-semibold text-[#111C16] mt-0.5">
              {profile?.email ?? currentUser?.email}
            </p>
          </div>
          {emailVerified ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15803D]">
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              Email Verified
            </span>
          ) : verificationSent ? (
            <span className="text-xs font-medium text-[#15803D]">
              Verification email sent
            </span>
          ) : (
            <button
              type="button"
              onClick={() => void handleSendVerification()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#CBD5CD] text-xs font-semibold text-[#143D2B] hover:bg-[#EEF4F0] cursor-pointer whitespace-nowrap"
            >
              <Mail className="w-3.5 h-3.5" aria-hidden="true" />
              Send Verification Email
            </button>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-900 text-xs"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {saveMessage && (
          <div
            role="status"
            className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#EEF6F0] border border-[#C6DFCD] text-[#143D2B] text-xs"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#15803D]" aria-hidden="true" />
            <span>{saveMessage}</span>
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label htmlFor="profile-name" className="block text-xs font-semibold text-[#2A3B31] mb-1.5">
              Display Name (shown on Leaderboard)
            </label>
            <input
              id="profile-name"
              type="text"
              maxLength={80}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#CBD5CD] bg-white text-[#111C16] focus:outline-none focus:ring-2 focus:ring-[#15803D]/30 focus:border-[#15803D]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="profile-location" className="block text-xs font-semibold text-[#2A3B31] mb-1.5">
                City / Municipality (Optional)
              </label>
              <input
                id="profile-location"
                type="text"
                maxLength={100}
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Seattle, WA"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#CBD5CD] bg-white text-[#111C16] placeholder:text-[#7D8C82] focus:outline-none focus:ring-2 focus:ring-[#15803D]/30 focus:border-[#15803D]"
              />
            </div>

            <div>
              <label htmlFor="profile-household" className="block text-xs font-semibold text-[#2A3B31] mb-1.5">
                Household Size
              </label>
              <input
                id="profile-household"
                type="number"
                min={1}
                max={20}
                value={householdSize}
                onChange={(e) => setHouseholdSize(Number(e.target.value) || 1)}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-lg border border-[#CBD5CD] bg-white text-[#111C16] focus:outline-none focus:ring-2 focus:ring-[#15803D]/30 focus:border-[#15803D]"
              />
            </div>
          </div>

          <div className="pt-2">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={optInLeaderboard}
                onChange={(e) => setOptInLeaderboard(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-[#CBD5CD] text-[#143D2B] focus:ring-[#15803D]"
              />
              <span>
                <span className="block text-sm font-medium text-[#111C16]">
                  Appear on Community Leaderboard
                </span>
                <span className="block text-xs text-[#5D6E64] mt-0.5">
                  Shares only your display name, eco-tier, and cumulative points. Your email address is never shared publicly.
                </span>
              </span>
            </label>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#143D2B] text-white text-sm font-semibold hover:bg-[#1A4D36] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" aria-hidden="true" />
              {isSaving ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>
      </section>

      <div className="lg:col-span-7">
        <MilestoneBadges profile={profile} />
      </div>
    </div>
  );
};
