/*
 * Subtle, conversation-aware facial expression for Noor.
 *
 * The values are small on purpose: this is a trained, calm psychologist, not a
 * cartoon. The expression never overrides safety or state; it only shapes the
 * smile, brows, cheeks, eyes and mouth press that the real ARKit blendshapes
 * already drive, and a tiny head tilt.
 */
export type AvatarExpression =
  | 'neutral'
  | 'empathetic'
  | 'calm'
  | 'focused'
  | 'warm'
  | 'serious'
  | 'attentive';

export interface ExpressionTargets {
  smile: number;
  browInnerUp: number;
  browDown: number;
  browOuterUp: number;
  cheekSquint: number;
  eyeWide: number;
  mouthPress: number;
  headTilt: number;
}

export const EXPRESSION_TARGETS: Record<AvatarExpression, ExpressionTargets> = {
  neutral: {
    smile: 0.26,
    browInnerUp: 0.05,
    browDown: 0,
    browOuterUp: 0.03,
    cheekSquint: 0.18,
    eyeWide: 0,
    mouthPress: 0,
    headTilt: 0.015,
  },
  empathetic: {
    smile: 0.08,
    browInnerUp: 0.3,
    browDown: 0,
    browOuterUp: 0.06,
    cheekSquint: 0.05,
    eyeWide: 0.03,
    mouthPress: 0.02,
    headTilt: 0.05,
  },
  calm: {
    smile: 0.1,
    browInnerUp: 0.12,
    browDown: 0.02,
    browOuterUp: 0.03,
    cheekSquint: 0.08,
    eyeWide: 0,
    mouthPress: 0,
    headTilt: 0.015,
  },
  focused: {
    smile: 0.06,
    browInnerUp: 0.05,
    browDown: 0.1,
    browOuterUp: 0.02,
    cheekSquint: 0.04,
    eyeWide: 0.02,
    mouthPress: 0.05,
    headTilt: 0,
  },
  warm: {
    smile: 0.28,
    browInnerUp: 0.12,
    browDown: 0,
    browOuterUp: 0.06,
    cheekSquint: 0.22,
    eyeWide: 0.02,
    mouthPress: 0,
    headTilt: 0.025,
  },
  serious: {
    smile: 0.02,
    browInnerUp: 0.1,
    browDown: 0.16,
    browOuterUp: 0.02,
    cheekSquint: 0.03,
    eyeWide: 0,
    mouthPress: 0.1,
    headTilt: 0,
  },
  attentive: {
    smile: 0.2,
    browInnerUp: 0.24,
    browDown: 0,
    browOuterUp: 0.12,
    cheekSquint: 0.12,
    eyeWide: 0.07,
    mouthPress: 0,
    headTilt: 0.05,
  },
};

const LOSS_CUE = /فوت|درگذشت|فقدان|از دست داد|سوگ|مرگ|\b(died|passed away|loss|grief|bereave|lost)\b/i;
const SERIOUS_CUE = /تروما|تجاوز|خشونت|کتک|آزار|خودآسیب|خودکشی|بحران|اورژانس|\b(trauma|abuse|violence|assault|self-harm|suicide|crisis)\b/i;
const ANXIETY_CUE = /اضطراب|استرس|پنیک|هراس|نگران|تنفس|آرام|\b(anxiety|panic|stress|worry|breath|calm|ground)\b/i;
const FOCUSED_CUE = /تمرین|گام|برنامه|ثبت|یادداشت|پرسش|بپرس|تمرکز|توصیه|روش|\b(exercise|step|practice|plan|record|write|technique|focus)\b/i;
const WARM_CUE = /بهتر|بهبود|پیشرفت|سپاس|خوشحال|آرام‌تر|موفق|امید|\b(better|progress|grateful|thank|glad|improved|hope)\b/i;

/**
 * The expression a turn asks for: the words first, then the room's tone.
 * Listening is always attentive, whatever the last answer said.
 */
export function expressionForTurn(input: {
  text?: string;
  room?: string | null;
  state: 'idle' | 'listening' | 'thinking' | 'speaking' | 'error';
}): AvatarExpression {
  if (input.state === 'listening') return 'attentive';
  if (input.state === 'thinking') return 'focused';
  const text = (input.text ?? '').trim();
  if (text) {
    if (SERIOUS_CUE.test(text)) return 'serious';
    if (LOSS_CUE.test(text)) return 'empathetic';
    if (FOCUSED_CUE.test(text)) return 'focused';
    if (WARM_CUE.test(text)) return 'warm';
    if (ANXIETY_CUE.test(text)) return 'calm';
  }
  switch (input.room) {
    case 'trauma-grief':
      return 'empathetic';
    case 'anxiety-stress':
    case 'sex-therapy':
    case 'couples-family':
      return 'calm';
    case 'child-adolescent':
      return 'warm';
    default:
      return 'neutral';
  }
}

/** The targets are always subtle: no expression exceeds a calm half-smile. */
export function expressionTargets(expression: AvatarExpression): ExpressionTargets {
  return EXPRESSION_TARGETS[expression] ?? EXPRESSION_TARGETS.neutral;
}

/**
 * Moves the face smoothly toward the next expression without a jump.
 * Each muscle group follows at its own calm speed; nothing overshoots.
 */
export function approachExpressionTargetsInto(
  out: ExpressionTargets,
  current: ExpressionTargets,
  goal: ExpressionTargets,
  deltaSeconds: number,
): ExpressionTargets {
  const dt = Number.isFinite(deltaSeconds) && deltaSeconds > 0 ? Math.min(deltaSeconds, 0.25) : 0;
  const step = (from: number, to: number, speed: number): number => {
    const a = 1 - Math.exp(-dt * speed);
    const value = from + (to - from) * a;
    return Math.max(0, Math.min(0.35, value));
  };
  out.smile = step(current.smile, goal.smile, 4);
  out.browInnerUp = step(current.browInnerUp, goal.browInnerUp, 3);
  out.browDown = step(current.browDown, goal.browDown, 3.2);
  out.browOuterUp = step(current.browOuterUp, goal.browOuterUp, 3);
  out.cheekSquint = step(current.cheekSquint, goal.cheekSquint, 3.6);
  out.eyeWide = step(current.eyeWide, goal.eyeWide, 4);
  out.mouthPress = step(current.mouthPress, goal.mouthPress, 4);
  out.headTilt = step(current.headTilt, goal.headTilt, 2.4);
  return out;
}

export function approachExpressionTargets(
  current: ExpressionTargets,
  goal: ExpressionTargets,
  deltaSeconds: number,
): ExpressionTargets {
  return approachExpressionTargetsInto({ ...current }, current, goal, deltaSeconds);
}

/** Blinking keeps a natural pace per expression, never a mechanical metronome. */
export function blinkIntervalFor(expression: AvatarExpression): { base: number; jitter: number } {
  switch (expression) {
    case 'serious':
      return { base: 4.1, jitter: 2.2 };
    case 'empathetic':
      return { base: 4.0, jitter: 2.3 };
    case 'calm':
      return { base: 3.7, jitter: 2.1 };
    case 'focused':
      return { base: 3.2, jitter: 1.8 };
    case 'attentive':
      return { base: 3.0, jitter: 1.6 };
    case 'warm':
      return { base: 3.4, jitter: 1.9 };
    default:
      return { base: 3.0, jitter: 2.0 };
  }
}

/**
 * How steady the eye contact is, from 0 to 1. Attentive listening and serious
 * conversation hold the gaze most; thinking looks aside in the avatar itself.
 */
export function gazeSteadinessFor(expression: AvatarExpression): number {
  switch (expression) {
    case 'attentive':
      return 0.9;
    case 'serious':
      return 0.82;
    case 'empathetic':
      return 0.75;
    case 'focused':
      return 0.72;
    case 'calm':
      return 0.66;
    case 'warm':
      return 0.64;
    default:
      return 0.55;
  }
}
