import { ArrowRight, CalendarCheck, Wind } from 'lucide-react';
import { EXTRA_STRINGS } from '../i18n/extra';
import { UI_STRINGS } from '../i18n/translations';
import { LocaleCode } from '../types/mindsync';

interface SanctuaryHeroProps {
  lang: LocaleCode;
  onStartCheckIn: () => void;
  onStartBreathing: () => void;
}

const greetingKey = (hour: number): 'morning' | 'afternoon' | 'evening' => {
  if (hour < 12) return 'morning';
  if (hour < 18) return 'afternoon';
  return 'evening';
};

/**
 * The first thing on the home screen: a calm, cinematic welcome with one clear
 * action, instead of another row of cards.
 */
export function SanctuaryHero({ lang, onStartCheckIn, onStartBreathing }: SanctuaryHeroProps) {
  const t = EXTRA_STRINGS[lang].hero;
  const brand = UI_STRINGS[lang];
  const now = new Date();
  const locale = lang === 'fa' ? 'fa-IR' : undefined;
  const greeting = t.greeting[greetingKey(now.getHours())];
  const date = now.toLocaleDateString(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  return (
    <section
      aria-labelledby="sanctuary-hero-title"
      data-testid="sanctuary-hero"
      className="aurora-field relative overflow-hidden rounded-[28px] border border-white/10 px-5 py-8 sm:px-9 sm:py-11"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -top-28 h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(242,193,78,0.30),transparent_68%)] blur-2xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 -left-16 h-80 w-80 rounded-full bg-[radial-gradient(circle,rgba(64,180,168,0.26),transparent_70%)] blur-2xl"
      />

      <div className="relative space-y-5">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1 text-[var(--text-muted-warm)]">
            <CalendarCheck aria-hidden="true" className="h-3.5 w-3.5" />
            <span className="capitalize">{date}</span>
          </span>
          <span className="rounded-full border border-[var(--accent-warm)]/30 bg-[var(--accent-warm)]/10 px-3 py-1 font-medium text-[var(--accent-warm)]">
            {brand.brandName}
          </span>
        </div>

        <div className="space-y-3">
          <p className="text-sm font-medium text-[var(--text-muted-warm)]">
            {t.greetingLine(greeting)}
          </p>
          <h1
            id="sanctuary-hero-title"
            className="display-hero max-w-[22ch] text-slate-50"
          >
            {t.headline}
          </h1>
          <p className="max-w-[46ch] text-sm leading-relaxed text-[var(--text-muted-warm)]">
            {t.body}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={onStartCheckIn}
            data-testid="hero-start-check-in"
            className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl bg-[var(--accent-warm)] px-5 py-3 text-sm font-semibold text-[#10130f] transition-transform hover:-translate-y-0.5 hover:bg-[var(--accent-warm-bright)]"
          >
            <CalendarCheck aria-hidden="true" className="h-4 w-4" />
            <span>{t.primaryCta}</span>
            <ArrowRight aria-hidden="true" className="h-4 w-4 rtl:rotate-180" />
          </button>
          <button
            type="button"
            onClick={onStartBreathing}
            data-testid="hero-start-breathing"
            className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-white/20 px-5 py-3 text-sm font-semibold text-slate-100 transition-colors hover:bg-white/10"
          >
            <Wind aria-hidden="true" className="h-4 w-4 text-[var(--accent-teal)]" />
            <span>{t.secondaryCta}</span>
          </button>
        </div>

        <p className="text-xs leading-relaxed text-[var(--text-muted-warm)]/80">
          {t.reassurance}
        </p>
      </div>
    </section>
  );
}
