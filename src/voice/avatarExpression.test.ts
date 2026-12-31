import assert from 'node:assert/strict';
import test from 'node:test';
import {
  EXPRESSION_TARGETS,
  expressionForTurn,
  expressionTargets,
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
