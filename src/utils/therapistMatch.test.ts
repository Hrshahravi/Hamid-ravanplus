import assert from 'node:assert/strict';
import test from 'node:test';
import { explainMatch, matchTherapists, matchSpecialtyLabels } from './therapistMatch.ts';

test('a stated theme maps to real therapists by their clinic-stated specialties', () => {
  const match = matchTherapists('برای اضطراب و استرس شدید و بی‌خوابی کمک می‌خواهم');
  assert.equal(match.general, false);
  assert.ok(match.matchedSpecialties.includes('anxiety') || match.matchedSpecialties.includes('clinical'));
  assert.ok(match.matches.length > 0 && match.matches.length <= 3);
  assert.ok(match.matches.every((item) => item.matchedSpecialties.length > 0));
  assert.ok(match.roomId === 'individual-therapy');
  const names = match.matches.map((item) => item.therapist.id);
  assert.equal(new Set(names).size, names.length);
});

test('couples and child needs are routed to their stated specialties and rooms', () => {
  const couples = matchTherapists('درباره رابطه با همسرم و زوج‌درمانی');
  assert.ok(couples.matchedSpecialties.includes('couples'));
  assert.equal(couples.roomId, 'couples-family');
  assert.ok(couples.matches.length > 0);
  const child = matchTherapists('پسرم نوجوان است و با مدرسه مشکل دارد');
  assert.ok(child.matchedSpecialties.includes('child'));
  assert.equal(child.roomId, 'child-adolescent');
  assert.ok(child.matches.length > 0);
});

test('an empty or unknown need falls back to general stated specialties without diagnosis', () => {
  const match = matchTherapists('امروز حالم خوب نیست');
  assert.equal(match.general, true);
  assert.ok(match.matches.length > 0 && match.matches.length <= 3);
  const response = explainMatch(match, true);
  assert.match(response, /نه تشخیص/);
  assert.deepEqual(
    matchSpecialtyLabels(['individual', 'clinical'], true).length,
    2,
  );
});
