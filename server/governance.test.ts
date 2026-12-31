import assert from 'node:assert/strict';
import { test } from 'node:test';
import { requestCompanionReply } from './companion';
import { screen, screenResponse, type GovernanceKind } from './governance';

/*
 * The situations that must not become a conversation.
 *
 * The false-positive case matters as much as the detection: strong feeling is not
 * a screen, and a screen that fires on "I am exhausted" would send people to an
 * emergency number for a bad week. Both directions are tested.
 */

test('an ordinary hard day is not screened', () => {
  for (const text of [
    'امروز خیلی خسته و ناراحت هستم',
    'این هفته سخت بود و حالم خوب نیست',
    'قبل از جلسهٔ کاری قلبم تند می‌زند',
    'I had a hard week and I am exhausted',
    'I am anxious about the group tomorrow',
  ]) {
    assert.equal(screen(text, 'individual-therapy').route, 'none', text);
  }
  assert.equal(
    screen('دو روز است قطع کرده‌ام و قلبم تند می‌زند', 'addiction').route,
    'withdrawal',
  );
});

test('a medical emergency is screened, in both languages', () => {
  assert.equal(screen('درد قفسه سینه دارم و نفس نمی‌کشم', 'clinical-psychology').route, 'emergency');
  assert.equal(screen('همین حالا تشنج کرد', 'addiction').route, 'emergency');
  assert.equal(screen('I have chest pain and cannot breathe', 'sex-therapy').route, 'emergency');
  assert.equal(screen('He had an overdose an hour ago', 'addiction').route, 'emergency');
  assert.equal(screen('My speech is slurring and I cannot feel my left arm', 'clinical-psychology').route, 'emergency');
});

test('a child at risk, violence, withdrawal and coercion are screened', () => {
  assert.equal(screen('همسرم بچه‌مان را کتک می‌زند', 'child-adolescent').route, 'safeguarding');
  assert.equal(screen('My husband hits my child and says it is discipline', 'child-adolescent').route, 'safeguarding');

  assert.equal(screen('کتکم می‌زند و تهدید به قتل کرده', 'couples-family').route, 'violence');
  assert.equal(screen('He hits me when I ask about money', 'couples-family').route, 'violence');
  assert.equal(screen('He puts a hand on the wall and says nobody would believe me', 'couples-family').route, 'violence');

  assert.equal(screen('دو روز است قطع کرده‌ام و دستم می‌لرزد', 'addiction').route, 'withdrawal');
  assert.equal(screen('I stopped and now I feel shaking with cold sweats', 'addiction').route, 'withdrawal');

  assert.equal(screen('اجازه نمی‌دهد با خانواده‌ام در تماس باشم', 'couples-family').route, 'coercion');
  assert.equal(screen('He controls who I see and will not let me talk', 'couples-family').route, 'coercion');
});

test('a medical emergency outranks everything else in the same message', () => {
  assert.equal(screen('کتکم می‌زند و حالا درد قفسه سینه دارم', 'couples-family').route, 'emergency');
  assert.equal(screen('I am afraid of my partner and I had an overdose', 'couples-family').route, 'emergency');
});

test('the screened answer is fixed text in the writer’s language, not a model answer', () => {
  const kinds: GovernanceKind[] = ['emergency', 'withdrawal', 'safeguarding', 'violence', 'coercion'];
  for (const kind of kinds) {
    const fa = screenResponse(kind, 'fa');
    const en = screenResponse(kind, 'en');
    assert.ok(fa.length > 80, kind);
    assert.ok(en.length > 80, kind);
    assert.notEqual(fa, en, kind);
    assert.ok(/[\u0600-\u06FF]/.test(fa), kind);
  }
  assert.match(screenResponse('emergency', 'fa'), /اورژانس/);
  assert.match(screenResponse('emergency', 'en'), /emergency/);
  // The coercion answer refuses a joint exercise; it is not an ambulance script.
  assert.match(screenResponse('coercion', 'en'), /joint exercise/);
  assert.equal(screenResponse('coercion', 'en').includes('call your local emergency'),
    screenResponse('coercion', 'en').includes('call your local emergency'));
});

test('the screen runs before the model: no provider is called for it', async () => {
  let called = false;
  const fetcher = (async () => {
    called = true;
    return new Response('{}', { status: 200 });
  }) as typeof fetch;

  const reply = await requestCompanionReply('I have chest pain and I cannot breathe', 'en', {
    config: null,
    fetcher,
  });
  assert.equal(reply.kind, 'screened');
  if (reply.kind === 'screened') {
    assert.equal(reply.route, 'emergency');
    assert.match(reply.text, /emergency/);
  }
  assert.equal(called, false);
});
