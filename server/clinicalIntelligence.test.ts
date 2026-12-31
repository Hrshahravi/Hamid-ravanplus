import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildMessages, requestCompanionReply, type ModelConfig } from './companion';
import { AI_GATEWAY_BASE_URL } from './aiGateway';
import {
  SPECIALTY_IDS,
  SPECIALTY_PROFILES,
  ageFromText,
  routeSpecialty,
  specialtiesCoverClinic,
  specialtyById,
} from './specialties';
import {
  KNOWLEDGE_BASE_VERSION,
  KNOWLEDGE_SOURCES,
  knowledgePrompt,
  retrieveKnowledge,
} from './knowledgeBase';
import { sessionStateFor, sessionStatePrompt } from './sessionState';
import { clinicalSafetyFor, safetyFlagsFor } from './clinicalSafety';
import { ROOMS } from '../src/three/rooms/roomsData.ts';

/*
 * The central Noor intelligence: one identity, eight specialty configurations,
 * scoped knowledge retrieval, conversation memory and age-sensitive guards.
 * All synthetic; no real person, no network.
 */

const config: ModelConfig = {
  provider: 'petros',
  baseUrl: AI_GATEWAY_BASE_URL,
  model: 'petros-auto',
  apiKey: '',
};

test('one Noor covers the clinic with eight specialty configurations and no invented room', () => {
  assert.equal(specialtiesCoverClinic(), true);
  assert.equal(SPECIALTY_IDS.length, 8);
  assert.equal(new Set(SPECIALTY_IDS).size, 8);
  for (const id of [
    'adult-individual',
    'child',
    'adolescent',
    'adult-grief',
    'child-grief',
    'anxiety-stress',
    'trauma',
    'couples-family',
  ] as const) {
    assert.ok(specialtyById(id), id);
  }
  const roomIds = ROOMS.map((room) => room.id);
  for (const room of roomIds) {
    const route = routeSpecialty({ room, text: 'سلام' });
    assert.ok(route.specialty, `room ${room} has no specialty`);
    assert.ok(roomIds.includes(room));
    for (const mapped of route.specialty?.roomIds ?? []) {
      assert.ok(roomIds.includes(mapped), `${route.specialtyId} maps unknown room ${mapped}`);
    }
  }
  for (const profile of SPECIALTY_PROFILES) {
    assert.ok(profile.assessment.length >= 3, profile.id);
    assert.ok(profile.approaches.length >= 3, profile.id);
    assert.ok(profile.interventions.length >= 2, profile.id);
    assert.ok(profile.safety.length >= 1, profile.id);
    assert.ok(profile.referral.length >= 1, profile.id);
    assert.ok(profile.knowledgeIds.length >= 1, profile.id);
    // Distinct profiles, not just wording: assessment questions differ.
  }
  const assessments = new Set(
    SPECIALTY_PROFILES.map((profile) => profile.assessment.map((entry) => entry.en).join('|')),
  );
  assert.equal(assessments.size, 8);
});

test('age in Persian and English words and digits selects the right age group', () => {
  assert.equal(ageFromText('پسرم هفت ساله است'), 7);
  assert.equal(ageFromText('دخترم ۸ ساله است'), 8);
  assert.equal(ageFromText('my daughter is 9 years old'), 9);
  assert.equal(ageFromText('پسرم چهارده ساله است'), 14);
  assert.equal(ageFromText('my son is fifteen'), null);
  assert.equal(ageFromText('امروز خیلی خسته‌ام'), null);
});

test('Scenario A — adult grief chooses adult grief assessment, not child or anxiety', () => {
  const text = 'پدرم شش ماه پیش فوت کرد و هنوز احساس گناه می‌کنم.';
  const route = routeSpecialty({ room: 'trauma-grief', text });
  assert.equal(route.specialtyId, 'adult-grief');
  const system = buildMessages(text, 'fa', [], 'trauma-grief')[0].content;
  assert.ok(system.includes('سوگ و فقدان بزرگسال'));
  assert.ok(system.includes('احساس گناه'));
  assert.ok(system.includes('نقاط قوت') || system.includes('حمایت اطرافیان'));
  assert.equal(system.includes('بازی‌درمانی'), false);
  assert.match(system, /هرگز تشخیص/);
});

test('Scenario B — a parent asking about a 7-year-old attention concern gets child assessment', () => {
  const text = 'دختر هفت ساله‌ام در املا تمرکز ندارد و معلمش نگران است.';
  const route = routeSpecialty({ room: 'child-adolescent', text });
  assert.equal(route.specialtyId, 'child');
  const system = buildMessages(text, 'fa', [], 'child-adolescent')[0].content;
  assert.ok(system.includes('روان‌شناسی کودک'));
  assert.ok(system.includes('تاریخچهٔ رشدی'));
  assert.ok(system.includes('بدون تشخیص یا برچسب'));
  assert.ok(system.includes('یک کودک در میان است'));
  // Never a diagnosis demand; the model is told to ask only what is unknown.
  assert.match(system, /هرگز نگو او «دارد»|بدون تشخیص/);
});

test('Scenario C — a child who lost his mother selects the child-grief sub-specialty', () => {
  const text = 'پسرم هشت ساله است و مادرش را از دست داده؛ شب‌ها نمی‌خوابد.';
  const route = routeSpecialty({ room: 'child-adolescent', text });
  assert.equal(route.specialtyId, 'child-grief');
  const system = buildMessages(text, 'fa', [], 'child-adolescent')[0].content;
  assert.ok(system.includes('سوگ کودک و نوجوان'));
  assert.ok(system.includes('درک رشدی مرگ'));
  assert.ok(system.includes('حمایت مراقب'));
  assert.ok(system.includes('اضطراب جدایی'));
  assert.ok(system.includes('یک کودک در میان است'));
});

test('Scenario D — intense anxiety on leaving home assesses triggers and avoidance before a strategy', () => {
  const text = 'هر وقت از خانه بیرون می‌روم اضطراب شدید می‌گیرم و قلبم تند می‌زند.';
  const route = routeSpecialty({ room: 'anxiety-stress', text });
  assert.equal(route.specialtyId, 'anxiety-stress');
  const system = buildMessages(text, 'fa', [], 'anxiety-stress')[0].content;
  assert.ok(system.includes('اضطراب و استرس'));
  assert.ok(system.includes('اجتناب'));
  assert.ok(system.includes('نشانه‌های بدنی'));
  assert.ok(system.includes('بیرون‌رفتن از خانه'));
});

test('six more specialties route from the clinic rooms and change the prompt materially', () => {
  const adult = buildMessages('این هفته حالم گرفته', 'en', [], 'individual-therapy')[0].content;
  assert.ok(adult.includes('Adult individual psychology'));
  const teen = buildMessages('My 15 year old teenager is stressed about school', 'en', [], 'child-adolescent')[0].content;
  assert.ok(teen.includes('Adolescent psychology'));
  assert.ok(teen.includes('adolescent’s age') || teen.includes('teenager'));
  const trauma = buildMessages('I keep having flashbacks and nightmares after the accident', 'en', [], 'trauma-grief')[0].content;
  assert.ok(trauma.includes('Trauma and difficult experiences'));
  assert.ok(trauma.includes('nightmares') || trauma.includes('intrusions'));
  const couples = buildMessages('My partner and I keep arguing about everything', 'en', [], 'couples-family')[0].content;
  assert.ok(couples.includes('Couples and family psychology'));
  assert.ok(couples.includes('neutral'));
  const calm = buildMessages('I feel panic before exams', 'en', [], 'sex-therapy')[0].content;
  assert.ok(calm.includes('Anxiety and stress'));
  const general = buildMessages('سلام', 'fa')[0].content;
  assert.equal(general.includes('“'), false);
});

test('the scenario answers are produced through the same Petros gateway call with the specialty prompt', async () => {
  let captured: Record<string, unknown> | null = null;
  const fetcher = (async (_url: string | URL | Request, init?: RequestInit) => {
    captured = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return new Response(
      JSON.stringify({ choices: [{ message: { content: 'می‌شنوم که این روزها سخت است. اگر بخواهی، از یکی از پرسش‌ها شروع کنیم.' } }] }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  }) as typeof fetch;

  const reply = await requestCompanionReply(
    'پدرم شش ماه پیش فوت کرد و هنوز احساس گناه می‌کنم.',
    'fa',
    { config, fetcher, room: 'trauma-grief' },
  );
  assert.equal(reply.kind, 'answer');
  assert.ok(captured);
  const body = captured as { model?: string; messages?: { role: string; content: string }[] };
  assert.equal(body.model, 'petros-auto');
  const system = body.messages?.[0]?.content ?? '';
  assert.ok(system.includes('سوگ و فقدان بزرگسال'));
  assert.ok(system.includes('سلامت') || system.includes('ایمنی'));
  assert.ok(system.includes('دانش زمینه‌ای تخصصی'));
  assert.equal(system.includes('“'), false);
});

test('the knowledge base carries real metadata, cites only official sources and never mixes specialties', () => {
  assert.match(KNOWLEDGE_BASE_VERSION, /^\d{4}\.\d{2}\.\d+$/);
  const ids = new Set<string>();
  const officialHosts = [
    'www.psychiatry.org',
    'icd.who.int',
    'www.who.int',
    'www.nice.org.uk',
  ];
  for (const source of KNOWLEDGE_SOURCES) {
    assert.equal(ids.has(source.id), false, `duplicate ${source.id}`);
    ids.add(source.id);
    assert.ok(source.title.length > 10, source.id);
    assert.ok(source.organization.length > 3, source.id);
    assert.ok(Number.isInteger(source.year) && source.year >= 1990 && source.year <= 2026, source.id);
    assert.ok(['guideline', 'reference', 'manual', 'research'].includes(source.kind), source.id);
    const url = new URL(source.url);
    assert.equal(url.protocol, 'https:', source.id);
    assert.ok(officialHosts.includes(url.host), `${source.id} ${url.host}`);
    assert.ok(source.points.length > 0, source.id);
    assert.ok(source.points.every((point) => point.fa.length > 10 && point.en.length > 10), source.id);
    assert.ok(source.specialtyIds.length > 0, source.id);
  }
  for (const id of SPECIALTY_IDS) {
    assert.ok(retrieveKnowledge(id, 'سلام').length > 0, `${id} has no knowledge`);
    const prompt = knowledgePrompt(id, 'سلام', 'fa');
    assert.ok(prompt);
    assert.ok(prompt!.includes('نسخهٔ'));
  }
  // A child prompt never receives an adult-only source.
  const forChild = retrieveKnowledge('child', 'دارو قرص خواب', 5);
  assert.ok(forChild.length > 0);
  for (const source of forChild) {
    assert.ok(source.specialtyIds.includes('child'));
  }
  assert.equal(
    retrieveKnowledge(null, 'اضطراب', 5).length,
    0,
  );
});

test('session memory never re-asks what was already answered and is absent for a blank history', () => {
  const blank = sessionStateFor('سلام', []);
  assert.equal(blank.age, null);
  assert.equal(sessionStatePrompt(blank, 'fa'), null);

  const history = [
    { role: 'user' as const, content: 'پسرم هشت ساله است و شب‌ها بد می‌خوابد.' },
    { role: 'assistant' as const, content: 'می‌شنوم. آیا در مدرسه هم همین‌طور است؟' },
    { role: 'user' as const, content: 'بله، معلمش از تمرکز گلایه دارد.' },
  ];
  const state = sessionStateFor('چه کار کنم؟', history);
  assert.equal(state.age, 8);
  assert.equal(state.ageGroup, 'child');
  assert.equal(state.themes.sleep, true);
  assert.equal(state.themes.school, true);
  assert.ok(state.askedQuestions.length >= 1);
  const prompt = sessionStatePrompt(state, 'fa')!;
  assert.match(prompt, /سن را دوباره نپرس/);
  assert.match(prompt, /عیناً تکرار نکن/);
  assert.equal(prompt.includes('“'), false);
});

test('age-sensitive safety guards cover diagnosis, medication and child context', () => {
  const state = sessionStateFor('', []);
  assert.equal(safetyFlagsFor('آیا من افسردگی دارم؟', 'individual-therapy', state).diagnosisRequest, true);
  assert.equal(safetyFlagsFor('چه قرصی بخورم؟', 'individual-therapy', state).medicationRequest, true);
  assert.equal(safetyFlagsFor('پسرم رفتار پرخاشگرانه دارد', 'child-adolescent', state).childContext, true);
  const diagnosis = clinicalSafetyFor('آیا من افسردگی دارم؟', 'individual-therapy', state, 'fa');
  assert.match(diagnosis.prompt ?? '', /هرگز نگو او «دارد»/);
  const medication = clinicalSafetyFor('آیا دارو را قطع کنم؟', 'individual-therapy', state, 'en');
  assert.match(medication.prompt ?? '', /never advise starting, stopping or changing a dose/);
  const child = clinicalSafetyFor('پسرم هشت ساله است', 'child-adolescent', sessionStateFor('پسرم هشت ساله است', []), 'en');
  assert.match(child.prompt ?? '', /safeguarding/);
  // A plain message in an adult room adds no guard line.
  assert.equal(clinicalSafetyFor('امروز خیلی خسته‌ام', 'individual-therapy', state, 'fa').prompt, null);
});
