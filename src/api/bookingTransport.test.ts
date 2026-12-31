import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkRequestStatus, deliverRequest, transportFor } from './bookingTransport';

/*
 * The browser's side of the clinic service.
 *
 * The published site has no service behind it, so the important behaviour is
 * that nothing pretends otherwise: without a base URL, or when the service is
 * slow, refuses or is missing, the request stays local and says so.
 */

const request = {
  therapistId: 'hatami',
  therapistNameFa: 'منیره حاتمی',
  mode: 'in-person' as const,
  date: '1405/09/22',
  window: '۹ تا ۱۱',
  fullName: 'سارا آزمون',
  mobile: '09121234567',
};

test('only an https address is ever used', () => {
  assert.equal(transportFor(undefined), 'local');
  assert.equal(transportFor(''), 'local');
  assert.equal(transportFor('http://clinic.example'), 'local');
  assert.equal(transportFor('javascript:alert(1)'), 'local');
  assert.equal(transportFor('https://clinic.example'), 'http');
  assert.equal(transportFor('  https://clinic.example/  '), 'http');
});

test('with no service configured nothing leaves the browser', async () => {
  let called = false;
  const result = await deliverRequest(request, {
    fetcher: (() => {
      called = true;
      return Promise.resolve(new Response('{}', { status: 201 }));
    }) as typeof fetch,
  });
  assert.deepEqual(result, { delivery: 'local-only' });
  assert.equal(called, false);
});

test('an accepted request reports the clinic’s own reference', async () => {
  let sentTo: string | null = null;
  let payload: unknown = null;
  const fetcher = (async (url: string | URL | Request, init?: RequestInit) => {
    sentTo = String(url);
    payload = init?.body ? JSON.parse(String(init.body)) : null;
    return new Response(JSON.stringify({ request: { reference: 'RP-2026-1001' } }), {
      status: 201,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;

  const result = await deliverRequest(request, {
    baseUrl: 'https://clinic.example/',
    fetcher,
  });

  assert.equal(result.delivery, 'sent-to-clinic');
  assert.equal(result.reference, 'RP-2026-1001');
  assert.equal(result.problem, undefined);
  assert.equal(sentTo, 'https://clinic.example/api/requests');
  assert.deepEqual(payload, request);
});

test('a refusal is reported as not delivered, with its status', async () => {
  const result = await deliverRequest(request, {
    baseUrl: 'https://clinic.example',
    fetcher: (async () => new Response('{"problem":"nope"}', { status: 422 })) as typeof fetch,
  });
  assert.equal(result.delivery, 'local-only');
  assert.match(result.problem ?? '', /422/);
});

test('an unreachable or slow service is reported as not delivered', async () => {
  const failure = await deliverRequest(request, {
    baseUrl: 'https://clinic.example',
    fetcher: (async () => {
      throw new TypeError('network down');
    }) as typeof fetch,
  });
  assert.equal(failure.delivery, 'local-only');
  assert.match(failure.problem ?? '', /could not be reached/);

  const slow = await deliverRequest(request, {
    baseUrl: 'https://clinic.example',
    timeoutMs: 10,
    fetcher: ((_url: string | URL | Request, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      })) as typeof fetch,
  });
  assert.equal(slow.delivery, 'local-only');
});

test('the payload carries nothing beyond what the clinic needs', () => {
  assert.deepEqual(Object.keys(request).sort(), [
    'date',
    'fullName',
    'mobile',
    'mode',
    'therapistId',
    'therapistNameFa',
    'window',
  ]);
});

test('a status lookup with no service configured says so instead of guessing', async () => {
  let called = false;
  const result = await checkRequestStatus(
    { reference: 'RP-2026-1234', mobile: '09121234567' },
    {
      fetcher: (() => {
        called = true;
        return Promise.resolve(new Response('{}', { status: 200 }));
      }) as typeof fetch,
    },
  );
  assert.equal(result.ok, false);
  assert.match(result.problem ?? '', /not configured/);
  assert.equal(called, false);
});

test('a status lookup returns only the public request facts', async () => {
  let sentTo: string | null = null;
  let payload: unknown = null;
  const fetcher = (async (url: string | URL | Request, init?: RequestInit) => {
    sentTo = String(url);
    payload = init?.body ? JSON.parse(String(init.body)) : null;
    return new Response(
      JSON.stringify({
        request: {
          reference: 'RP-2026-1234',
          therapistId: 'hatami',
          therapistNameFa: 'منیره حاتمی',
          mode: 'in-person',
          date: '1405/09/22',
          window: '۹ تا ۱۱',
          status: 'confirmed',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-02T00:00:00.000Z',
          mobile: '09121234567',
          fullName: 'سارا آزمون',
        },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  }) as typeof fetch;

  const result = await checkRequestStatus(
    { reference: 'RP-2026-1234', mobile: '09121234567' },
    { baseUrl: 'https://clinic.example/', fetcher },
  );

  assert.equal(result.ok, true);
  assert.equal(result.request?.status, 'confirmed');
  assert.equal(result.request?.therapistNameFa, 'منیره حاتمی');
  assert.equal(sentTo, 'https://clinic.example/api/requests/status');
  assert.deepEqual(payload, { reference: 'RP-2026-1234', mobile: '09121234567' });
  assert.equal('fullName' in (result.request ?? {}), false);
  assert.equal('mobile' in (result.request ?? {}), false);
});

test('a refused or malformed status lookup is reported, not filled in', async () => {
  const refused = await checkRequestStatus(
    { reference: 'RP-2026-1234', mobile: '09121234567' },
    {
      baseUrl: 'https://clinic.example',
      fetcher: (async () =>
        new Response('{"problem":"No such request."}', { status: 404 })) as typeof fetch,
    },
  );
  assert.equal(refused.ok, false);
  assert.equal(refused.request, undefined);
  assert.match(refused.problem ?? '', /No such request/);

  const malformed = await checkRequestStatus(
    { reference: 'RP-2026-1234', mobile: '09121234567' },
    {
      baseUrl: 'https://clinic.example',
      fetcher: (async () => new Response('{"request":{"reference":1}}', { status: 200 })) as typeof fetch,
    },
  );
  assert.equal(malformed.ok, false);
  assert.match(malformed.problem ?? '', /unexpected shape/);

  const unreachable = await checkRequestStatus(
    { reference: 'RP-2026-1234', mobile: '09121234567' },
    {
      baseUrl: 'https://clinic.example',
      fetcher: (async () => {
        throw new TypeError('network down');
      }) as typeof fetch,
    },
  );
  assert.equal(unreachable.ok, false);
  assert.match(unreachable.problem ?? '', /could not be reached/);
});
