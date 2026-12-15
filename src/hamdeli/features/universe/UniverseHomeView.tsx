import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  Heart,
  Lock,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
  Wind,
} from 'lucide-react';
import { faCount } from '../../fa';
import { HolographicShaderStage } from '../../components/ds/HolographicShaderStage';
import { SafeMediaImage } from '../../components/ds/GlassPrimitives';
import { GlassButton, GlassCard, HolographicPanel } from '../../components/ds/LiquidGlass';
import { MEDITATION_WORLDS } from '../../domain/seedData';
import type { AppRoute, MeditationWorldId, MindverseAppState, UserPersona } from '../../domain/types';
import { runStoryboardEntrance } from '../../motion/motionEngine';
import { RevealSection } from '../../motion/MotionPrimitives';

function getGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return 'صبح بخیر';
  if (hr < 18) return 'عصر بخیر';
  return 'شب بخیر';
}

export const UniverseHomeView: React.FC<{
  state: MindverseAppState;
  currentUser: UserPersona;
  onNavigate: (route: AppRoute) => void;
  onOpenWorld: (worldId: MeditationWorldId) => void;
  onOpenCrisis: () => void;
  onQuickMoodCheckIn: (score: number, label: string) => void;
}> = ({ state, currentUser, onNavigate, onOpenWorld, onOpenCrisis, onQuickMoodCheckIn }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [selectedMood, setSelectedMood] = useState<number | null>(null);
  const featuredWorld = MEDITATION_WORLDS[0];
  const reflections = state.posts.slice(0, 2);
  const nextEvent = state.events[0];

  useEffect(() => {
    return runStoryboardEntrance(containerRef.current, '.mv-story-beat', state.calmMode);
  }, [state.calmMode]);

  const moods = [
    { score: 5, label: 'سرجایم' },
    { score: 4, label: 'آرام' },
    { score: 3, label: 'ساکت' },
    { score: 2, label: 'سنگین' },
    { score: 1, label: 'غرق‌شده' },
  ];

  return (
    <div ref={containerRef} className="space-y-12 md:space-y-16">
      {/* STEP 1 & 2: Identity Anchor + Entering the Universe (Holographic Shader Horizon + Featured Sanctuary Portal) */}
      <section className="mv-story-beat relative rounded-[2rem] overflow-hidden">
        <HolographicShaderStage
          theme={state.theme}
          calmMode={state.calmMode}
          intensity={1.05}
          className="absolute inset-0 w-full h-full"
        />

        <div className="relative z-10 grid lg:grid-cols-12 gap-6 lg:gap-8 p-6 sm:p-8 md:p-10 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-between space-y-8">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--mv-ink-secondary)]">
                <span>{getGreeting()}، {currentUser.displayName}</span>
                <span aria-hidden="true">·</span>
                <span>جهانی با حریم خصوصی در اولویت</span>
              </div>

              <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-semibold tracking-tight leading-[1.45]">
                جهانی آرام‌تر برای ارتباط انسانی و ماندن در تعادل درونی
              </h1>

              <p className="text-sm sm:text-base text-[var(--mv-ink-secondary)] max-w-xl leading-relaxed">
                به‌آسانی میان گفت‌وگوهای همدلانه، انجمن‌های حلقه‌ها، ۱۸ حوزهٔ آموزش روان‌شناسی و جهان‌های
                مراقبهٔ سه‌بعدی جابه‌جا شوید؛ بدون شلوغی و بدون سنجه‌های نمایشی الگوریتمی.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <GlassButton
                variant="primary"
                size="lg"
                onClick={() => onOpenWorld(featuredWorld.id)}
              >
                <Wind className="w-4 h-4" aria-hidden="true" />
                ورود به پناهگاه سه‌بعدی
              </GlassButton>
              <GlassButton
                variant="secondary"
                size="lg"
                onClick={() => onNavigate('connect')}
              >
                باز کردن گفت‌وگو
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              </GlassButton>
              <GlassButton
                variant="ghost"
                size="md"
                onClick={onOpenCrisis}
                className="text-rose-600 dark:text-rose-300"
              >
                حمایت بحران
              </GlassButton>
            </div>
          </div>

          {/* Step 2 Focal Anchor: Live Featured 3D World Portal Card */}
          <div className="lg:col-span-5">
            <GlassCard
              tilt={!state.calmMode}
              calmMode={state.calmMode}
              tier="thin"
              className="h-full min-h-[290px] overflow-hidden relative flex flex-col justify-end p-0"
            >
              <SafeMediaImage
                src={featuredWorld.previewImageUrl}
                alt={featuredWorld.name}
                className="absolute inset-0 w-full h-full object-cover"
                fallbackLabel={featuredWorld.name}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#030407]/95 via-[#030407]/45 to-transparent" />
              <div className="relative z-10 p-6 text-[#f4f7fb] space-y-2.5">
                <div className="text-xs text-[#7cc6ee]">
                  پناهگاه ویژه · {featuredWorld.practiceDefault}
                </div>
                <h2 className="font-display text-2xl font-semibold tracking-tight">
                  {featuredWorld.name}
                </h2>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {featuredWorld.subtitle}
                </p>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => onOpenWorld(featuredWorld.id)}
                    className="inline-flex items-center gap-2 text-xs font-medium text-[#d6f1ff] hover:underline cursor-pointer"
                  >
                    شروع ۵ دقیقه تنفس هماهنگ
                    <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </GlassCard>
          </div>
        </div>
      </section>

      {/* STEP 3: Personalized Private Check-In (Calm Resonance, Zero Public KPIs) */}
      <RevealSection calmMode={state.calmMode} className="mv-story-beat">
        <HolographicPanel className="p-6 md:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-1.5 max-w-xl">
            <div className="flex items-center gap-2 text-xs text-[#248763] dark:text-[#6cc4a1]">
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>خصوصی روی دستگاه شما · هرگز در فیدهای اجتماعی به اشتراک گذاشته نمی‌شود</span>
            </div>
            <h2 className="font-display text-xl font-semibold">
              سیستم عصبی شما همین حالا چطور آمده است؟
            </h2>
            <p className="text-xs sm:text-sm text-[var(--mv-ink-secondary)]">
              {selectedMood !== null
                ? 'بی‌سروصدا در خزانهٔ سلامت خصوصی ذخیره شد.'
                : 'یک کلمه را انتخاب کنید تا ثبت سریع خصوصی انجام شود یا دفترچهٔ کاملتان را باز کنید.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {moods.map((m) => {
              const active = selectedMood === m.score;
              return (
                <GlassButton
                  key={m.score}
                  size="sm"
                  variant={active ? 'primary' : 'secondary'}
                  onClick={() => {
                    setSelectedMood(m.score);
                    onQuickMoodCheckIn(m.score, m.label);
                  }}
                >
                  {m.label}
                </GlassButton>
              );
            })}
            <GlassButton size="sm" variant="ghost" onClick={() => onNavigate('wellness')}>
              باز کردن خزانه
            </GlassButton>
          </div>
        </HolographicPanel>
      </RevealSection>

      {/* STEP 4: Meaningful Human Social Resonance (Editorial Reading Space) */}
      <RevealSection calmMode={state.calmMode} className="mv-story-beat space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs text-[var(--mv-ink-secondary)]">همدلی انسانی</p>
            <h2 className="font-display text-2xl font-semibold tracking-tight">
              صداهای مهربان در حلقهٔ شما
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('connect')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1a5b92] dark:text-[#7cc6ee] hover:underline cursor-pointer"
          >
            ادامه در گفت‌وگو
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          {reflections.map((post) => (
            <GlassCard
              key={post.id}
              tilt={!state.calmMode}
              calmMode={state.calmMode}
              className="p-6 md:p-7 flex flex-col justify-between space-y-5"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3 text-xs text-[var(--mv-ink-secondary)]">
                  <span>
                    <strong className="text-[var(--mv-ink-primary)]">{post.authorName}</strong>
                    {post.verifiedLabel ? ` · ${post.verifiedLabel}` : ''}
                  </span>
                  <span>{post.createdAt}</span>
                </div>
                <p className="text-sm sm:text-base leading-relaxed text-[var(--mv-ink-primary)]">
                  {post.body}
                </p>
                {post.imageUrl && (
                  <div className="rounded-2xl overflow-hidden h-48">
                    <SafeMediaImage
                      src={post.imageUrl}
                      alt={`بازتاب تصویری ${post.authorName}`}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-2 text-xs text-[var(--mv-ink-secondary)]">
                <span className="inline-flex items-center gap-1.5">
                  <Heart className="w-3.5 h-3.5 text-[#7cc6ee]" aria-hidden="true" />
                  <span>{faCount(post.reactions.heart + post.reactions.empathy)} همدلی</span>
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('connect')}
                  className="font-medium text-[#1a5b92] dark:text-[#7cc6ee] hover:underline cursor-pointer"
                >
                  باز کردن گفت‌وگو
                </button>
              </div>
            </GlassCard>
          ))}
        </div>
      </RevealSection>

      {/* STEP 5: Progressive Discovery Portals (Academy, Companion, Experts, Events, Clubs) */}
      <RevealSection calmMode={state.calmMode} className="mv-story-beat space-y-5">
        <div>
          <p className="text-xs text-[var(--mv-ink-secondary)]">کاوش در MINDVERSE</p>
          <h2 className="font-display text-2xl font-semibold tracking-tight">
            جوامع ساختارمند، روان‌شناسی مبتنی بر شواهد و ابزارهای آرام
          </h2>
        </div>

        <div className="grid md:grid-cols-3 gap-5">
          <GlassCard tilt={!state.calmMode} calmMode={state.calmMode} className="p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-2.5">
              <BookOpen className="w-5 h-5 text-[#7cc6ee]" aria-hidden="true" />
              <h3 className="font-display text-lg font-semibold">آکادمی روان‌شناسی</h3>
              <p className="text-sm text-[var(--mv-ink-secondary)] leading-relaxed">
                ۱۸ حوزهٔ داوری همتا دربارهٔ خواب، روان‌شناسی کودک و نوجوان، استرس و یک همراه آموزشی
                هوشمند با مرزهای ایمنی سخت‌گیرانه.
              </p>
            </div>
            <GlassButton size="sm" variant="secondary" onClick={() => onNavigate('learn')} className="self-start">
              باز کردن آکادمی و همراه
            </GlassButton>
          </GlassCard>

          <GlassCard tilt={!state.calmMode} calmMode={state.calmMode} className="p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-2.5">
              <Users className="w-5 h-5 text-[#6cc4a1]" aria-hidden="true" />
              <h3 className="font-display text-lg font-semibold">انجمن‌ها و حلقه‌های موضوعی</h3>
              <p className="text-sm text-[var(--mv-ink-secondary)] leading-relaxed">
                به جوامع گردآوری‌شده با دسته‌بندی روشن، فیدهای آرام، اتاق‌های صوتی زنده و فضاهای
                امن ردهٔ سنی برای نوجوانان وارد شوید.
              </p>
            </div>
            <GlassButton size="sm" variant="secondary" onClick={() => onNavigate('clubs')} className="self-start">
              مرور {faCount(state.clubs.length)} انجمن
            </GlassButton>
          </GlassCard>

          <GlassCard tilt={!state.calmMode} calmMode={state.calmMode} className="p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-2.5">
              <div className="flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-[#e9b86b]" aria-hidden="true" />
                {nextEvent && <Calendar className="w-4 h-4 text-[#7cc6ee]" aria-hidden="true" />}
              </div>
              <h3 className="font-display text-lg font-semibold">متخصصان و گردهمایی‌های زنده</h3>
              <p className="text-sm text-[var(--mv-ink-secondary)] leading-relaxed">
                {nextEvent
                  ? `گردهمایی بعدی: ${nextEvent.title} (${nextEvent.startsAt})، همراه با متخصصان دارای مجوز برای رزرو پناهگاه.`
                  : 'با روان‌شناسان و روان‌پزشکان تأییدشده و حلقه‌های زندهٔ جامعه در ارتباط باشید.'}
              </p>
            </div>
            <GlassButton size="sm" variant="secondary" onClick={() => onNavigate('learn')} className="self-start">
              کاوش مراقبت و رویدادها
            </GlassButton>
          </GlassCard>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 text-xs text-[var(--mv-ink-secondary)]">
          <span className="inline-flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#6cc4a1]" aria-hidden="true" />
            <span>
              پادمان‌های ردهٔ سنی فعال · سلامت خصوصی جدا از لایه‌های اجتماعی
            </span>
          </span>
          <span className="inline-flex items-center gap-2">
            <MessageCircle className="w-3.5 h-3.5 text-[#7cc6ee]" aria-hidden="true" />
            <span>{faCount(state.conversations.length)} گفت‌وگوی فعال در گفت‌وگو</span>
          </span>
        </div>
      </RevealSection>
    </div>
  );
};
