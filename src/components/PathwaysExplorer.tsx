import {
  Activity,
  BatteryCharging,
  CalendarPlus,
  CheckCircle2,
  CloudRain,
  Compass,
  Heart,
  HeartHandshake,
  LayoutGrid,
  ListChecks,
  MessageCircleHeart,
  Moon,
  RefreshCw,
  RotateCcw,
  Search,
  Shield,
  Sparkles,
  Sun,
  Users,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { CLINICAL_PATHWAYS } from '../data/platformsData';
import { EXTRA_STRINGS } from '../i18n/extra';
import { localizePathway, UI_STRINGS } from '../i18n/translations';
import { ClinicalPathway, LocaleCode, PathwayCategoryGroup } from '../types/mindsync';
import { filterPathways } from '../utils/companionEngine';
import { CareLevels, ClinicalSupportCard, SupportDistinction } from './ProfessionalSupport';
import { PreSessionMatcher } from './PreSessionMatcher';
import { TherapistDirectory } from './TherapistDirectory';

interface PathwaysExplorerProps {
  lang: LocaleCode;
  selectedPathwayId: string;
  onSelectPathway: (id: string) => void;
  onQuickRelief: (pathway: ClinicalPathway) => void;
  onStartWithCompanion: (pathway: ClinicalPathway) => void;
  onSchedulePathwayPractice: (pathway: ClinicalPathway) => void;
}

const CATEGORY_TABS: {
  id: PathwayCategoryGroup;
  Icon: typeof LayoutGrid;
}[] = [
  { id: 'all', Icon: LayoutGrid },
  { id: 'emotional', Icon: Heart },
  { id: 'nervous-system', Icon: Activity },
  { id: 'cognitive-sleep', Icon: Moon },
  { id: 'connection-identity', Icon: Users },
];

const PATHWAY_ICONS: Record<string, typeof Wind> = {
  'mood-disorders': Heart,
  'anxiety-panic': Wind,
  'trauma-ptsd': Shield,
  'stress-burnout': BatteryCharging,
  'sleep-disorders': Moon,
  'ocd-intrusive': RefreshCw,
  'relationships-attachment': HeartHandshake,
  'grief-loss': CloudRain,
  'self-esteem': Sun,
  'neurodivergence-adhd': Zap,
  'behavioral-habits': Compass,
};

export function PathwaysExplorer({
  lang,
  selectedPathwayId,
  onSelectPathway,
  onQuickRelief,
  onStartWithCompanion,
  onSchedulePathwayPractice,
}: PathwaysExplorerProps) {
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<PathwayCategoryGroup>('all');
  const [showSteps, setShowSteps] = useState(true);
  const [scheduledConfirmId, setScheduledConfirmId] = useState<string | null>(null);

  const t = UI_STRINGS[lang].pathways;

  const filtered = useMemo(
    () => filterPathways(CLINICAL_PATHWAYS, query, group).map((p) => localizePathway(p, lang)),
    [query, group, lang],
  );

  const activePathway = useMemo(() => {
    const raw =
      filtered.find((p) => p.id === selectedPathwayId) ??
      filtered[0] ??
      CLINICAL_PATHWAYS.find((p) => p.id === selectedPathwayId) ??
      CLINICAL_PATHWAYS[0];
    return localizePathway(raw, lang);
  }, [filtered, selectedPathwayId, lang]);

  const ActiveIcon = PATHWAY_ICONS[activePathway.id] ?? Compass;

  return (
    <div className="space-y-6">
      <SupportDistinction lang={lang} />
      <PreSessionMatcher lang={lang} />
      {/* Specialized support: the clinic's own therapists, with the real
          names, degrees and specialities read from its public page. */}
      <TherapistDirectory lang={lang} />

      {/* Compact Search & Filter Bar */}
      <section className="spatial-glass rounded-3xl p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-xs font-medium text-sky-200/85">{t.eyebrow}</p>
            <h1 className="font-display text-2xl font-semibold text-slate-50">{t.heading}</h1>
          </div>

          <div className="w-full lg:w-80">
            <label htmlFor="pathway-search-input" className="sr-only">
              {t.searchLabel}
            </label>
            <div className="relative flex items-center">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute start-3.5 h-4 w-4 text-slate-400"
              />
              <input
                id="pathway-search-input"
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.searchPlaceholder}
                className="h-11 w-full rounded-2xl border border-white/15 bg-white/5 ps-10 pe-9 text-sm text-slate-100 placeholder:text-slate-400 focus:border-sky-300/60 focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  aria-label={t.clearSearch}
                  onClick={() => setQuery('')}
                  className="absolute end-2.5 rounded-lg p-1 text-slate-300 hover:bg-white/10"
                >
                  <X aria-hidden="true" className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        <div
          role="group"
          aria-label={lang === 'fa' ? 'دسته‌بندی مسیرها' : 'Category filters'}
          className="mt-4 flex flex-wrap gap-2 border-t border-white/10 pt-4"
        >
          {CATEGORY_TABS.map(({ id, Icon }) => {
            const active = group === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                onClick={() => setGroup(id)}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
                  active
                    ? 'bg-sky-200 text-slate-950'
                    : 'liquid-pill text-slate-200 hover:bg-white/15'
                }`}
              >
                <Icon aria-hidden="true" className="h-3.5 w-3.5" />
                <span>{t.groups[id]}</span>
              </button>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Visual Category Tiles */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-7" data-testid="pathways-list">
          {filtered.length === 0 ? (
            <div className="spatial-glass col-span-full rounded-3xl p-8 text-center">
              <p className="font-display text-base font-semibold text-slate-100">{t.noMatch}</p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setGroup('all');
                }}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-sky-200 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-100"
              >
                <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
                <span>{t.showAllTiles}</span>
              </button>
            </div>
          ) : (
            filtered.map((pathway) => {
              const selected = activePathway?.id === pathway.id;
              const TileIcon = PATHWAY_ICONS[pathway.id] ?? Compass;
              return (
                <button
                  key={pathway.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onSelectPathway(pathway.id)}
                  className={`spatial-glass flex flex-col justify-between gap-3 rounded-2xl p-4 text-start transition-all ${
                    selected
                      ? 'border-sky-300/70 bg-sky-300/[0.12]'
                      : 'hover:border-white/25 hover:bg-white/[0.06]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="liquid-pill flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sky-300">
                      <TileIcon aria-hidden="true" className="h-5 w-5" />
                    </span>
                    <span className="text-[11px] text-slate-400">{pathway.readTime}</span>
                  </div>
                  <div>
                    <h2 className="font-display text-sm font-semibold text-slate-50">
                      {pathway.title}
                    </h2>
                    <p className="mt-1 text-xs text-slate-400">
                      {pathway.groupLabel} · {pathway.modality}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Calm Action Card */}
        {activePathway && (
          <aside
            aria-labelledby="active-pathway-title"
            className="spatial-glass sticky top-24 space-y-5 rounded-3xl p-6 lg:col-span-5"
            data-testid="pathway-detail-panel"
          >
            <div className="flex items-start gap-3 border-b border-white/10 pb-4">
              <span className="liquid-pill flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-sky-300">
                <ActiveIcon aria-hidden="true" className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs text-sky-200/90">
                  {activePathway.groupLabel} · {activePathway.modality}
                </p>
                <h2
                  id="active-pathway-title"
                  className="font-display text-lg font-semibold text-slate-50"
                >
                  {activePathway.title}
                </h2>
              </div>
            </div>

            <div className="rounded-2xl border border-sky-300/25 bg-sky-300/[0.05] p-4">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-200">
                <Sparkles aria-hidden="true" className="h-3.5 w-3.5" />
                {EXTRA_STRINGS[lang].support.wellnessBadge}
              </p>
              <p className="mt-1 text-xs font-semibold text-sky-200/80">{t.quickReliefLabel}</p>
              <p className="mt-1 text-sm leading-relaxed text-slate-100">
                {activePathway.immediateReset}
              </p>
            </div>

            {showSteps && (
              <ol className="space-y-2 border-t border-white/10 pt-4">
                {activePathway.selfGuidedSteps.map((step, idx) => (
                  <li key={step} className="flex items-start gap-2.5 text-xs leading-relaxed text-slate-300">
                    <span className="font-mono font-semibold text-sky-300 tabular-nums">
                      0{idx + 1}.
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            )}

            {/* 4 One-Tap Action Buttons (every button with icon) */}
            <div className="grid grid-cols-2 gap-2.5 border-t border-white/10 pt-4">
              <button
                type="button"
                onClick={() => onQuickRelief(activePathway)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-200 px-3 py-2.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-sky-100"
              >
                <Wind aria-hidden="true" className="h-3.5 w-3.5" />
                <span>{t.quickReliefBtn}</span>
              </button>

              <button
                type="button"
                aria-pressed={showSteps}
                onClick={() => setShowSteps((prev) => !prev)}
                className="liquid-pill inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-medium text-slate-100 hover:bg-white/15"
              >
                <ListChecks aria-hidden="true" className="h-3.5 w-3.5 text-sky-300" />
                <span>{showSteps ? t.hideStepsBtn : t.guidedPathBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => onStartWithCompanion(activePathway)}
                className="liquid-pill inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-medium text-slate-100 hover:bg-white/15"
              >
                <MessageCircleHeart aria-hidden="true" className="h-3.5 w-3.5 text-sky-300" />
                <span>{t.aiCompanionBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onSchedulePathwayPractice(activePathway);
                  setScheduledConfirmId(activePathway.id);
                }}
                className="liquid-pill inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-medium text-slate-100 hover:bg-white/15"
              >
                {scheduledConfirmId === activePathway.id ? (
                  <>
                    <CheckCircle2 aria-hidden="true" className="h-3.5 w-3.5 text-emerald-300" />
                    <span>{t.scheduledBtn}</span>
                  </>
                ) : (
                  <>
                    <CalendarPlus aria-hidden="true" className="h-3.5 w-3.5 text-sky-300" />
                    <span>{t.bookReminderBtn}</span>
                  </>
                )}
              </button>
            </div>

            <ClinicalSupportCard lang={lang} pathway={activePathway} />
          </aside>
        )}
      </div>

      <CareLevels lang={lang} />
    </div>
  );
}
