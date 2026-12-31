/*
 * Age-sensitive and request-specific clinical safety context.
 *
 * The life-risk, medical, safeguarding, violence, withdrawal and coercion
 * responses stay fixed in companion.ts and governance.ts and run before any
 * model call. This module adds the softer rules that reach the model as prompt
 * guards: a request for a diagnosis or medication advice, and the presence of a
 * child or adolescent in the conversation.
 */
import type { Lang } from './specialties.ts';
import type { SessionState } from './sessionState.ts';

export interface SafetyFlags {
  diagnosisRequest: boolean;
  medicationRequest: boolean;
  childContext: boolean;
  adolescentContext: boolean;
}

export interface ClinicalSafetyContext {
  flags: SafetyFlags;
  prompt: string | null;
}

const DIAGNOSIS_ASK = /تشخیص|چه بیماری|چه اختلال|بیماری‌ام چیست|اختلال دارم|اسم بیماری|افسردگی دارم|اضطراب دارم|بیش.?فعالی دارم|\b(diagnos|what disorder|do i have|is it (adhd|depression|anxiety))\b/i;
const MEDICATION_ASK = /دارو|قرص|دوز|عوارض|قطع کنم|شروع کنم|medicat|dose|pill|side effect|stop taking|start taking/i;

export function safetyFlagsFor(input: string, room: string | null, state: SessionState): SafetyFlags {
  const childContext =
    state.ageGroup === 'child' ||
    (room === 'child-adolescent' && state.ageGroup !== 'adolescent') ||
    /کودک|بچه|پسرم|دخترم|\b(child|kid|son|daughter)\b/i.test(input);
  const adolescentContext = state.ageGroup === 'adolescent' || room === 'child-adolescent';
  return {
    diagnosisRequest: DIAGNOSIS_ASK.test(input),
    medicationRequest: MEDICATION_ASK.test(input),
    childContext,
    adolescentContext,
  };
}

/** The safety lines the model must follow for this message, if any. */
export function clinicalSafetyFor(
  input: string,
  room: string | null,
  state: SessionState,
  lang: Lang,
): ClinicalSafetyContext {
  const flags = safetyFlagsFor(input, room, state);
  const fa = lang === 'fa';
  const lines: string[] = [];
  if (flags.diagnosisRequest) {
    lines.push(
      fa
        ? '- فرد دربارهٔ تشخیص یا نام اختلال می‌پرسد: فقط احتمالات را به‌صورت پرسش برای بررسی با متخصص دارای مجوز توضیح بده؛ هرگز نگو او «دارد» یا «مبتلاست».'
        : '- The person asks for a diagnosis or label: explain possibilities as questions to bring to a licensed clinician; never say they have it.',
    );
  }
  if (flags.medicationRequest) {
    lines.push(
      fa
        ? '- فرد دربارهٔ دارو می‌پرسد: فقط اطلاعات آموزشی عمومی بده؛ دربارهٔ شروع، قطع یا تغییر دوز نظر قطعی نده و به پزشک تجویزکننده ارجاع بده.'
        : '- The person asks about medication: give general education only; never advise starting, stopping or changing a dose; refer to the prescriber.',
    );
  }
  if (flags.childContext) {
    lines.push(
      fa
        ? '- یک کودک در میان است: با زبان ساده و متناسب با سن، بدون برچسب، با همراهی مراقب و با اولویت ایمنی و حمایت از کودک پاسخ بده.'
        : '- A child is involved: use simple age-appropriate words, no labels, involve the caregiver, and keep child safety and safeguarding first.',
    );
  } else if (flags.adolescentContext) {
    lines.push(
      fa
        ? '- یک نوجوان در میان است: لحن محترم و غیرقضاوتی، با توجه به حریم او و بررسی نشانه‌های خطر.'
        : '- An adolescent is involved: respectful non-judgemental tone, respect their privacy and check for risk signs.',
    );
  }
  return { flags, prompt: lines.length > 0 ? lines.join('\n') : null };
}
