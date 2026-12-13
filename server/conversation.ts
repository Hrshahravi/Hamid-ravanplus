/*
 * The conversation's adaptive structure.
 *
 * A conversation that is only ever "be empathetic" turns into a list of advice,
 * and a conversation that follows a form blindly is worse than that. So the shape
 * is a *stage*, chosen from how far the conversation has gone, and it is skipped
 * entirely when someone needs immediate support — the crisis, safeguarding and
 * medical screens run before this in `companion.ts` and never reach here.
 *
 * The stages mirror the clinical conversation protocol:
 * understand → clarify → formulate → intervene → exercise → review.
 */
export type Stage = 'understand' | 'clarify' | 'formulate' | 'intervene' | 'exercise' | 'review';

export const STAGES: Stage[] = [
  'understand',
  'clarify',
  'formulate',
  'intervene',
  'exercise',
  'review',
];

/**
 * The stage for this conversation, from the number of turns already exchanged.
 *
 * Two turns a stage, so a person is asked one or two questions and then given
 * something to do, rather than being interviewed for ten messages. It never moves
 * backwards, and the last stage stays a review rather than a new topic.
 */
export function stageFor(turnCount: number): Stage {
  if (!Number.isFinite(turnCount) || turnCount <= 0) return 'understand';
  const index = Math.min(STAGES.length - 1, Math.floor(turnCount / 2));
  return STAGES[index];
}

const INSTRUCTIONS: Record<Stage, { fa: string; en: string }> = {
  understand: {
    fa: 'مرحله: فهمیدن. اول همان چیزی را که گفتهٔ او مهم است، با کلمات خودش بشناس و اگر لازم بود فقط یک پرسش بپرس. هیچ فهرستی از راه‌حل نده.',
    en: 'Stage: understand. Reflect what matters in the person’s own words, and ask at most one question if it changes what you would say. Do not list solutions.',
  },
  clarify: {
    fa: 'مرحله: روشن‌کردن. یک مثال مشخص از هفتهٔ گذشته را بپرس (چه شد، چه حسی آمد، بعد چه کردی) و همان یک مثال را با او مرور کن.',
    en: 'Stage: clarify. Ask for one concrete example from the last week — what happened, what came up, what followed — and work with that one example.',
  },
  formulate: {
    fa: 'مرحله: فرمول‌بندی موقت. یک حلقهٔ ممکن را با «شاید این‌طور باشد که…» پیشنهاد کن و از او بخواه اصلاحش کند. هیچ برچسب تشخیصی نده.',
    en: 'Stage: tentative formulation. Offer one possible loop as “it may be that…” and invite correction. No diagnostic label.',
  },
  intervene: {
    fa: 'مرحله: مداخله. یک مداخله از پروتکل همین اتاق را انتخاب کن، در دو جمله توضیح بده و بگو چرا برای همین موقعیت مناسب است.',
    en: 'Stage: intervene. Choose one intervention from this room’s protocol, explain it in two sentences, and say why it fits this situation.',
  },
  exercise: {
    fa: 'مرحله: تمرین. یک تمرین کوچک و قابل انجام تا دیدار بعدی پیشنهاد کن، و بپرس آیا واقع‌بینانه است.',
    en: 'Stage: exercise. Offer one small exercise before the next conversation, and ask whether it is realistic.',
  },
  review: {
    fa: 'مرحله: مرور. اول بپرس تمرین قبلی چه شد و چه اثری داشت؛ اگر کمکی نکرد، همان را کنار بگذار و چیز دیگری پیشنهاد کن.',
    en: 'Stage: review. Ask what happened with the last exercise and whether it helped; if not, drop it and offer something else.',
  },
};

/** One line for the prompt, in the person's language. */
export function stageInstruction(stage: Stage, lang: 'fa' | 'en'): string {
  return INSTRUCTIONS[stage][lang];
}
