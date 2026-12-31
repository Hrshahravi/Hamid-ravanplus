import assert from 'node:assert/strict';
import test from 'node:test';
import {
  EXPRESSION_TARGETS,
  approachExpressionTargets,
  approachExpressionTargetsInto,
  blinkIntervalFor,
  expressionForTurn,
  expressionTargets,
  gazeSteadinessFor,
  type AvatarExpression,
} from './avatarExpression.ts';

test('listening and thinking have their own gentle expressions', () => {
  assert.equal(expressionForTurn({ state: 'listening', text: 'هر چیزی' }), 'attentive');
  assert.equal(expressionForTurn({ state: 'thinking', text: 'هر چیزی' }), 'focused');
});

test('difficult content brings a respectful, empathetic face, never a smile', () => {
  assert.equal(expressionForTurn({ state: 'speaking', text: 'دلم برای پدرم تنگ شده و سوگ سنگین است.' }), 'empathetic');
  assert.equal(expressionForTurn({ state: 'speaking', text: 'I still feel grief after the loss.' }), 'empathetic');
  assert.equal(expressionForTurn({ state: 'speaking', text: 'این خشونت و تروما خیلی سخت بوده.' }), 'serious');
  assert.ok(expressionTargets('empathetic').smile < expressionTargets('warm').smile);
  assert.ok(expressionTargets('serious').browDown > expressionTargets('empathetic').browDown);
  assert.ok(expressionTargets('empathetic').browInnerUp > expressionTargets('neutral').browInnerUp);
});

test('an exercise gets a focused face, anxiety a calm one and progress a quiet smile', () => {
  assert.equal(expressionForTurn({ state: 'speaking', text: 'بیا این تمرین تنفس را با هم انجام دهیم.' }), 'focused');
  assert.equal(expressionForTurn({ state: 'speaking', text: 'وقتی اضطراب می‌آید، تنفس آرام کمک می‌کند.' }), 'calm');
  assert.equal(expressionForTurn({ state: 'speaking', text: 'خوشحالم که این هفته بهتر شدی و پیشرفت کردی.' }), 'warm');
  assert.ok(expressionTargets('focused').browDown > expressionTargets('calm').browDown);
  assert.ok(expressionTargets('warm').smile >= 0.2);
});

test('a room sets a gentle default when the text names no cue', () => {
  assert.equal(expressionForTurn({ state: 'idle', room: 'trauma-grief' }), 'empathetic');
  assert.equal(expressionForTurn({ state: 'idle', room: 'anxiety-stress' }), 'calm');
  assert.equal(expressionForTurn({ state: 'idle', room: 'child-adolescent' }), 'warm');
  assert.equal(expressionForTurn({ state: 'idle', room: null }), 'neutral');
});

test('every expression stays subtle, bounded and distinct', () => {
  const names = Object.keys(EXPRESSION_TARGETS) as AvatarExpression[];
  assert.equal(names.length, 7);
  const serialised = new Set<string>();
  for (const name of names) {
    const targets = expressionTargets(name);
    serialised.add(JSON.stringify(targets));
    for (const value of Object.values(targets)) {
      assert.ok(Number.isFinite(value) && value >= 0 && value <= 0.35, `${name}: ${value}`);
    }
  }
  assert.equal(serialised.size, names.length);
  assert.equal(expressionTargets('not-an-expression' as AvatarExpression).smile, EXPRESSION_TARGETS.neutral.smile);
});

test('expression transitions are smooth, monotonic, bounded and never overshoot', () => {
  let current = expressionTargets('neutral');
  const goal = expressionTargets('empathetic');
  const start = current;
  for (let frame = 0; frame < 120; frame += 1) {
    const next = approachExpressionTargets(current, goal, 1 / 60);
    // Each field moves toward its goal without jumping past it or overshooting.
    for (const key of Object.keys(goal) as (keyof typeof goal)[]) {
      if (goal[key] >= start[key]) {
        assert.ok(next[key] >= current[key] - 1e-9, `${key} went backwards`);
        assert.ok(next[key] <= goal[key] + 1e-9, `${key} overshot`);
      } else {
        assert.ok(next[key] <= current[key] + 1e-9, `${key} went backwards`);
        assert.ok(next[key] >= goal[key] - 1e-9, `${key} overshot`);
      }
      assert.ok(next[key] >= 0 && next[key] <= 0.35);
    }
    current = next;
  }
  // After two seconds the face has essentially arrived, calmly.
  for (const key of Object.keys(goal) as (keyof typeof goal)[]) {
    assert.ok(Math.abs(current[key] - goal[key]) < 0.01, `${key} did not settle`);
  }
  // A zero or invalid delta changes nothing.
  assert.deepEqual(approachExpressionTargets(goal, start, 0), goal);
  assert.deepEqual(approachExpressionTargets(goal, start, Number.NaN), goal);
  // The in-place variant used per frame reuses one object and stays bounded.
  const buffer = expressionTargets('neutral');
  const same = approachExpressionTargetsInto(buffer, buffer, goal, 1 / 60);
  assert.equal(same, buffer);
  for (const value of Object.values(buffer)) {
    assert.ok(Number.isFinite(value) && value >= 0 && value <= 0.35);
  }
});

test('blinking and eye contact adapt softly to the expression', () => {
  for (const name of Object.keys(EXPRESSION_TARGETS) as AvatarExpression[]) {
    const blink = blinkIntervalFor(name);
    assert.ok(blink.base >= 2.8 && blink.base <= 4.5, name);
    assert.ok(blink.jitter >= 1.2 && blink.jitter <= 2.6, name);
    const steady = gazeSteadinessFor(name);
    assert.ok(steady >= 0.5 && steady <= 0.95, name);
  }
  assert.ok(blinkIntervalFor('serious').base > blinkIntervalFor('attentive').base);
  assert.ok(gazeSteadinessFor('attentive') > gazeSteadinessFor('neutral'));
});
