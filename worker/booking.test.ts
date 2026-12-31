import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker, { type Env } from './index.ts';

/*
 * The Worker's booking contract, exercised in Node against a tiny in-memory D1
 * stand-in. This proves the route's own validation, sealing and access checks;
 * it is not a claim that the live D1 binding is connected.
 */
class StubDb {
  rows = new Map<string, Record<string, unknown>>();

  prepare(sql: string) {
    const db = this;
    const normalized = sql.replace(/\s+/g, ' ').trim();
    let values: unknown[] = [];
    const statement = {
      bind(...next: unknown[]) {
        values = next;
        return statement;
      },
      async first<T = Record<string, unknown>>(): Promise<T | null> {
        if (normalized.startsWith('SELECT reference FROM booking_requests')) {
          const reference = String(values[0]);
          return db.rows.has(reference) ? ({ reference } as unknown as T) : null;
        }
        if (normalized.startsWith('SELECT contact FROM booking_requests')) {
          const row = db.rows.get(String(values[0]));
          return row ? ({ contact: row.contact } as unknown as T) : null;
        }
        if (
          normalized.startsWith('SELECT reference, therapist_id') &&
          normalized.includes('WHERE reference = ?')
        ) {
          const row = db.rows.get(String(values[0]));
          return row ? ({ ...row } as unknown as T) : null;
        }
        return null;
      },
      async all<T = Record<string, unknown>>(): Promise<{ results?: T[] }> {
        if (normalized.includes('FROM booking_requests ORDER BY')) {
          const rows = Array.from(db.rows.values())
            .map((row) => ({ ...row }))
            .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
          return { results: rows as unknown as T[] };
        }
        return { results: [] };
      },
      async run(): Promise<{ success?: boolean }> {
        if (normalized.startsWith('INSERT INTO booking_requests')) {
          const [
            reference,
            therapistId,
            therapistNameFa,
            mode,
            date,
            windowSlot,
            createdAt,
            updatedAt,
            contact,
          ] = values;
          db.rows.set(String(reference), {
            reference,
            therapist_id: therapistId,
            therapist_name_fa: therapistNameFa,
            mode,
            date,
            window: windowSlot,
            status: 'pending-confirmation',
            created_at: createdAt,
            updated_at: updatedAt,
            contact,
          });
          return { success: true };
        }
        if (normalized.startsWith('UPDATE booking_requests')) {
          const [status, updatedAt, reference] = values;
          const row = db.rows.get(String(reference));
          if (row) {
            row.status = status;
            row.updated_at = updatedAt;
          }
          return { success: true };
        }
        return { success: true };
      },
    };
    return statement;
  }
}

const contactKey = btoa(String.fromCharCode(...new Uint8Array(32).fill(11)));
const payload = {
  therapistId: 'hatami',
  therapistNameFa: 'منیره حاتمی',
  mode: 'in-person',
  date: '1405/09/22',
  window: '۹ تا ۱۱',
  fullName: 'کاربر آزمایشی',
  mobile: '09123456789',
};

function environment(db: StubDb | undefined): Env {
  return {
    DB: db as unknown as Env['DB'],
    ALLOWED_ORIGIN: 'https://hrshahravi.github.io',
    CLINIC_API_TOKEN: 'clinic-token-value',
    CLINIC_CONTACT_KEY: contactKey,
  };
}

test('a visitor posts a sealed request and the clinic list carries no contact details', async () => {
  const db = new StubDb();
  const env = environment(db);
  const created = await worker.fetch(
    new Request('https://worker.test/api/requests', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'cf-connecting-ip': '198.51.100.1' },
      body: JSON.stringify(payload),
    }),
    env,
  );
  assert.equal(created.status, 201);
  const createdBody = (await created.json()) as {
    request?: { reference?: string; status?: string };
  };
  assert.match(createdBody.request?.reference ?? '', /^RP-\d{4}-\d{4}$/);
  assert.equal(createdBody.request?.status, 'pending-confirmation');
  const reference = createdBody.request?.reference ?? '';

  const stored = db.rows.get(reference);
  assert.ok(stored);
  assert.notEqual(stored?.contact, JSON.stringify({ fullName: payload.fullName, mobile: payload.mobile }));
  assert.equal(String(stored?.contact).includes(payload.mobile), false);

  const unauthorized = await worker.fetch(
    new Request('https://worker.test/api/requests', {
      headers: { 'cf-connecting-ip': '198.51.100.2' },
    }),
    env,
  );
  assert.equal(unauthorized.status, 401);

  const listed = await worker.fetch(
    new Request('https://worker.test/api/requests', {
      headers: {
        authorization: 'Bearer clinic-token-value',
        'cf-connecting-ip': '198.51.100.3',
      },
    }),
    env,
  );
  assert.equal(listed.status, 200);
  const listedText = await listed.text();
  assert.doesNotMatch(listedText, /کاربر آزمایشی|09123456789/);
  assert.match(listedText, new RegExp(reference));

  const contact = await worker.fetch(
    new Request(`https://worker.test/api/requests/${reference}/contact`, {
      headers: {
        authorization: 'Bearer clinic-token-value',
        'cf-connecting-ip': '198.51.100.4',
      },
    }),
    env,
  );
  assert.equal(contact.status, 200);
  assert.deepEqual(await contact.json(), {
    reference,
    fullName: 'کاربر آزمایشی',
    mobile: '09123456789',
  });

  const changed = await worker.fetch(
    new Request(`https://worker.test/api/requests/${reference}`, {
      method: 'PATCH',
      headers: {
        authorization: 'Bearer clinic-token-value',
        'content-type': 'application/json',
        'cf-connecting-ip': '198.51.100.5',
      },
      body: JSON.stringify({ status: 'confirmed' }),
    }),
    env,
  );
  assert.equal(changed.status, 200);
  assert.equal(((await changed.json()) as { request?: { status?: string } }).request?.status, 'confirmed');
});

test('a visitor reads a request status only with the matching mobile', async () => {
  const db = new StubDb();
  const env = environment(db);
  const created = await worker.fetch(
    new Request('https://worker.test/api/requests', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'cf-connecting-ip': '198.51.100.20' },
      body: JSON.stringify(payload),
    }),
    env,
  );
  const reference = ((await created.json()) as { request?: { reference?: string } }).request?.reference ?? '';
  assert.ok(reference);

  const lookup = (mobile: string, ip: string, ref = reference) =>
    worker.fetch(
      new Request('https://worker.test/api/requests/status', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip },
        body: JSON.stringify({ reference: ref, mobile }),
      }),
      env,
    );

  const pending = await lookup('09123456789', '198.51.100.21');
  assert.equal(pending.status, 200);
  const pendingText = await pending.text();
  assert.doesNotMatch(pendingText, /کاربر آزمایشی|09123456789/);
  const pendingBody = JSON.parse(pendingText) as { request?: { status?: string; reference?: string } };
  assert.equal(pendingBody.request?.reference, reference);
  assert.equal(pendingBody.request?.status, 'pending-confirmation');

  const withoutLeadingZero = await lookup('9123456789', '198.51.100.22');
  assert.equal(withoutLeadingZero.status, 200);

  const wrongMobile = await lookup('09120000000', '198.51.100.23');
  assert.equal(wrongMobile.status, 404);

  const unknown = await lookup('09123456789', '198.51.100.24', 'RP-2000-0000');
  assert.equal(unknown.status, 404);

  const empty = await worker.fetch(
    new Request('https://worker.test/api/requests/status', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'cf-connecting-ip': '198.51.100.25' },
      body: JSON.stringify({ reference, mobile: '' }),
    }),
    env,
  );
  assert.equal(empty.status, 422);

  const changed = await worker.fetch(
    new Request(`https://worker.test/api/requests/${reference}`, {
      method: 'PATCH',
      headers: {
        authorization: 'Bearer clinic-token-value',
        'content-type': 'application/json',
        'cf-connecting-ip': '198.51.100.26',
      },
      body: JSON.stringify({ status: 'confirmed' }),
    }),
    env,
  );
  assert.equal(changed.status, 200);

  const confirmed = await lookup('09123456789', '198.51.100.27');
  assert.equal(confirmed.status, 200);
  const confirmedBody = (await confirmed.json()) as { request?: { status?: string } };
  assert.equal(confirmedBody.request?.status, 'confirmed');
});

test('without a database the booking status endpoint answers 503 honestly', async () => {
  const response = await worker.fetch(
    new Request('https://worker.test/api/requests/status', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'cf-connecting-ip': '198.51.100.28' },
      body: JSON.stringify({ reference: 'RP-2026-1234', mobile: '09123456789' }),
    }),
    environment(undefined),
  );
  assert.equal(response.status, 503);
  assert.match(JSON.stringify(await response.json()), /database is not configured/);
});

test('without a database the booking endpoint answers 503 honestly', async () => {
  const response = await worker.fetch(
    new Request('https://worker.test/api/requests', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'cf-connecting-ip': '198.51.100.6' },
      body: JSON.stringify(payload),
    }),
    environment(undefined),
  );
  assert.equal(response.status, 503);
  assert.match(JSON.stringify(await response.json()), /database is not configured/);
});
