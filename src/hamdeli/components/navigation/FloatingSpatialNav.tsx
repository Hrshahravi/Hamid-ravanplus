import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BookOpen,
  Calendar,
  Compass,
  Lock,
  MessageCircle,
  Moon,
  Search,
  Shield,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Users,
  Wind,
} from 'lucide-react';
import { faAgeTier, faCount, faVisibility } from '../../fa';
import { countTotalUnread } from '../../domain/rules';
import { MEDITATION_WORLDS, SEED_ARTICLES } from '../../domain/seedData';
import type { AppRoute, MeditationWorldId, MindverseAppState, UserPersona } from '../../domain/types';
import { SpringAnimatedLens } from '../../motion/MotionPrimitives';
import { PWAInstallControl } from '../ds/GlassPrimitives';
import {
  GlassButton,
  GlassCard,
  GlassDrawer,
  GlassInput,
  GlassModal,
  GlassNavigation,
  GlassSurface,
  GlassTooltip,
} from '../ds/LiquidGlass';

const CORE_DESTINATIONS: {
  id: 'universe' | 'connect' | 'clubs' | 'meditate';
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'universe', label: 'جهان', icon: Compass },
  { id: 'connect', label: 'گفت‌وگو', icon: MessageCircle },
  { id: 'clubs', label: 'انجمن‌ها', icon: Users },
  { id: 'meditate', label: 'مراقبه', icon: Wind },
];

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

export const FloatingSpatialNav: React.FC<{
  route: AppRoute;
  state: MindverseAppState;
  currentUser: UserPersona;
  hideMobileDock?: boolean;
  onNavigate: (route: AppRoute) => void;
  onOpenWorld: (worldId: MeditationWorldId) => void;
  onOpenCrisis: () => void;
  onUpdateState: (updater: (prev: MindverseAppState) => MindverseAppState) => void;
}> = ({
  route,
  state,
  currentUser,
  hideMobileDock = false,
  onNavigate,
  onOpenWorld,
  onOpenCrisis,
  onUpdateState,
}) => {
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const unreadMessages = countTotalUnread(state.conversations);
  const pendingRequests =
    (state.incomingFriendRequestIds?.length ?? 0) +
    (state.clubInvites?.length ?? 0) +
    state.conversations.filter((c) => c.isRequest).length;
  const unreadNotifs = (state.notifications ?? []).filter((n) => !n.read).length;

  // Cmd/Ctrl + K global spotlight shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const clubs = state.clubs
      .filter(
        (c) =>
          !q ||
          c.name.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q) ||
          (c.category ?? '').toLowerCase().includes(q)
      )
      .slice(0, 3);
    const articles = SEED_ARTICLES.filter(
      (a) =>
        !q ||
        a.title.toLowerCase().includes(q) ||
        a.domain.toLowerCase().includes(q)
    ).slice(0, 3);
    const worlds = MEDITATION_WORLDS.filter(
      (w) =>
        !q ||
        w.name.toLowerCase().includes(q) ||
        w.subtitle.toLowerCase().includes(q)
    ).slice(0, 3);
    const events = state.events
      .filter(
        (ev) =>
          !q ||
          ev.title.toLowerCase().includes(q) ||
          ev.category.toLowerCase().includes(q)
      )
      .slice(0, 2);
    return { clubs, articles, worlds, events };
  }, [searchQuery, state.clubs, state.events]);

  const activePrimaryRoute =
    route === 'universe' || route === 'connect' || route === 'clubs' || route === 'meditate'
      ? route
      : null;

  return (
    <>
      {/* Floating Spatial Top Navigation */}
      <header className="hamdeli-top-nav sticky top-0 z-40 px-3 sm:px-6 pt-2.5 pb-1.5 pointer-events-none">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          {/* Zone 1: Wordmark */}
          <div className="pointer-events-auto shrink-0">
            <GlassNavigation className="px-3.5 py-1.5">
              <button
                type="button"
                onClick={() => onNavigate('universe')}
                className="inline-flex items-center gap-2.5 text-start whitespace-nowrap shrink-0 cursor-pointer"
              >
                <svg
                  viewBox="0 0 32 32"
                  className="w-6 h-6 shrink-0 text-[#1a5b92] dark:text-[#7cc6ee]"
                  fill="none"
                  aria-hidden="true"
                >
                  <circle cx="16" cy="16" r="12" stroke="currentColor" strokeOpacity="0.38" strokeWidth="1.4" />
                  <ellipse
                    cx="16"
                    cy="16"
                    rx="13"
                    ry="5.5"
                    transform="rotate(-24 16 16)"
                    stroke="currentColor"
                    strokeWidth="1.6"
                  />
                  <circle cx="16" cy="16" r="3" fill="currentColor" />
                </svg>
                <span className="font-display text-xs sm:text-sm font-semibold tracking-[0.16em] whitespace-nowrap">
                  MINDVERSE
                </span>
              </button>
            </GlassNavigation>
          </div>

          {/* Zone 2: Strictly 4 Primary Destinations */}
          <nav
            aria-label="اصلی"
            className="hidden md:flex pointer-events-auto"
          >
            <GlassNavigation className="flex items-center gap-1 p-1">
              {CORE_DESTINATIONS.map((item) => {
                const Icon = item.icon;
                const active = activePrimaryRoute === item.id;
                const count =
                  item.id === 'connect' && unreadMessages + pendingRequests > 0
                    ? unreadMessages + pendingRequests
                    : undefined;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigate(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`relative inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'text-white dark:text-[#030407]'
                        : 'text-[var(--mv-ink-secondary)] hover:text-[var(--mv-ink-primary)]'
                    }`}
                  >
                    {active && (
                      <SpringAnimatedLens
                        layoutId="mv-primary-nav-lens"
                        className="bg-[#1a5b92] dark:bg-[#d6f1ff] shadow-sm"
                      />
                    )}
                    <span className="relative z-10 inline-flex items-center gap-1.5">
                      <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{item.label}</span>
                      {count !== undefined && (
                        <span
                          className={`font-mono-tabular text-[11px] ${
                            active
                              ? 'opacity-85'
                              : 'text-[#1a5b92] dark:text-[#7cc6ee]'
                          }`}
                        >
                          {faCount(count)}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </GlassNavigation>
          </nav>

          {/* Zone 3: Contextual Controls (Search · Notifications · Avatar Profile Hub) */}
          <div className="pointer-events-auto shrink-0">
            <GlassNavigation className="flex items-center gap-1 p-1">
              <GlassTooltip label="جستجو (⌘K)">
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  aria-label="جستجوی سراسری"
                  className="min-h-[38px] min-w-[38px] rounded-full flex items-center justify-center text-[var(--mv-ink-secondary)] hover:text-[var(--mv-ink-primary)] hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
                >
                  <Search className="w-4 h-4" aria-hidden="true" />
                </button>
              </GlassTooltip>

              <GlassTooltip label="اعلان‌ها">
                <button
                  type="button"
                  onClick={() => setNotificationsOpen(true)}
                  aria-label={`اعلان‌ها${unreadNotifs > 0 ? ` (${faCount(unreadNotifs)} خوانده‌نشده)` : ''}`}
                  className="relative min-h-[38px] min-w-[38px] rounded-full flex items-center justify-center text-[var(--mv-ink-secondary)] hover:text-[var(--mv-ink-primary)] hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
                >
                  <Bell className="w-4 h-4" aria-hidden="true" />
                  {unreadNotifs > 0 && (
                    <span className="font-mono-tabular absolute top-1 end-1 text-[10px] font-semibold leading-none text-[#1a5b92] dark:text-[#7cc6ee]">
                      {faCount(unreadNotifs)}
                    </span>
                  )}
                </button>
              </GlassTooltip>

              <GlassTooltip label="پناهگاه شخصی و پروفایل">
                <button
                  type="button"
                  onClick={() => setProfileOpen(true)}
                  aria-label={`پروفایل و تنظیمات ${currentUser.displayName}`}
                  className="min-h-[38px] ps-1 pe-2.5 rounded-full flex items-center gap-2 hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
                >
                  <span
                    className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-semibold text-[#030407] shrink-0"
                    style={{
                      background: `radial-gradient(circle at 30% 30%, #ffffff, ${currentUser.avatarColor})`,
                    }}
                  >
                    {getInitials(currentUser.displayName)}
                  </span>
                  <span className="hidden sm:inline text-xs font-medium max-w-[96px] truncate">
                    {currentUser.displayName.split(' ')[0]}
                  </span>
                </button>
              </GlassTooltip>
            </GlassNavigation>
          </div>
        </div>
      </header>

      {/* Mobile Safe-Area Translucent Bottom Dock (retreats cleanly in Full-Screen Chat / Active Meditate) */}
      {!hideMobileDock && (
        <nav
          aria-label="ناوبری موبایل"
          className="hamdeli-mobile-dock md:hidden fixed bottom-2 inset-x-3 z-40 pb-safe"
        >
          <GlassSurface
            tier="thick"
            interactive={false}
            className="rounded-3xl px-2 py-1"
          >
            <div className="grid grid-cols-4 h-12">
              {CORE_DESTINATIONS.map((item) => {
                const Icon = item.icon;
                const active = activePrimaryRoute === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigate(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px] font-medium transition cursor-pointer ${
                      active
                        ? 'text-[#1a5b92] dark:text-[#d6f1ff]'
                        : 'text-[var(--mv-ink-secondary)]'
                    }`}
                  >
                    {active && (
                      <SpringAnimatedLens
                        layoutId="mv-mobile-nav-lens"
                        className="bg-[#7cc6ee]/20 dark:bg-white/12"
                      />
                    )}
                    <Icon className="relative z-10 w-4 h-4" aria-hidden="true" />
                    <span className="relative z-10 truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </GlassSurface>
        </nav>
      )}

      {/* Spotlight Search GlassModal */}
      <GlassModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        title="جستجوی MINDVERSE"
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-5">
          <div className="relative">
            <Search
              className="w-4 h-4 text-[var(--mv-ink-secondary)] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <GlassInput
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="جستجوی انجمن‌ها، مقاله‌های روان‌شناسی، جهان‌های سه‌بعدی یا رویدادها..."
              aria-label="جستجوی سریع"
              className="ps-10"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4 text-xs">
            <div className="space-y-2">
              <div className="font-semibold text-[var(--mv-ink-secondary)]">
                انجمن‌ها و حلقه‌ها
              </div>
              {searchResults.clubs.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    onNavigate('clubs');
                  }}
                  className="w-full text-start p-2.5 rounded-2xl hover:bg-black/5 dark:hover:bg-white/10 transition flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="font-medium truncate">{c.name}</span>
                  <span className="text-[var(--mv-ink-secondary)] shrink-0">
                    {c.category ?? 'انجمن'}
                  </span>
                </button>
              ))}
            </div>

            <div className="space-y-2">
              <div className="font-semibold text-[var(--mv-ink-secondary)]">
                جهان‌های مراقبهٔ سه‌بعدی
              </div>
              {searchResults.worlds.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    onOpenWorld(w.id);
                  }}
                  className="w-full text-start p-2.5 rounded-2xl hover:bg-black/5 dark:hover:bg-white/10 transition flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="font-medium truncate">{w.name}</span>
                  <span className="text-[#2b7cb8] dark:text-[#7cc6ee] shrink-0">ورود</span>
                </button>
              ))}
            </div>

            <div className="space-y-2">
              <div className="font-semibold text-[var(--mv-ink-secondary)]">
                آکادمی روان‌شناسی
              </div>
              {searchResults.articles.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    onNavigate('learn');
                  }}
                  className="w-full text-start p-2.5 rounded-2xl hover:bg-black/5 dark:hover:bg-white/10 transition flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="font-medium truncate">{a.title}</span>
                  <span className="text-[var(--mv-ink-secondary)] shrink-0">
                    {faCount(a.readMinutes)} دقیقه
                  </span>
                </button>
              ))}
            </div>

            <div className="space-y-2">
              <div className="font-semibold text-[var(--mv-ink-secondary)]">
                رویدادهای پیش‌رو
              </div>
              {searchResults.events.map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    onNavigate('learn');
                  }}
                  className="w-full text-start p-2.5 rounded-2xl hover:bg-black/5 dark:hover:bg-white/10 transition flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="font-medium truncate">{ev.title}</span>
                  <span className="text-[var(--mv-ink-secondary)] shrink-0">
                    {ev.startsAt}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </GlassModal>

      {/* Notifications GlassDrawer */}
      <GlassDrawer
        open={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        title="اعلان‌ها و دعوت‌ها"
      >
        <div className="space-y-4">
          {(state.notifications ?? []).length > 0 && (
            <div className="flex justify-start">
              <button
                type="button"
                onClick={() =>
                  onUpdateState((prev) => ({
                    ...prev,
                    notifications: (prev.notifications ?? []).map((n) => ({ ...n, read: true })),
                  }))
                }
                className="text-xs font-medium text-[#2b7cb8] dark:text-[#7cc6ee] hover:underline cursor-pointer"
              >
                خواندن همه
              </button>
            </div>
          )}

          {(state.notifications ?? []).length === 0 ? (
            <p className="text-sm text-[var(--mv-ink-secondary)] py-6 text-center">
              همه چیز دیده شده. افق آرامی پیش روست.
            </p>
          ) : (
            <div className="space-y-2.5">
              {(state.notifications ?? []).map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    onUpdateState((prev) => ({
                      ...prev,
                      notifications: (prev.notifications ?? []).map((item) =>
                        item.id === n.id ? { ...item, read: true } : item
                      ),
                    }));
                    setNotificationsOpen(false);
                    onNavigate(n.route);
                  }}
                  className={`w-full text-start p-4 rounded-2xl transition cursor-pointer ${
                    n.read
                      ? 'bg-black/[0.03] dark:bg-white/[0.04]'
                      : 'bg-[#7cc6ee]/14 dark:bg-[#7cc6ee]/15'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold">{n.title}</span>
                    <span className="text-[var(--mv-ink-secondary)]">{n.time}</span>
                  </div>
                  <p className="text-xs text-[var(--mv-ink-secondary)] mt-1 leading-relaxed">
                    {n.detail}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      </GlassDrawer>

      {/* Avatar Profile & Personal Sanctuary Drawer */}
      <GlassDrawer
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        title="پناهگاه شخصی"
      >
        <div className="space-y-6">
          <GlassCard tier="thin" holographic className="p-4 flex items-center gap-3.5">
            <div
              className="w-12 h-12 rounded-full flex items-center justify-center text-sm font-semibold text-[#030407] shrink-0"
              style={{
                background: `radial-gradient(circle at 30% 30%, #ffffff, ${currentUser.avatarColor})`,
              }}
            >
              {getInitials(currentUser.displayName)}
            </div>
            <div className="min-w-0">
              <div className="font-semibold text-sm truncate">{currentUser.displayName}</div>
              <div className="text-xs text-[var(--mv-ink-secondary)] truncate">
                <span dir="ltr">@{currentUser.handle}</span> · {faAgeTier(currentUser.ageTier)}
              </div>
              <div className="text-[11px] text-[#248763] dark:text-[#6cc4a1] mt-0.5">
                پروفایل {faVisibility(currentUser.profileVisibility)}
              </div>
            </div>
          </GlassCard>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-[var(--mv-ink-secondary)] px-1">
              فضاهای شخصی و آموزشی
            </div>

            <button
              type="button"
              onClick={() => {
                setProfileOpen(false);
                onNavigate('wellness');
              }}
              className="w-full p-3.5 rounded-2xl bg-black/[0.03] dark:bg-white/[0.05] hover:bg-[#6cc4a1]/15 transition flex items-center justify-between text-start cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <Lock className="w-4 h-4 text-[#248763] dark:text-[#6cc4a1]" aria-hidden="true" />
                <div>
                  <div className="text-sm font-medium">خزانهٔ سلامت خصوصی</div>
                  <div className="text-xs text-[var(--mv-ink-secondary)]">
                    دفترچه‌ها، خواب، خلق‌وخو و گزارش‌های مراقبه
                  </div>
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setProfileOpen(false);
                onNavigate('learn');
              }}
              className="w-full p-3.5 rounded-2xl bg-black/[0.03] dark:bg-white/[0.05] hover:bg-[#7cc6ee]/15 transition flex items-center justify-between text-start cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <BookOpen className="w-4 h-4 text-[#2b7cb8] dark:text-[#7cc6ee]" aria-hidden="true" />
                <div>
                  <div className="text-sm font-medium">آکادمی روان‌شناسی و مراقبت</div>
                  <div className="text-xs text-[var(--mv-ink-secondary)]">
                    ۱۸ حوزه، همراه هوشمند، متخصصان تأییدشده و رویدادها
                  </div>
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setProfileOpen(false);
                onNavigate('learn');
              }}
              className="w-full p-3.5 rounded-2xl bg-black/[0.03] dark:bg-white/[0.05] hover:bg-[#7cc6ee]/15 transition flex items-center justify-between text-start cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <Calendar className="w-4 h-4 text-[#e9b86b]" aria-hidden="true" />
                <div>
                  <div className="text-sm font-medium">رویدادهای جامعه</div>
                  <div className="text-xs text-[var(--mv-ink-secondary)]">
                    {faCount(state.events.filter((e) => e.isRsvped).length)} ثبت‌نام فعال
                  </div>
                </div>
              </div>
            </button>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-[var(--mv-ink-secondary)] px-1">
              آسایش و اداره
            </div>

            <div className="grid grid-cols-2 gap-2">
              <GlassButton
                size="sm"
                variant="secondary"
                onClick={() =>
                  onUpdateState((prev) => ({
                    ...prev,
                    theme: prev.theme === 'dark' ? 'light' : 'dark',
                  }))
                }
                className="justify-start"
              >
                {state.theme === 'dark' ? (
                  <Sun className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                {state.theme === 'dark' ? 'مه روزانه' : 'شب کیهانی'}
              </GlassButton>

              <GlassButton
                size="sm"
                variant={state.calmMode ? 'primary' : 'secondary'}
                onClick={() =>
                  onUpdateState((prev) => ({ ...prev, calmMode: !prev.calmMode }))
                }
                className="justify-start"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                {state.calmMode ? 'آرام: روشن' : 'حالت آرام'}
              </GlassButton>
            </div>

            <button
              type="button"
              onClick={() => {
                setProfileOpen(false);
                onNavigate('settings');
              }}
              className="w-full p-3 rounded-2xl bg-black/[0.03] dark:bg-white/[0.05] hover:bg-black/5 dark:hover:bg-white/10 transition flex items-center gap-3 text-start text-sm cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4 text-[var(--mv-ink-secondary)]" aria-hidden="true" />
              <span>تنظیمات، حریم خصوصی و تغییر شخصیت</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setProfileOpen(false);
                onNavigate('admin');
              }}
              className="w-full p-3 rounded-2xl bg-black/[0.03] dark:bg-white/[0.05] hover:bg-black/5 dark:hover:bg-white/10 transition flex items-center gap-3 text-start text-sm cursor-pointer"
            >
              <Shield className="w-4 h-4 text-[#e9b86b]" aria-hidden="true" />
              <span>کنسول نظارت و ایمنی</span>
            </button>
          </div>

          <div className="pt-2 space-y-2.5">
            <GlassButton
              variant="danger"
              className="w-full justify-center"
              onClick={() => {
                setProfileOpen(false);
                onOpenCrisis();
              }}
            >
              <ShieldAlert className="w-4 h-4" aria-hidden="true" />
              حمایت فوری بحران (988)
            </GlassButton>
            <div className="flex justify-center">
              <PWAInstallControl />
            </div>
          </div>
        </div>
      </GlassDrawer>
    </>
  );
};
