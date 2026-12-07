import { Compass, DoorOpen, Languages, Layers, LifeBuoy, Orbit, Users, Wind } from 'lucide-react';
import { EXTRA_STRINGS } from '../i18n/extra';
import { UI_STRINGS } from '../i18n/translations';
import { LocaleCode, ScreenId } from '../types/mindsync';

interface TopNavProps {
  lang: LocaleCode;
  onToggleLang: () => void;
  activeScreen: Exclude<ScreenId, 'storyboard' | 'companion'>;
  onSelectScreen: (screen: Exclude<ScreenId, 'storyboard' | 'companion'>) => void;
  onOpenStoryboard: () => void;
  onOpenUrgent: () => void;
}

export function TopNav({
  lang,
  onToggleLang,
  activeScreen,
  onSelectScreen,
  onOpenStoryboard,
  onOpenUrgent,
}: TopNavProps) {
  const t = UI_STRINGS[lang];
  const ex = EXTRA_STRINGS[lang];

  const navItems: {
    id: Exclude<ScreenId, 'storyboard' | 'companion'>;
    label: string;
    Icon: typeof Wind;
  }[] = [
    { id: 'today', label: t.nav.calmHub, Icon: Wind },
    { id: 'pathways', label: t.nav.pathways, Icon: Compass },
    { id: 'community', label: t.nav.social, Icon: Users },
    { id: 'rooms', label: lang === 'fa' ? 'اتاق‌ها' : 'Rooms', Icon: DoorOpen },
  ];

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#070b14]/75 backdrop-blur-2xl">
        <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6 lg:px-8">
          {/* Zone 1: Brand with icon */}
          <button
            type="button"
            onClick={() => onSelectScreen('today')}
            className="inline-flex items-center gap-2.5 font-display text-base font-semibold tracking-tight text-slate-50 transition-colors hover:text-sky-200 whitespace-nowrap shrink-0"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[conic-gradient(from_140deg,var(--accent-warm),var(--accent-teal),var(--accent-warm))] p-[1.5px]">
              <span className="flex h-full w-full items-center justify-center rounded-full bg-[#071211]">
                <Orbit aria-hidden="true" className="h-4 w-4 text-[var(--accent-warm)]" />
              </span>
            </span>
            <span className="hidden font-display text-[15px] font-semibold tracking-tight sm:inline">
              {t.brandName}
            </span>
          </button>

          {/* Zone 2: Clean single-line tabs with icons */}
          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-3"
          >
            {navItems.map(({ id, label, Icon }) => {
              const active = activeScreen === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectScreen(id)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative inline-flex min-h-[44px] items-center gap-2 px-3.5 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-slate-50 after:absolute after:inset-x-2 after:-bottom-px after:h-[2px] after:rounded-full after:bg-[var(--accent-warm)]'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  <Icon aria-hidden="true" className="h-4 w-4 text-sky-300" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Urgent help + Language Switcher (EN / فارسی) + Storyboard trigger */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenUrgent}
              aria-label={ex.nav.urgentHelp}
              data-testid="urgent-help-button"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-rose-300/40 bg-rose-300/15 px-3 py-2 text-xs font-semibold text-rose-100 transition-all hover:bg-rose-300/25 whitespace-nowrap shrink-0"
            >
              <LifeBuoy aria-hidden="true" className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{ex.nav.urgentHelp}</span>
            </button>

            <button
              type="button"
              onClick={onToggleLang}
              aria-label={t.nav.languageButtonLabel}
              data-testid="language-toggle-button"
              className="liquid-pill inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-sky-200 transition-all hover:bg-white/15 whitespace-nowrap shrink-0"
            >
              <Languages aria-hidden="true" className="h-3.5 w-3.5 text-sky-300" />
              <span>{t.nav.languageShort}</span>
            </button>

            <button
              type="button"
              onClick={onOpenStoryboard}
              aria-label={t.nav.storyboard}
              className="liquid-pill inline-flex min-h-[44px] items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-slate-100 transition-all hover:bg-white/15 whitespace-nowrap shrink-0"
            >
              <Layers aria-hidden="true" className="h-3.5 w-3.5 text-sky-300" />
              {/*
                The label waits for xl: at lg the four tabs, the brand, the urgent
                help and the language switch already fill the row, and showing it
                from 1024px pushed the header 44px past the viewport.
              */}
              <span className="hidden xl:inline">{t.nav.storyboard}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile bottom bar (< 15% mobile viewport height) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-white/10 bg-[#070b14]/90 backdrop-blur-2xl lg:hidden"
      >
        {navItems.map(({ id, label, Icon }) => {
          const active = activeScreen === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectScreen(id)}
              aria-current={active ? 'page' : undefined}
              className={`flex min-h-[52px] flex-col items-center justify-center gap-1 px-1 text-xs font-medium transition-colors ${
                active ? 'text-sky-300' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon aria-hidden="true" className="h-4 w-4" />
              <span className="truncate max-w-full">{label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={onOpenStoryboard}
          className="flex min-h-[52px] flex-col items-center justify-center gap-1 px-1 text-xs font-medium text-slate-300 hover:text-sky-200"
        >
          <Layers aria-hidden="true" className="h-4 w-4" />
          <span className="truncate max-w-full">{t.nav.journeyMobile}</span>
        </button>
      </nav>
    </>
  );
}
