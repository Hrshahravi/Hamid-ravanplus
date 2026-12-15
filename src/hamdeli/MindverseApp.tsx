/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { ArrivalPortal } from './components/ArrivalPortal';
import { CrisisSanctuaryModal } from './components/ds/GlassPrimitives';
import { FloatingSpatialNav } from './components/navigation/FloatingSpatialNav';
import { faAgeTier } from './fa';
import { loadMindverseState, saveMindverseState } from './domain/storage';
import type { AppRoute, MeditationWorldId, MindverseAppState } from './domain/types';
import { AcademyCareView } from './features/academy/AcademyCareView';
import { SettingsAdminView } from './features/admin/SettingsAdminView';
import { ClubsView } from './features/clubs/ClubsView';
import { ConnectView } from './features/connect/ConnectView';
import { MeditateView } from './features/meditate/MeditateView';
import { UniverseHomeView } from './features/universe/UniverseHomeView';
import { WellnessView } from './features/wellness/WellnessView';
import { SceneTransition } from './motion/MotionPrimitives';

export default function App() {
  const [state, setState] = useState<MindverseAppState>(() => {
    const loaded = loadMindverseState();
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') {
        return { ...loaded, hasCompletedArrival: true };
      }
    }
    return loaded;
  });

  const [route, setRoute] = useState<AppRoute>('universe');
  const [selectedWorldId, setSelectedWorldId] = useState<MeditationWorldId>('aurora');
  const [selectedConvId, setSelectedConvId] = useState<string | null>(null);
  const [activeMeditationSession, setActiveMeditationSession] = useState(false);
  const [crisisOpen, setCrisisOpen] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const updateState = useCallback(
    (updater: (prev: MindverseAppState) => MindverseAppState) => {
      setState((prev) => {
        const next = updater(prev);
        saveMindverseState(next);
        return next;
      });
    },
    []
  );

  useEffect(() => {
    saveMindverseState(state);
    const root = document.documentElement;
    root.classList.toggle('dark', state.theme === 'dark');
    root.classList.toggle('calm-motion', state.calmMode);
  }, [state]);

  // Leaving the module restores the page's own html classes: the reference toggles
  // `dark` and `calm-motion` on <html>, and the rest of RavanPlus keeps its
  // own chrome after the Hamdeli screen is closed.
  useEffect(() => {
    const root = document.documentElement;
    const hadDark = root.classList.contains('dark');
    return () => {
      root.classList.toggle('dark', hadDark);
      root.classList.remove('calm-motion');
    };
  }, []);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const currentUser = useMemo(
    () => state.users.find((u) => u.id === state.currentUserId) ?? state.users[0],
    [state.users, state.currentUserId]
  );

  const handleNavigate = useCallback(
    (nextRoute: AppRoute) => {
      setRoute(nextRoute);
      if (nextRoute !== 'connect') {
        setSelectedConvId(null);
      }
      if (nextRoute !== 'meditate') {
        setActiveMeditationSession(false);
      }
      window.scrollTo({ top: 0, behavior: state.calmMode ? 'auto' : 'smooth' });
    },
    [state.calmMode]
  );

  const handleOpenWorld = useCallback(
    (worldId: MeditationWorldId) => {
      setSelectedWorldId(worldId);
      handleNavigate('meditate');
    },
    [handleNavigate]
  );

  const handleLogMeditation = useCallback(
    (
      worldId: MeditationWorldId,
      worldName: string,
      durationMinutes: number,
      pattern: string
    ) => {
      updateState((prev) => ({
        ...prev,
        wellness: {
          ...prev.wellness,
          meditationLogs: [
            {
              id: `m-${Date.now()}`,
              worldId,
              worldName,
              durationMinutes,
              pattern,
              completedAt: 'همین حالا',
            },
            ...prev.wellness.meditationLogs,
          ],
        },
      }));
    },
    [updateState]
  );

  const handleQuickMoodCheckIn = useCallback(
    (score: number, label: string) => {
      updateState((prev) => ({
        ...prev,
        wellness: {
          ...prev.wellness,
          journals: [
            {
              id: `j-${Date.now()}`,
              type: 'mood',
              moodScore: score,
              text: `ثبت سریع در جهان: این لحظه حس ${label} را دارم.`,
              createdAt: 'همین حالا',
            },
            ...prev.wellness.journals,
          ],
        },
      }));
    },
    [updateState]
  );

  const inFullscreenChat = route === 'connect' && Boolean(selectedConvId);
  const inImmersiveFocus = inFullscreenChat || (route === 'meditate' && activeMeditationSession);

  if (!state.hasCompletedArrival) {
    return (
      <MotionConfig reducedMotion={state.calmMode ? 'always' : 'user'}>
        <ArrivalPortal
          calmMode={state.calmMode}
          onEnter={() =>
            updateState((prev) => ({
              ...prev,
              hasCompletedArrival: true,
            }))
          }
        />
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion={state.calmMode ? 'always' : 'user'}>
      <div
        className="min-h-screen flex flex-col bg-[var(--mv-bg-canvas)] text-[var(--mv-ink-primary)] mv-cosmic-field transition-colors duration-300 antialiased selection:bg-[#7cc6ee]/30 selection:text-[#d6f1ff]"
        data-testid="mindverse-shell"
      >
        {/* Strictly 4-Destination Floating Spatial Navigation + Avatar Sanctuary Hub */}
        <FloatingSpatialNav
          route={route}
          state={state}
          currentUser={currentUser}
          hideMobileDock={inImmersiveFocus}
          onNavigate={handleNavigate}
          onOpenWorld={handleOpenWorld}
          onOpenCrisis={() => setCrisisOpen(true)}
          onUpdateState={updateState}
        />

        {/* Offline Sanctuary Banner */}
        {!isOnline && (
          <div
            role="status"
            className="mx-4 sm:mx-6 mt-1 rounded-2xl bg-amber-500/15 px-4 py-2 text-center text-xs text-amber-800 dark:text-amber-200"
          >
            حالت پناهگاه بدون اینترنت — یادداشت‌های خصوصی، راهنماهای ذخیره‌شده و تمرین‌های تنفس در دسترس‌اند.
          </div>
        )}

        {/* Active Spatial Scene */}
        <main
          className={`flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 ${
            inFullscreenChat || route === 'meditate'
              ? 'py-2 pb-6'
              : 'py-5 md:py-8 pb-24 md:pb-12'
          }`}
        >
          <SceneTransition sceneKey={route} calmMode={state.calmMode}>
            {route === 'universe' && (
              <UniverseHomeView
                state={state}
                currentUser={currentUser}
                onNavigate={handleNavigate}
                onOpenWorld={handleOpenWorld}
                onOpenCrisis={() => setCrisisOpen(true)}
                onQuickMoodCheckIn={handleQuickMoodCheckIn}
              />
            )}

            {route === 'connect' && (
              <ConnectView
                state={state}
                currentUser={currentUser}
                selectedConvId={selectedConvId}
                onSelectConvId={setSelectedConvId}
                onUpdateState={updateState}
                onOpenWorld={handleOpenWorld}
                onNavigateClubs={() => handleNavigate('clubs')}
              />
            )}

            {route === 'clubs' && (
              <ClubsView
                state={state}
                currentUser={currentUser}
                onUpdateState={updateState}
                onEnterMeditation={() => handleNavigate('meditate')}
              />
            )}

            {route === 'meditate' && (
              <MeditateView
                state={state}
                initialWorldId={selectedWorldId}
                onLogSession={handleLogMeditation}
                onActiveSessionChange={setActiveMeditationSession}
              />
            )}

            {route === 'learn' && (
              <AcademyCareView
                state={state}
                currentUser={currentUser}
                onUpdateState={updateState}
                onOpenCrisis={() => setCrisisOpen(true)}
              />
            )}

            {route === 'wellness' && (
              <WellnessView state={state} onUpdateState={updateState} />
            )}

            {route === 'settings' && (
              <SettingsAdminView
                mode="settings"
                state={state}
                currentUser={currentUser}
                onUpdateState={updateState}
              />
            )}

            {route === 'admin' && (
              <SettingsAdminView
                mode="admin"
                state={state}
                currentUser={currentUser}
                onUpdateState={updateState}
              />
            )}
          </SceneTransition>
        </main>

        {/* Quiet Grounded Footer (hidden during full-screen Chat & Meditate) */}
        {!inImmersiveFocus && route !== 'meditate' && (
          <footer className="hidden md:block py-6 px-6 text-xs text-[var(--mv-ink-secondary)]">
            <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-medium text-[var(--mv-ink-primary)]">MINDVERSE</span>
                <span aria-hidden="true">·</span>
                <span>
                  {currentUser.displayName} ({faAgeTier(currentUser.ageTier)})
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-5">
                <button
                  type="button"
                  onClick={() => handleNavigate('learn')}
                  className="hover:text-[var(--mv-ink-primary)] cursor-pointer"
                >
                  آکادمی و متخصصان
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigate('wellness')}
                  className="hover:text-[var(--mv-ink-primary)] cursor-pointer"
                >
                  خزانهٔ سلامت
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigate('settings')}
                  className="hover:text-[var(--mv-ink-primary)] cursor-pointer"
                >
                  تنظیمات
                </button>
                <button
                  type="button"
                  onClick={() => setCrisisOpen(true)}
                  className="text-rose-600 dark:text-rose-300 hover:underline cursor-pointer"
                >
                  حمایت بحران (988)
                </button>
              </div>
            </div>
          </footer>
        )}

        <CrisisSanctuaryModal
          open={crisisOpen}
          onClose={() => setCrisisOpen(false)}
          onStartBreathing={() => handleNavigate('meditate')}
        />
      </div>
    </MotionConfig>
  );
}
