import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { hashCode } from '../server/anonymous.ts';
import { ROOM_IDS } from '../server/rooms.ts';
import worker, { type Env } from './index.ts';

/*
 * The Worker's account, case, sharing and optional Google routes, exercised
 * against the real `worker/schema.sql` in an in-memory SQLite database through
 * a small D1-compatible adapter. This proves the route SQL and the schema fit
 * together; it is not a claim that Cloudflare D1 is connected in production.
 */
const schema = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');

function database() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(schema);
  return {
    sqlite,
    db: {
      prepare(query: string) {
        let values: unknown[] = [];
        const statement = {
          bind(...next: unknown[]) {
            values = next;
            return statement;
          },
          async first<T = Record<string, unknown>>(): Promise<T | null> {
            const row = sqlite.prepare(query).get(...(values as never[])) as T | undefined;
            return row ?? null;
          },
          async all<T = Record<string, unknown>>(): Promise<{ results?: T[] }> {
            return { results: sqlite.prepare(query).all(...(values as never[])) as T[] };
          },
          async run(): Promise<{ success?: boolean }> {
            sqlite.prepare(query).run(...(values as never[]));
            return { success: true };
          },
        };
        return statement;
      },
    },
  };
}

const contactKey = btoa(String.fromCharCode(...new Uint8Array(32).fill(13)));
const envWith = (db: unknown, overrides: Partial<Env> = {}): Env =>
  ({
    DB: db,
    ALLOWED_ORIGIN: 'https://hrshahravi.github.io',
    PETROS_API_KEY: 'test-gateway-key-that-is-long-enough',
    PETROS_MODEL: 'petros-auto',
    GOOGLE_CLIENT_ID: '',
    GOOGLE_CLIENT_SECRET: '',
    CLINIC_API_TOKEN: 'clinic-token-value',
    CLINIC_CONTACT_KEY: contactKey,
    ...overrides,
  }) as unknown as Env;

const cookieFrom = (response: Response, name: string): string => {
  const header = response.headers.get('set-cookie') ?? '';
  const match = new RegExp(`${name}=([^;]+)`).exec(header);
  return match ? `${name}=${match[1]}` : '';
};

const jsonAnswer = (content: string): Response =>
  new Response(JSON.stringify({ choices: [{ message: { content } }] }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });

function stubPetros(
  t: { after: (fn: () => void) => void },
  reply: (body: Record<string, unknown>, call: number) => Response | Promise<Response>,
): { calls: () => number } {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const address = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (address === 'https://aipetros.xyz/v1/chat/completions') {
      calls += 1;
      const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      return reply(body, calls);
    }
    return originalFetch(input, init);
  }) as typeof fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });
  return { calls: () => calls };
}

async function makeSession(
  db: unknown,
  sqlite: DatabaseSync,
  ip: string,
): Promise<{ cookie: string; token: string; userId: string }> {
  const response = await worker.fetch(
    new Request('https://worker.test/session', {
      method: 'POST',
      headers: { 'cf-connecting-ip': ip },
    }),
    envWith(db),
  );
  assert.equal(response.status, 200);
  const cookie = cookieFrom(response, 'rp_session');
  const token = cookie.split('=')[1];
  const row = sqlite
    .prepare('SELECT user_id FROM sessions WHERE token_hash = ?')
    .get(await hashCode(token)) as { user_id: string };
  return { cookie, token, userId: row.user_id };
}

async function chatAs(
  env: Env,
  cookie: string,
  body: Record<string, unknown>,
  ip = '203.0.113.80',
): Promise<Response> {
  return worker.fetch(
    new Request('https://worker.test/chat', {
      method: 'POST',
      headers: {
        cookie,
        'content-type': 'application/json',
        'cf-connecting-ip': ip,
      },
      body: JSON.stringify({ lang: 'fa', ...body }),
    }),
    env,
  );
}

test('anonymous sessions, private case storage and therapist sharing use the schema', async (t) => {
  const originalFetch = globalThis.fetch;
  let gatewayCalls = 0;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const address = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (address === 'https://aipetros.xyz/v1/chat/completions') {
      gatewayCalls += 1;
      assert.equal(String((init?.headers as Record<string, string>).authorization), 'Bearer test-gateway-key-that-is-long-enough');
      assert.equal(String(init?.body ?? '').includes('test-gateway-key'), false);
      return new Response(JSON.stringify({ choices: [{ message: { content: 'پاسخ آزمایشی' } }] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    return originalFetch(input, init);
  }) as typeof fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  const { sqlite, db } = database();
  const env = envWith(db);

  const created = await worker.fetch(
    new Request('https://worker.test/session', {
      method: 'POST',
      headers: { 'cf-connecting-ip': '203.0.113.1' },
    }),
    env,
  );
  assert.equal(created.status, 200);
  const userCookie = cookieFrom(created, 'rp_session');
  assert.match(userCookie, /^rp_session=[a-f0-9]{64}$/);
  const token = userCookie.split('=')[1];
  const session = sqlite
    .prepare('SELECT token_hash, user_id FROM sessions')
    .get() as { token_hash: string; user_id: string };
  assert.notEqual(session.token_hash, token);
  assert.match(session.token_hash, /^[a-f0-9]{64}$/);

  const existing = await worker.fetch(
    new Request('https://worker.test/session', { headers: { cookie: userCookie } }),
    env,
  );
  assert.equal(existing.status, 200);

  const profile = await worker.fetch(
    new Request('https://worker.test/me/profile', {
      method: 'PATCH',
      headers: { cookie: userCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ nickname: 'مهتاب', goals: 'خواب بهتر' }),
    }),
    env,
  );
  assert.equal(profile.status, 200);
  const readProfile = await worker.fetch(
    new Request('https://worker.test/me/profile', { headers: { cookie: userCookie } }),
    env,
  );
  const profileBody = (await readProfile.json()) as {
    profile?: { nickname?: string; goals?: string };
  };
  assert.equal(profileBody.profile?.nickname, 'مهتاب');
  assert.equal(profileBody.profile?.goals, 'خواب بهتر');

  const conversation = await worker.fetch(
    new Request('https://worker.test/me/conversations', {
      method: 'POST',
      headers: { cookie: userCookie, 'content-type': 'application/json' },
      body: JSON.stringify({ room: 'anxiety-stress' }),
    }),
    env,
  );
  assert.equal(conversation.status, 200);
  const conversationBody = (await conversation.json()) as { id?: string };
  const conversationId = conversationBody.id ?? '';
  assert.match(conversationId, /^conv_/);

  const chat = await worker.fetch(
    new Request('https://worker.test/chat', {
      method: 'POST',
      headers: {
        cookie: userCookie,
        'content-type': 'application/json',
        'cf-connecting-ip': '203.0.113.2',
      },
      body: JSON.stringify({
        message: 'امروز کمی مضطربم',
        lang: 'fa',
        room: 'anxiety-stress',
        conversationId,
      }),
    }),
    env,
  );
  assert.equal(chat.status, 200);
  const chatBody = (await chat.json()) as { kind?: string; conversationId?: string };
  assert.equal(chatBody.kind, 'answer');
  assert.equal(chatBody.conversationId, conversationId);

  const messages = await worker.fetch(
    new Request(`https://worker.test/me/conversations/${conversationId}/messages`, {
      headers: { cookie: userCookie },
    }),
    env,
  );
  assert.equal(messages.status, 200);
  const messageBody = (await messages.json()) as { messages?: unknown[] };
  assert.equal(messageBody.messages?.length, 2);

  const summary = await worker.fetch(
    new Request('https://worker.test/me/case/summary', {
      method: 'POST',
      headers: { cookie: userCookie },
    }),
    env,
  );
  assert.equal(summary.status, 200);
  const summaryBody = (await summary.json()) as {
    record?: { id?: string; userReported?: unknown[]; aiInterpretation?: { label?: string } };
  };
  assert.match(summaryBody.record?.id ?? '', /^case_/);
  assert.equal(summaryBody.record?.userReported?.length, 1);
  assert.equal(summaryBody.record?.aiInterpretation?.label, 'ai_interpretation');
  assert.equal(gatewayCalls, 2, 'the chat answer and the case summary both used the Central AI Gateway');

  const accessCode = 'the-clinic-code';
  sqlite
    .prepare(
      'INSERT INTO therapists (id, display_name, directory_id, access_code_hash, created_at) VALUES (?, ?, ?, ?, ?)',
    )
    .run('hatami', 'منیره حاتمی', 'hatami', await hashCode(accessCode), Date.now());

  const therapistLogin = await worker.fetch(
    new Request('https://worker.test/therapist/session', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.3' },
      body: JSON.stringify({ code: accessCode }),
    }),
    env,
  );
  assert.equal(therapistLogin.status, 200);
  const therapistCookie = cookieFrom(therapistLogin, 'rp_therapist');
  assert.match(therapistCookie, /^rp_therapist=[a-f0-9]{64}$/);

  const share = await worker.fetch(
    new Request('https://worker.test/me/shares', {
      method: 'POST',
      headers: { cookie: userCookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        therapistId: 'hatami',
        summaryId: summaryBody.record?.id,
        consent: true,
        includeMessages: true,
      }),
    }),
    env,
  );
  assert.equal(share.status, 200);
  const shareBody = (await share.json()) as { id?: string };
  assert.match(shareBody.id ?? '', /^share_/);

  const cases = await worker.fetch(
    new Request('https://worker.test/therapist/cases', {
      headers: { cookie: therapistCookie },
    }),
    env,
  );
  assert.equal(cases.status, 200);
  const casesBody = (await cases.json()) as {
    cases?: Array<{ shareId?: string; messages?: unknown[]; record?: { userReported?: unknown[] } }>;
  };
  assert.equal(casesBody.cases?.length, 1);
  assert.equal(casesBody.cases?.[0]?.messages?.length, 2);
  const viewed = sqlite
    .prepare("SELECT COUNT(*) AS count FROM share_access_log WHERE action = 'viewed'")
    .get() as { count: number };
  assert.ok(Number(viewed.count) >= 1);

  const revoked = await worker.fetch(
    new Request(`https://worker.test/me/shares/${shareBody.id}`, {
      method: 'DELETE',
      headers: { cookie: userCookie },
    }),
    env,
  );
  assert.equal(revoked.status, 200);
  const afterRevoke = await worker.fetch(
    new Request('https://worker.test/therapist/cases', {
      headers: { cookie: therapistCookie },
    }),
    env,
  );
  assert.equal(((await afterRevoke.json()) as { cases?: unknown[] }).cases?.length, 0);
});

test('Google sign-in stays optional and honest without credentials', async () => {
  const { db } = database();
  const missing = await worker.fetch(
    new Request('https://worker.test/auth/google', {
      headers: { 'cf-connecting-ip': '203.0.113.4' },
    }),
    envWith(db),
  );
  assert.equal(missing.status, 503);
  assert.match(await missing.text(), /ورود با گوگل هنوز تنظیم نشده است/);

  const prepared = await worker.fetch(
    new Request('https://worker.test/auth/google', {
      headers: { 'cf-connecting-ip': '203.0.113.5' },
    }),
    envWith(db, { GOOGLE_CLIENT_ID: 'client-id', GOOGLE_CLIENT_SECRET: 'client-secret' }),
  );
  assert.equal(prepared.status, 302);
  const location = prepared.headers.get('location') ?? '';
  assert.match(location, /^https:\/\/accounts\.google\.com\/o\/oauth2\/v2\/auth\?/);
  assert.match(location, /client_id=client-id/);
  assert.match(cookieFrom(prepared, 'rp_oauth_state'), /^rp_oauth_state=[a-f0-9]+$/);

  const invalid = await worker.fetch(
    new Request('https://worker.test/auth/google/callback?state=wrong&code=one', {
      headers: {
        cookie: cookieFrom(prepared, 'rp_oauth_state'),
        'cf-connecting-ip': '203.0.113.6',
      },
    }),
    envWith(db, { GOOGLE_CLIENT_ID: 'client-id', GOOGLE_CLIENT_SECRET: 'client-secret' }),
  );
  assert.equal(invalid.status, 400);

  // The return target stays inside the app's own base path; the flow remembers
  // the page and the configured app URL instead of the bare origin.
  const nextTarget = encodeURIComponent('https://hrshahravi.github.io/Hamid-ravanplus/#/consult');
  const withNext = await worker.fetch(
    new Request(`https://worker.test/auth/google?next=${nextTarget}`, {
      headers: { 'cf-connecting-ip': '203.0.113.7' },
    }),
    envWith(db, { GOOGLE_CLIENT_ID: 'client-id', GOOGLE_CLIENT_SECRET: 'client-secret' }),
  );
  assert.equal(withNext.status, 302);
  assert.match(withNext.headers.get('set-cookie') ?? '', /rp_oauth_next=/);

  const hostile = await worker.fetch(
    new Request('https://worker.test/auth/google?next=https%3A%2F%2Fevil.example%2Fsteal', {
      headers: { 'cf-connecting-ip': '203.0.113.8' },
    }),
    envWith(db, { GOOGLE_CLIENT_ID: 'client-id', GOOGLE_CLIENT_SECRET: 'client-secret' }),
  );
  assert.equal(hostile.status, 302);
  assert.doesNotMatch(decodeURIComponent(hostile.headers.get('set-cookie') ?? ''), /evil\.example/);
});

test('Google status reports the linked account and logout starts a fresh anonymous session', async () => {
  const { sqlite, db } = database();
  const env = envWith(db);
  const first = await makeSession(db, sqlite, '198.51.100.40');

  const before = await worker.fetch(
    new Request('https://worker.test/auth/status', { headers: { cookie: first.cookie } }),
    env,
  );
  assert.equal(before.status, 200);
  const beforeBody = (await before.json()) as {
    configured?: boolean;
    signedIn?: boolean;
  };
  assert.equal(beforeBody.configured, false);
  assert.equal(beforeBody.signedIn, false);

  sqlite
    .prepare('UPDATE users SET google_sub = ?, email = ?, name = ?, linked_at = ? WHERE id = ?')
    .run('google-sub-status', 'sara@example.com', 'سارا', Date.now(), first.userId);
  const linked = await worker.fetch(
    new Request('https://worker.test/auth/status', { headers: { cookie: first.cookie } }),
    envWith(db, { GOOGLE_CLIENT_ID: 'client-id', GOOGLE_CLIENT_SECRET: 'client-secret' }),
  );
  const linkedBody = (await linked.json()) as {
    configured?: boolean;
    signedIn?: boolean;
    name?: string;
    email?: string;
  };
  assert.equal(linkedBody.configured, true);
  assert.equal(linkedBody.signedIn, true);
  assert.equal(linkedBody.name, 'سارا');
  assert.equal(linkedBody.email, 'sara@example.com');

  const logout = await worker.fetch(
    new Request('https://worker.test/auth/logout', {
      method: 'POST',
      headers: { cookie: first.cookie, 'content-type': 'application/json' },
      body: '{}',
    }),
    env,
  );
  assert.equal(logout.status, 200);
  const fresh = cookieFrom(logout, 'rp_session');
  assert.ok(fresh);
  assert.notEqual(fresh, first.cookie);
  const old = await worker.fetch(
    new Request('https://worker.test/me/profile', { headers: { cookie: first.cookie } }),
    env,
  );
  assert.equal(old.status, 401);
  const freshStatus = await worker.fetch(
    new Request('https://worker.test/auth/status', { headers: { cookie: fresh } }),
    env,
  );
  assert.equal(((await freshStatus.json()) as { signedIn?: boolean }).signedIn, false);
  // Signing out never deletes the Google account or its saved history.
  const kept = sqlite
    .prepare('SELECT google_sub FROM users WHERE id = ?')
    .get(first.userId) as { google_sub?: string } | undefined;
  assert.equal(kept?.google_sub, 'google-sub-status');
});

test('anonymous profile persists, validates input and is isolated between sessions', async () => {
  const { sqlite, db } = database();
  const env = envWith(db);
  const a = await makeSession(db, sqlite, '198.51.100.1');
  const b = await makeSession(db, sqlite, '198.51.100.2');

  const missing = await worker.fetch(new Request('https://worker.test/me/profile'), env);
  assert.equal(missing.status, 401);
  const tampered = await worker.fetch(
    new Request('https://worker.test/me/profile', {
      headers: { cookie: `rp_session=${'f'.repeat(64)}` },
    }),
    env,
  );
  assert.equal(tampered.status, 401);

  const save = await worker.fetch(
    new Request('https://worker.test/me/profile', {
      method: 'PATCH',
      headers: { cookie: a.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        nickname: 'مهتاب',
        age_range: 'بزرگسال',
        goals: 'خواب بهتر',
        extra_field: 'ignored',
      }),
    }),
    env,
  );
  assert.equal(save.status, 200);
  const savedBody = (await save.json()) as { saved?: string[] };
  assert.deepEqual(savedBody.saved?.sort(), ['age_range', 'goals', 'nickname']);

  const readA = await worker.fetch(
    new Request('https://worker.test/me/profile', { headers: { cookie: a.cookie } }),
    env,
  );
  assert.equal(readA.status, 200);
  const profileA = (await readA.json()) as { profile?: Record<string, string | null> };
  assert.equal(profileA.profile?.nickname, 'مهتاب');
  assert.equal(profileA.profile?.age_range, 'بزرگسال');
  assert.equal(profileA.profile?.goals, 'خواب بهتر');

  const readB = await worker.fetch(
    new Request('https://worker.test/me/profile', { headers: { cookie: b.cookie } }),
    env,
  );
  assert.equal(readB.status, 200);
  assert.equal(((await readB.json()) as { profile?: unknown }).profile, null);

  const invalidType = await worker.fetch(
    new Request('https://worker.test/me/profile', {
      method: 'PATCH',
      headers: { cookie: a.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ nickname: 42 }),
    }),
    env,
  );
  assert.equal(invalidType.status, 422);
  const tooLong = await worker.fetch(
    new Request('https://worker.test/me/profile', {
      method: 'PATCH',
      headers: { cookie: a.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ age_range: 'x'.repeat(21) }),
    }),
    env,
  );
  assert.equal(tooLong.status, 422);

  // B's save never changes A's profile.
  await worker.fetch(
    new Request('https://worker.test/me/profile', {
      method: 'PATCH',
      headers: { cookie: b.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ nickname: 'باران' }),
    }),
    env,
  );
  const stillA = await worker.fetch(
    new Request('https://worker.test/me/profile', { headers: { cookie: a.cookie } }),
    env,
  );
  assert.equal(
    ((await stillA.json()) as { profile?: { nickname?: string } }).profile?.nickname,
    'مهتاب',
  );

  // An empty value clears the field.
  await worker.fetch(
    new Request('https://worker.test/me/profile', {
      method: 'PATCH',
      headers: { cookie: a.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ nickname: '' }),
    }),
    env,
  );
  const cleared = await worker.fetch(
    new Request('https://worker.test/me/profile', { headers: { cookie: a.cookie } }),
    env,
  );
  assert.equal(
    ((await cleared.json()) as { profile?: { nickname?: string | null } }).profile?.nickname,
    null,
  );

  // An expired session is rejected.
  sqlite
    .prepare('UPDATE sessions SET expires_at = ? WHERE token_hash = ?')
    .run(Date.now() - 1, await hashCode(a.token));
  const expired = await worker.fetch(
    new Request('https://worker.test/me/profile', { headers: { cookie: a.cookie } }),
    env,
  );
  assert.equal(expired.status, 401);
});

test('all eight rooms keep separate conversations across refreshes, with ownership and deletion', async (t) => {
  const gateway = stubPetros(t, () => jsonAnswer('پاسخ آزمایشی'));
  const { sqlite, db } = database();
  const env = envWith(db);
  const a = await makeSession(db, sqlite, '198.51.100.3');
  const b = await makeSession(db, sqlite, '198.51.100.4');

  const conversationByRoom = new Map<string, string>();
  for (const [index, room] of ROOM_IDS.entries()) {
    const response = await chatAs(
      env,
      a.cookie,
      { message: `پیام ${room}`, lang: 'fa', room },
      `198.51.100.${10 + index}`,
    );
    assert.equal(response.status, 200);
    const body = (await response.json()) as { kind?: string; room?: string; conversationId?: string };
    assert.equal(body.kind, 'answer');
    assert.equal(body.room, room);
    assert.match(body.conversationId ?? '', /^conv_/);
    assert.equal(conversationByRoom.has(body.conversationId ?? ''), false);
    conversationByRoom.set(room, body.conversationId ?? '');
  }
  assert.equal(conversationByRoom.size, 8);
  assert.equal(gateway.calls(), 8);

  const listed = await worker.fetch(
    new Request('https://worker.test/me/conversations', { headers: { cookie: a.cookie } }),
    env,
  );
  assert.equal(listed.status, 200);
  const conversations = ((await listed.json()) as { conversations?: { id: string; room: string | null }[] })
    .conversations ?? [];
  assert.equal(conversations.length, 8);
  assert.deepEqual(
    conversations.map((entry) => entry.room).sort(),
    [...ROOM_IDS].sort(),
  );

  // Every room's messages come back for its owner, including after a fresh request.
  for (const room of ROOM_IDS) {
    const id = conversationByRoom.get(room) ?? '';
    const response = await worker.fetch(
      new Request(`https://worker.test/me/conversations/${id}/messages`, {
        headers: { cookie: a.cookie },
      }),
      env,
    );
    assert.equal(response.status, 200);
    const body = (await response.json()) as {
      messages?: { sender: string; text: string; room: string | null }[];
    };
    assert.equal(body.messages?.length, 2);
    assert.equal(body.messages?.[0].sender, 'user');
    assert.equal(body.messages?.[0].text, `پیام ${room}`);
    assert.equal(body.messages?.[0].room, room);
    assert.equal(body.messages?.[1].text, 'پاسخ آزمایشی');
  }
  const stored = sqlite
    .prepare('SELECT COUNT(*) AS count FROM messages WHERE user_id = ?')
    .get(a.userId) as { count: number };
  assert.equal(Number(stored.count), 16);

  // Another anonymous user sees none of A's conversations and cannot touch them.
  const bListed = await worker.fetch(
    new Request('https://worker.test/me/conversations', { headers: { cookie: b.cookie } }),
    env,
  );
  assert.equal(((await bListed.json()) as { conversations?: unknown[] }).conversations?.length, 0);
  const firstId = conversationByRoom.get('anxiety-stress') ?? '';
  const bReadsA = await worker.fetch(
    new Request(`https://worker.test/me/conversations/${firstId}/messages`, {
      headers: { cookie: b.cookie },
    }),
    env,
  );
  assert.equal(bReadsA.status, 404);
  const bDeletesA = await worker.fetch(
    new Request(`https://worker.test/me/conversations/${firstId}`, {
      method: 'DELETE',
      headers: { cookie: b.cookie },
    }),
    env,
  );
  assert.equal(bDeletesA.status, 404);

  // Reusing another user's conversationId creates B's own conversation; A's stays untouched.
  const bChat = await chatAs(
    env,
    b.cookie,
    { message: 'پیام کاربر دوم', lang: 'fa', room: 'anxiety-stress', conversationId: firstId },
    '198.51.101.1',
  );
  assert.equal(bChat.status, 200);
  const bChatBody = (await bChat.json()) as { conversationId?: string };
  assert.notEqual(bChatBody.conversationId, firstId);
  const aMessagesAfter = await worker.fetch(
    new Request(`https://worker.test/me/conversations/${firstId}/messages`, {
      headers: { cookie: a.cookie },
    }),
    env,
  );
  assert.equal(((await aMessagesAfter.json()) as { messages?: unknown[] }).messages?.length, 2);

  // Deleting one conversation removes only that room's thread and messages.
  const deleted = await worker.fetch(
    new Request(`https://worker.test/me/conversations/${firstId}`, {
      method: 'DELETE',
      headers: { cookie: a.cookie },
    }),
    env,
  );
  assert.equal(deleted.status, 200);
  const gone = await worker.fetch(
    new Request(`https://worker.test/me/conversations/${firstId}/messages`, {
      headers: { cookie: a.cookie },
    }),
    env,
  );
  assert.equal(gone.status, 404);
  const remaining = await worker.fetch(
    new Request('https://worker.test/me/conversations', { headers: { cookie: a.cookie } }),
    env,
  );
  const remainingRows = ((await remaining.json()) as { conversations?: { id: string }[] })
    .conversations ?? [];
  assert.equal(remainingRows.length, 7);
  assert.equal(remainingRows.some((entry) => entry.id === firstId), false);
});

test('case summaries, corrections, consent sharing and therapist revocation are owner-scoped', async (t) => {
  let gatewayFails = false;
  const gateway = stubPetros(t, (body) => {
    if (gatewayFails) return new Response('{}', { status: 400 });
    const messages = body.messages as { content?: string }[] | undefined;
    const text = String(messages?.[1]?.content ?? '');
    if (text.includes('پسرم')) return jsonAnswer('خلاصهٔ آزمایشی کودک');
    return jsonAnswer('خلاصهٔ آزمایشی بزرگسال');
  });
  const { sqlite, db } = database();
  const env = envWith(db);
  const a = await makeSession(db, sqlite, '198.51.100.5');
  const b = await makeSession(db, sqlite, '198.51.100.6');
  const c = await makeSession(db, sqlite, '198.51.100.7');

  await chatAs(env, a.cookie, { message: 'نگران خوابم', room: 'anxiety-stress' }, '198.51.102.1');
  await chatAs(env, b.cookie, { message: 'پسرم شب‌ها نمی‌خوابد', room: 'child-adolescent' }, '198.51.102.2');

  const makeSummary = (cookie: string) =>
    worker.fetch(
      new Request('https://worker.test/me/case/summary', {
        method: 'POST',
        headers: { cookie },
      }),
      env,
    );

  const summaryA1 = await makeSummary(a.cookie);
  assert.equal(summaryA1.status, 200);
  const recordA = ((await summaryA1.json()) as { record?: { id?: string; version?: number } }).record;
  assert.equal(recordA?.version, 1);
  assert.match(recordA?.id ?? '', /^case_/);
  const summaryA2 = await makeSummary(a.cookie);
  assert.equal(((await summaryA2.json()) as { record?: { version?: number } }).record?.version, 2);
  const versions = await worker.fetch(
    new Request('https://worker.test/me/case', { headers: { cookie: a.cookie } }),
    env,
  );
  const caseBody = (await versions.json()) as { record?: { id?: string; version?: number }; versions?: { version: number }[] };
  assert.equal(caseBody.versions?.length, 2);
  assert.equal(caseBody.record?.version, 2);
  assert.ok(caseBody.record?.id);

  const summaryB = await makeSummary(b.cookie);
  assert.equal(summaryB.status, 200);
  const recordB = ((await summaryB.json()) as { record?: { id?: string; version?: number } }).record;
  assert.equal(recordB?.version, 1);
  const summaryC = await makeSummary(c.cookie);
  assert.equal(summaryC.status, 422, 'no visitor messages means no summary');
  assert.equal(gateway.calls(), 5);

  // Corrections require ownership.
  const correctionOwn = await worker.fetch(
    new Request(`https://worker.test/me/case/${recordA?.id}/correction`, {
      method: 'PATCH',
      headers: { cookie: a.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ correction: 'فقط شب‌ها بیدارم' }),
    }),
    env,
  );
  assert.equal(correctionOwn.status, 200);
  const correctionOther = await worker.fetch(
    new Request(`https://worker.test/me/case/${recordA?.id}/correction`, {
      method: 'PATCH',
      headers: { cookie: b.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ correction: 'دست‌کاری' }),
    }),
    env,
  );
  assert.equal(correctionOther.status, 404);

  // A failed gateway call saves no summary version.
  await chatAs(env, c.cookie, { message: 'پیام برای خلاصه', room: null }, '198.51.102.3');
  const beforeFailure = (
    sqlite.prepare('SELECT COUNT(*) AS count FROM case_summaries WHERE user_id = ?').get(c.userId) as {
      count: number;
    }
  ).count;
  gatewayFails = true;
  const failedSummary = await makeSummary(c.cookie);
  assert.equal(failedSummary.status, 503);
  const afterFailure = (
    sqlite.prepare('SELECT COUNT(*) AS count FROM case_summaries WHERE user_id = ?').get(c.userId) as {
      count: number;
    }
  ).count;
  assert.equal(Number(afterFailure), Number(beforeFailure));
  gatewayFails = false;

  // Seed rows with empty hashes: any directory colleague can receive a share,
  // while portal login needs a provisioned code.
  sqlite
    .prepare(
      'INSERT INTO therapists (id, display_name, directory_id, access_code_hash, created_at) VALUES (?, ?, ?, ?, ?)',
    )
    .run('hatami', 'منیره حاتمی', 'hatami', '', Date.now());
  sqlite
    .prepare(
      'INSERT INTO therapists (id, display_name, directory_id, access_code_hash, created_at) VALUES (?, ?, ?, ?, ?)',
    )
    .run('dana', 'مریم دانا', 'dana', '', Date.now());

  const shareNoConsent = await worker.fetch(
    new Request('https://worker.test/me/shares', {
      method: 'POST',
      headers: { cookie: a.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ therapistId: 'hatami', summaryId: recordA?.id }),
    }),
    env,
  );
  assert.equal(shareNoConsent.status, 422);
  const shareOtherSummary = await worker.fetch(
    new Request('https://worker.test/me/shares', {
      method: 'POST',
      headers: { cookie: a.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ therapistId: 'hatami', summaryId: recordB?.id, consent: true }),
    }),
    env,
  );
  assert.equal(shareOtherSummary.status, 404);
  const shareUnknownTherapist = await worker.fetch(
    new Request('https://worker.test/me/shares', {
      method: 'POST',
      headers: { cookie: a.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ therapistId: 'nobody', summaryId: recordA?.id, consent: true }),
    }),
    env,
  );
  assert.equal(shareUnknownTherapist.status, 404);

  const shareA = await worker.fetch(
    new Request('https://worker.test/me/shares', {
      method: 'POST',
      headers: { cookie: a.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        therapistId: 'hatami',
        summaryId: recordA?.id,
        consent: true,
        includeMessages: true,
      }),
    }),
    env,
  );
  assert.equal(shareA.status, 200);
  const shareAId = ((await shareA.json()) as { id?: string }).id ?? '';

  const shareBNoGuardian = await worker.fetch(
    new Request('https://worker.test/me/shares', {
      method: 'POST',
      headers: { cookie: b.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ therapistId: 'dana', summaryId: recordB?.id, consent: true }),
    }),
    env,
  );
  assert.equal(shareBNoGuardian.status, 422);
  const shareB = await worker.fetch(
    new Request('https://worker.test/me/shares', {
      method: 'POST',
      headers: { cookie: b.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({
        therapistId: 'dana',
        summaryId: recordB?.id,
        consent: true,
        guardianConsent: true,
      }),
    }),
    env,
  );
  assert.equal(shareB.status, 200);

  // Provision real access codes and sign both therapists in.
  const code1 = 'clinic-code-hatami';
  const code2 = 'clinic-code-dana';
  sqlite
    .prepare('UPDATE therapists SET access_code_hash = ? WHERE id = ?')
    .run(await hashCode(code1), 'hatami');
  sqlite
    .prepare('UPDATE therapists SET access_code_hash = ? WHERE id = ?')
    .run(await hashCode(code2), 'dana');
  const login = async (code: string, ip: string) => {
    const response = await worker.fetch(
      new Request('https://worker.test/therapist/session', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip },
        body: JSON.stringify({ code }),
      }),
      env,
    );
    assert.equal(response.status, 200);
    return cookieFrom(response, 'rp_therapist');
  };
  const therapistA = await login(code1, '198.51.103.1');
  const therapistB = await login(code2, '198.51.103.2');
  const noTherapist = await worker.fetch(
    new Request('https://worker.test/therapist/cases'),
    env,
  );
  assert.equal(noTherapist.status, 401);
  const badCode = await worker.fetch(
    new Request('https://worker.test/therapist/session', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'cf-connecting-ip': '198.51.103.3' },
      body: JSON.stringify({ code: 'wrong-access-code' }),
    }),
    env,
  );
  assert.equal(badCode.status, 401);

  const casesA = await worker.fetch(
    new Request('https://worker.test/therapist/cases', { headers: { cookie: therapistA } }),
    env,
  );
  const casesABody = (await casesA.json()) as {
    cases?: { shareId: string; messages?: { text: string }[]; record: { userReported: { text: string }[] } }[];
  };
  assert.equal(casesABody.cases?.length, 1);
  assert.equal(casesABody.cases?.[0].record.userReported[0].text, 'نگران خوابم');
  assert.equal(casesABody.cases?.[0].messages?.length, 2);
  const casesB = await worker.fetch(
    new Request('https://worker.test/therapist/cases', { headers: { cookie: therapistB } }),
    env,
  );
  const casesBBody = (await casesB.json()) as {
    cases?: { messages?: unknown[]; record: { userReported: { text: string }[] } }[];
  };
  assert.equal(casesBBody.cases?.length, 1);
  assert.equal(casesBBody.cases?.[0].record.userReported[0].text, 'پسرم شب‌ها نمی‌خوابد');
  assert.equal(casesBBody.cases?.[0].messages, undefined);

  // Expiry hides the share; revocation takes effect immediately and is logged.
  sqlite
    .prepare('UPDATE case_shares SET expires_at = ? WHERE id = ?')
    .run(Date.now() - 1, shareAId);
  const expiredCases = await worker.fetch(
    new Request('https://worker.test/therapist/cases', { headers: { cookie: therapistA } }),
    env,
  );
  assert.equal(((await expiredCases.json()) as { cases?: unknown[] }).cases?.length, 0);
  sqlite.prepare('UPDATE case_shares SET expires_at = NULL WHERE id = ?').run(shareAId);

  const revokeOther = await worker.fetch(
    new Request(`https://worker.test/me/shares/${shareAId}`, {
      method: 'DELETE',
      headers: { cookie: b.cookie },
    }),
    env,
  );
  assert.equal(revokeOther.status, 404);
  const revokeOwn = await worker.fetch(
    new Request(`https://worker.test/me/shares/${shareAId}`, {
      method: 'DELETE',
      headers: { cookie: a.cookie },
    }),
    env,
  );
  assert.equal(revokeOwn.status, 200);
  const afterRevoke = await worker.fetch(
    new Request('https://worker.test/therapist/cases', { headers: { cookie: therapistA } }),
    env,
  );
  assert.equal(((await afterRevoke.json()) as { cases?: unknown[] }).cases?.length, 0);
  const revokedLogs = sqlite
    .prepare("SELECT action FROM share_access_log WHERE share_id = ? ORDER BY accessed_at")
    .all(shareAId) as { action: string }[];
  assert.ok(revokedLogs.some((row) => row.action === 'revoked'));

  // Deleting one user's case file removes only their records and shares.
  const deleteCaseB = await worker.fetch(
    new Request('https://worker.test/me/case', { method: 'DELETE', headers: { cookie: b.cookie } }),
    env,
  );
  assert.equal(deleteCaseB.status, 200);
  const danaAfter = await worker.fetch(
    new Request('https://worker.test/therapist/cases', { headers: { cookie: therapistB } }),
    env,
  );
  assert.equal(((await danaAfter.json()) as { cases?: unknown[] }).cases?.length, 0);
  const aCaseStill = await worker.fetch(
    new Request('https://worker.test/me/case', { headers: { cookie: a.cookie } }),
    env,
  );
  assert.ok(((await aCaseStill.json()) as { record?: unknown }).record);
});

test('account export and deletion are owner-scoped and remove every record of the account', async (t) => {
  stubPetros(t, () => jsonAnswer('پاسخ آزمایشی'));
  const { sqlite, db } = database();
  const env = envWith(db);
  const a = await makeSession(db, sqlite, '198.51.100.9');
  const b = await makeSession(db, sqlite, '198.51.100.10');

  await worker.fetch(
    new Request('https://worker.test/me/profile', {
      method: 'PATCH',
      headers: { cookie: a.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ nickname: 'مهتاب', goals: 'خواب بهتر' }),
    }),
    env,
  );
  await chatAs(env, a.cookie, { message: 'پیام خصوصی من', room: 'individual-therapy' }, '198.51.104.1');
  await chatAs(env, b.cookie, { message: 'پیام کاربر دیگر', room: 'trauma-grief' }, '198.51.104.2');
  const summary = await worker.fetch(
    new Request('https://worker.test/me/case/summary', {
      method: 'POST',
      headers: { cookie: a.cookie },
    }),
    env,
  );
  assert.equal(summary.status, 200);

  const exported = await worker.fetch(
    new Request('https://worker.test/me/export', { headers: { cookie: a.cookie } }),
    env,
  );
  assert.equal(exported.status, 200);
  const exportBody = (await exported.json()) as {
    profile?: { nickname?: string } | null;
    conversations?: unknown[];
    messages?: { text: string }[];
    cases?: unknown[];
  };
  assert.equal(exportBody.profile?.nickname, 'مهتاب');
  assert.equal(exportBody.conversations?.length, 1);
  assert.equal(exportBody.messages?.length, 2);
  assert.equal(exportBody.messages?.[0].text, 'پیام خصوصی من');
  assert.equal(exportBody.cases?.length, 1);

  const exportedB = await worker.fetch(
    new Request('https://worker.test/me/export', { headers: { cookie: b.cookie } }),
    env,
  );
  const exportBodyB = (await exportedB.json()) as { messages?: { text: string }[] };
  assert.equal(exportBodyB.messages?.length, 2);
  assert.equal(exportBodyB.messages?.[1].text, 'پاسخ آزمایشی');
  assert.equal(exportBody.messages?.some((message) => message.text === 'پیام کاربر دیگر'), false);

  const deleted = await worker.fetch(
    new Request('https://worker.test/me/account', {
      method: 'DELETE',
      headers: { cookie: a.cookie },
    }),
    env,
  );
  assert.equal(deleted.status, 200);
  assert.match(deleted.headers.get('set-cookie') ?? '', /rp_session=;.*Max-Age=0/);

  for (const table of ['profiles', 'conversations', 'messages', 'case_summaries', 'sessions']) {
    const row = sqlite
      .prepare(`SELECT COUNT(*) AS count FROM ${table} WHERE user_id = ?`)
      .get(a.userId) as { count: number };
    assert.equal(Number(row.count), 0, `${table} has no row for deleted account`);
  }
  const oldUser = sqlite.prepare('SELECT id FROM users WHERE id = ?').get(a.userId);
  assert.equal(oldUser, undefined);
  const oldCookie = await worker.fetch(
    new Request('https://worker.test/me/profile', { headers: { cookie: a.cookie } }),
    env,
  );
  assert.equal(oldCookie.status, 401);

  const bProfile = await worker.fetch(
    new Request('https://worker.test/me/profile', { headers: { cookie: b.cookie } }),
    env,
  );
  assert.equal(bProfile.status, 200);
  const bMessages = sqlite
    .prepare('SELECT COUNT(*) AS count FROM messages WHERE user_id = ?')
    .get(b.userId) as { count: number };
  assert.equal(Number(bMessages.count), 2);
});

test('state-changing requests from a foreign origin are refused while same-origin ones pass', async () => {
  const { db } = database();
  const env = envWith(db);
  const foreign = await worker.fetch(
    new Request('https://worker.test/session', {
      method: 'POST',
      headers: { origin: 'https://evil.example', 'cf-connecting-ip': '198.51.105.1' },
    }),
    env,
  );
  assert.equal(foreign.status, 403);
  assert.equal(((await foreign.json()) as { kind?: string }).kind, 'forbidden');

  const allowed = await worker.fetch(
    new Request('https://worker.test/session', {
      method: 'POST',
      headers: { origin: 'https://hrshahravi.github.io', 'cf-connecting-ip': '198.51.105.2' },
    }),
    env,
  );
  assert.equal(allowed.status, 200);
  const self = await worker.fetch(
    new Request('https://worker.test/session', {
      method: 'POST',
      headers: { origin: 'https://worker.test', 'cf-connecting-ip': '198.51.105.3' },
    }),
    env,
  );
  assert.equal(self.status, 200);
  const read = await worker.fetch(
    new Request('https://worker.test/health', { headers: { origin: 'https://evil.example' } }),
    env,
  );
  assert.equal(read.status, 200);
});

test('Google sign-in uses PKCE, requires a verified email and rotates the session token', async (t) => {
  const originalFetch = globalThis.fetch;
  const calls: { url: string; body: string }[] = [];
  let verified = true;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const address = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    calls.push({ url: address, body: String(init?.body ?? '') });
    if (address === 'https://oauth2.googleapis.com/token') {
      return new Response(JSON.stringify({ access_token: 'google-access-token' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (address === 'https://openidconnect.googleapis.com/v1/userinfo') {
      return new Response(
        JSON.stringify({
          sub: 'google-sub-live',
          email: 'nazanin@example.com',
          email_verified: verified,
          name: 'نازنین',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }
    return originalFetch(input, init);
  }) as typeof fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  const { sqlite, db } = database();
  const env = envWith(db, { GOOGLE_CLIENT_ID: 'client-id', GOOGLE_CLIENT_SECRET: 'client-secret' });
  const start = await worker.fetch(
    new Request('https://worker.test/auth/google?next=https%3A%2F%2Fhrshahravi.github.io%2FHamid-ravanplus%2F', {
      headers: { 'cf-connecting-ip': '198.51.106.1' },
    }),
    env,
  );
  assert.equal(start.status, 302);
  const target = new URL(start.headers.get('location') ?? '');
  assert.equal(target.searchParams.get('code_challenge_method'), 'S256');
  assert.match(target.searchParams.get('code_challenge') ?? '', /^[A-Za-z0-9_-]{43}$/);
  const stateCookie = cookieFrom(start, 'rp_oauth_state');
  const verifierCookie = cookieFrom(start, 'rp_oauth_verifier');
  const state = stateCookie.split('=')[1] ?? '';
  const verifier = verifierCookie.split('=')[1] ?? '';
  assert.match(state, /^[a-f0-9]{32}$/);
  assert.match(verifier, /^[a-f0-9]{64}$/);
  assert.notEqual(target.searchParams.get('code_challenge'), verifier);

  const anon = await makeSession(db, sqlite, '198.51.106.2');
  const callback = await worker.fetch(
    new Request(`https://worker.test/auth/google/callback?state=${state}&code=auth-code`, {
      headers: {
        cookie: `${stateCookie}; ${verifierCookie}; ${anon.cookie}`,
        'cf-connecting-ip': '198.51.106.3',
      },
    }),
    env,
  );
  assert.equal(callback.status, 302);
  assert.equal(
    callback.headers.get('location'),
    'https://hrshahravi.github.io/Hamid-ravanplus/',
  );
  const tokenCall = calls.find((call) => call.url === 'https://oauth2.googleapis.com/token');
  assert.ok(tokenCall);
  assert.equal(new URLSearchParams(tokenCall.body).get('code_verifier'), verifier);

  const rotated = cookieFrom(callback, 'rp_session');
  assert.ok(rotated);
  assert.notEqual(rotated, anon.cookie);
  const oldSession = await worker.fetch(
    new Request('https://worker.test/me/profile', { headers: { cookie: anon.cookie } }),
    env,
  );
  assert.equal(oldSession.status, 401, 'the pre-sign-in session token is retired');

  const status = await worker.fetch(
    new Request('https://worker.test/auth/status', { headers: { cookie: rotated } }),
    env,
  );
  const statusBody = (await status.json()) as {
    signedIn?: boolean;
    name?: string;
    email?: string;
  };
  assert.equal(statusBody.signedIn, true);
  assert.equal(statusBody.email, 'nazanin@example.com');
  assert.equal(statusBody.name, 'نازنین');
  const linked = sqlite
    .prepare('SELECT id, google_sub FROM users WHERE google_sub = ?')
    .get('google-sub-live') as { id: string; google_sub: string } | undefined;
  assert.equal(linked?.id, anon.userId, 'the anonymous history stays on the linked account');

  // An unverified Google email changes no account.
  verified = false;
  const start2 = await worker.fetch(
    new Request('https://worker.test/auth/google', {
      headers: { 'cf-connecting-ip': '198.51.106.4' },
    }),
    env,
  );
  const state2 = cookieFrom(start2, 'rp_oauth_state');
  const verifier2 = cookieFrom(start2, 'rp_oauth_verifier');
  const callback2 = await worker.fetch(
    new Request(
      `https://worker.test/auth/google/callback?state=${state2.split('=')[1]}&code=second-code`,
      { headers: { cookie: `${state2}; ${verifier2}`, 'cf-connecting-ip': '198.51.106.5' } },
    ),
    env,
  );
  assert.equal(callback2.status, 403);
  assert.match(await callback2.text(), /تأیید نشده/);
});

test('the session endpoint rate-limits repeated requests from one address', async () => {
  const { db } = database();
  const env = envWith(db);
  let last = 0;
  for (let index = 0; index < 11; index += 1) {
    const response = await worker.fetch(
      new Request('https://worker.test/session', {
        method: 'POST',
        headers: { 'cf-connecting-ip': '198.51.107.1' },
      }),
      env,
    );
    last = response.status;
  }
  assert.equal(last, 429);
});

test('the optional Google merge only works for the anonymous session that owns it', async () => {
  const { sqlite, db } = database();
  const env = envWith(db);
  const a = await makeSession(db, sqlite, '198.51.100.8');
  const targetId = 'anon_google_target';
  const now = Date.now();
  sqlite
    .prepare('INSERT INTO users (id, google_sub, email, name, created_at, linked_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(targetId, 'google-sub-1', 'target@example.com', 'Target', now, now);
  sqlite
    .prepare(
      'INSERT INTO conversations (id, user_id, room, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
    )
    .run('conv_merge', a.userId, 'anxiety-stress', now, now);
  sqlite
    .prepare(
      'INSERT INTO messages (id, conversation_id, user_id, sender, text, room, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    )
    .run('msg_merge', 'conv_merge', a.userId, 'user', 'پیام ادغام', 'anxiety-stress', now);
  const mergeToken = 'c'.repeat(64);
  sqlite
    .prepare(
      'INSERT INTO account_merge_requests (token_hash, anonymous_id, target_id, expires_at) VALUES (?, ?, ?, ?)',
    )
    .run(await hashCode(mergeToken), a.userId, targetId, now + 600_000);
  const link = mergeToken;

  const forged = await worker.fetch(
    new Request('https://worker.test/auth/google/merge', {
      method: 'POST',
      headers: {
        cookie: `rp_link=${link}`,
        'content-type': 'application/x-www-form-urlencoded',
      },
      body: 'confirm=yes',
    }),
    env,
  );
  assert.equal(forged.status, 400);
  const stillThere = sqlite
    .prepare('SELECT id FROM users WHERE id = ?')
    .get(a.userId) as { id: string } | undefined;
  assert.equal(stillThere?.id, a.userId);

  const merged = await worker.fetch(
    new Request('https://worker.test/auth/google/merge', {
      method: 'POST',
      headers: {
        cookie: `rp_session=${a.token}; rp_link=${link}`,
        'content-type': 'application/x-www-form-urlencoded',
      },
      body: 'confirm=yes',
    }),
    env,
  );
  assert.equal(merged.status, 302);
  const moved = sqlite
    .prepare('SELECT user_id FROM conversations WHERE id = ?')
    .get('conv_merge') as { user_id: string };
  assert.equal(moved.user_id, targetId);
  const movedMsg = sqlite
    .prepare('SELECT user_id FROM messages WHERE id = ?')
    .get('msg_merge') as { user_id: string };
  assert.equal(movedMsg.user_id, targetId);
  const oldUser = sqlite.prepare('SELECT id FROM users WHERE id = ?').get(a.userId);
  assert.equal(oldUser, undefined);
});
