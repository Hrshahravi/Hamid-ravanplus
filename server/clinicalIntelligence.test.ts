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
import { chronologicalHistoryFromRows, sessionStateFor, sessionStatePrompt } from './sessionState';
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
});

test('all eight specialty configurations are reachable and their knowledge depth is present', () => {
  const reached = new Map<string, string>();
  const cases: { expected: string; room: string; text: string }[] = [
    { expected: 'adult-individual', room: 'individual-therapy', text: 'این هفته حالم گرفته و به یک قدم کوچک فکر می‌کنم.' },
    { expected: 'child', room: 'child-adolescent', text: 'دختر هفت ساله‌ام در املا تمرکز ندارد و معلمش نگران است.' },
    { expected: 'adolescent', room: 'child-adolescent', text: 'نوجوان پانزده ساله‌ام از مدرسه می‌ترسد و شب‌ها خوابش نمی‌برد.' },
    { expected: 'adult-grief', room: 'trauma-grief', text: 'پدرم شش ماه پیش فوت کرد و هنوز احساس گناه می‌کنم.' },
    { expected: 'child-grief', room: 'child-adolescent', text: 'پسرم هشت ساله است و مادرش را از دست داده؛ شب‌ها نمی‌خوابد.' },
    { expected: 'anxiety-stress', room: 'anxiety-stress', text: 'هر وقت از خانه بیرون می‌روم اضطراب شدید می‌گیرم.' },
    { expected: 'trauma', room: 'trauma-grief', text: 'بعد از تصادف کابوس و فلش‌بک دارم.' },
    { expected: 'couples-family', room: 'couples-family', text: 'با همسرم سر تربیت فرزندمان مدام دعوا می‌کنیم.' },
  ];
  for (const entry of cases) {
    const route = routeSpecialty({ room: entry.room, text: entry.text });
    assert.equal(route.specialtyId, entry.expected, `${entry.room}: ${entry.text}`);
    reached.set(route.specialtyId ?? '', entry.room);
  }
  assert.equal(reached.size, 8);
  assert.deepEqual([...reached.keys()].sort(), [...SPECIALTY_IDS].sort());

  const adultGrief = specialtyById('adult-grief');
  for (const id of ['dsm5tr', 'icd11', 'nice-ng116', 'who-stress', 'who-pfa']) {
    assert.ok(adultGrief?.knowledgeIds.includes(id), `adult-grief missing ${id}`);
  }
  const child = specialtyById('child');
  for (const id of ['nice-ng87', 'nice-cg158', 'nice-ng26']) {
    assert.ok(child?.knowledgeIds.includes(id), `child missing ${id}`);
  }
  for (const id of ['nice-ng87', 'nice-cg158', 'who-stress', 'who-pfa']) {
    assert.ok(KNOWLEDGE_SOURCES.some((source) => source.id === id), `knowledge missing ${id}`);
  }
  const childGrief = specialtyById('child-grief');
  assert.ok((childGrief?.ageBands?.length ?? 0) >= 4);
  assert.ok((child?.ageBands?.length ?? 0) >= 2);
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

test('child-grief carries developmental-stage guidance and keeps the sub-specialty on follow-up turns', () => {
  const first = 'پسرم هشت ساله است و مادرش را از دست داده است.';
  const system = buildMessages(first, 'fa', [], 'child-adolescent')[0].content;
  assert.ok(system.includes('راهنمای متناسب با مرحلهٔ رشدی'));
  assert.ok(system.includes('0–3'));
  assert.ok(system.includes('4–6'));
  assert.ok(system.includes('7–11'));
  assert.ok(system.includes('12–18'));
  assert.ok(system.includes('تفکر جادویی'));
  assert.ok(system.includes('اضطراب جدایی'));
  // A follow-up with no age or loss in its own words still routes to child grief.
  const route = routeSpecialty({
    room: 'child-adolescent',
    text: 'چه کار کنم؟',
    history: [{ role: 'user', content: first }],
  });
  assert.equal(route.specialtyId, 'child-grief');
  const followUp = buildMessages(
    'چه کار کنم؟',
    'fa',
    [{ role: 'user', content: first }, { role: 'assistant', content: 'می‌شنوم. شب‌ها چطور است؟' }],
    'child-adolescent',
  )[0].content;
  assert.ok(followUp.includes('سوگ کودک و نوجوان'));
});

test('focused cue lines add depth without changing the specialty or labelling the child', () => {
  const attention = buildMessages(
    'دختر هفت ساله‌ام در املا تمرکز ندارد و معلمش نگران است.',
    'fa',
    [],
    'child-adolescent',
  )[0].content;
  assert.ok(attention.includes('سرنخ توجه یا یادگیری'));
  assert.ok(attention.includes('ADHD'));
  assert.ok(attention.includes('هرگز برچسب ADHD یا اختلال یادگیری نده'));
  assert.ok(attention.includes('تاریخچهٔ رشدی'));

  const bullying = buildMessages('در مدرسه او را مسخره می‌کنند و زورگویی شده است.', 'fa', [], 'child-adolescent')[0].content;
  assert.ok(bullying.includes('سرنخ همسالان یا زورگویی'));

  const prolonged = buildMessages('بیش از یک سال است که سوگ پدرم طولانی شده و نمی‌توانم ادامه بدهم.', 'fa', [], 'trauma-grief')[0].content;
  assert.ok(prolonged.includes('سرنخ سوگ'));
  assert.ok(prolonged.includes('تشخیص نده'));

  const anticipatory = buildMessages('مادرم در حال مرگ است و از پیش از مرگ می‌ترسم.', 'fa', [], 'trauma-grief')[0].content;
  assert.ok(anticipatory.includes('سرنخ سوگ'));
  assert.ok(anticipatory.includes('خداحافظی'));

  const panic = buildMessages('حمله عصبی می‌گیرم و قلبم تند می‌شود.', 'fa', [], 'anxiety-stress')[0].content;
  assert.ok(panic.includes('سرنخ پنیک'));
  assert.ok(panic.includes('علائم هشدار پزشکی'));
});

test('text and streaming voice share one deterministic clinical prompt', () => {
  const history = [{ role: 'user' as const, content: 'بیش از یک سال است سوگ مادرم ادامه دارد.' }];
  const a = buildMessages('هنوز احساس گناه می‌کنم.', 'fa', history, 'trauma-grief');
  const b = buildMessages('هنوز احساس گناه می‌کنم.', 'fa', history, 'trauma-grief');
  assert.deepEqual(a, b);
  assert.ok(a[0].content.includes('سوگ و فقدان بزرگسال'));
  assert.ok(a[0].content.includes('سرنخ سوگ'));
  assert.ok(a[0].content.includes('دانش زمینه‌ای تخصصی'));
  // The shared rules now separate screening from diagnosis and keep replies concise.
  assert.ok(a[0].content.includes('screening and preparation for care, not a diagnostic assessment'));
  assert.ok(a[0].content.includes('at most one focused question'));
});

test('older session history keeps specialty and memory while the model still gets only six turns', () => {
  const contextHistory = [
    { role: 'user' as const, content: 'پسرم هشت ساله است و مادرش را از دست داده است.' },
    ...Array.from({ length: 8 }, (_, index) => [
      { role: (index % 2 === 0 ? 'assistant' : 'user') as 'assistant' | 'user', content: `turn ${index}` },
    ]).flat(),
  ];
  const recent = contextHistory.slice(-6);
  const messages = buildMessages('چه کار کنم؟', 'fa', recent, 'child-adolescent', contextHistory);
  const system = messages[0].content;
  assert.ok(system.includes('سوگ کودک و نوجوان'));
  assert.ok(system.includes('راهنمای متناسب با مرحلهٔ رشدی'));
  assert.ok(system.includes('سن گفته‌شده: 8 سال'));
  // Six recent turns plus the new message; the older context never enlarges the prompt history.
  assert.equal(messages.length, 1 + 6 + 1);
  const state = sessionStateFor('چه کار کنم؟', contextHistory);
  assert.equal(state.userTurns >= 2, true);
  const prompt = sessionStatePrompt(state, 'fa') ?? '';
  assert.match(prompt, /ناسازگار/);
});

test('stored conversation rows become chronological bounded session history', () => {
  const rows = [
    { sender: 'companion', text: 'پاسخ دوم' },
    { sender: 'user', text: 'پسرم هشت ساله است و مادرش را از دست داده.' },
    { sender: 'companion', text: 'پاسخ اول' },
    { sender: 'user', text: 'x'.repeat(900) },
  ];
  const history = chronologicalHistoryFromRows(rows);
  assert.deepEqual(
    history.map((turn) => turn.role),
    ['user', 'assistant', 'user', 'assistant'],
  );
  assert.equal(history[0].content.length, 600);
  assert.equal(history[2].content, 'پسرم هشت ساله است و مادرش را از دست داده.');
  assert.equal(history[3].content, 'پاسخ دوم');
  assert.deepEqual(chronologicalHistoryFromRows(null), []);
  assert.deepEqual(chronologicalHistoryFromRows([]), []);
  // A stored child-loss row keeps child grief routing on a later blank turn.
  const route = routeSpecialty({
    room: 'child-adolescent',
    text: 'چه کار کنم؟',
    history,
  });
  assert.equal(route.specialtyId, 'child-grief');
});
