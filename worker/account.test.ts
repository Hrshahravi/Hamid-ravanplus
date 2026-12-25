import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { hashCode } from '../server/anonymous.ts';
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
    AIGAMERIA_API_KEY: 'test-gateway-key-that-is-long-enough',
    AIGAMERIA_MODEL: 'petros-auto',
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

test('anonymous sessions, private case storage and therapist sharing use the schema', async (t) => {
  const originalFetch = globalThis.fetch;
  let gatewayCalls = 0;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const address = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (address === 'https://aigameria.com/v1/chat/completions') {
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
});
