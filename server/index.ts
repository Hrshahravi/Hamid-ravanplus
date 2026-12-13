/*
 * The booking service's HTTP layer.
 *
 * Start it with `npm run serve:clinic` (or in a container from
 * `server/Dockerfile`). It refuses to start without its three secrets, because a
 * clinic deployment that silently accepts requests it cannot protect is worse than
 * one that is not running.
 *
 *   CLINIC_API_TOKEN          the clinic's own bearer token, long and random
 *   CLINIC_CONTACT_KEY        base64 of exactly 32 bytes, seals names and phones
 *   CLINIC_ALLOWED_ORIGIN     the site that may call this service, e.g.
 *                             https://hrshahravi.github.io
 */
import { Buffer } from 'node:buffer';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import process from 'node:process';
import {
  createBookingStore,
  createRateLimiter,
  readContactKey,
  tokenMatches,
  validateBooking,
} from './booking.ts';
import { readModelConfig, requestCompanionReply } from './companion.ts';
import { policyForUse, readUseFacts } from './providerPolicy.ts';
import { ROOM_IDS } from './rooms.ts';

const PORT = Number(process.env.PORT ?? 8080);
const TOKEN = process.env.CLINIC_API_TOKEN;
const KEY = readContactKey(process.env.CLINIC_CONTACT_KEY);
const ORIGIN = process.env.CLINIC_ALLOWED_ORIGIN;

const problems = [
  TOKEN && TOKEN.length >= 24 ? null : 'CLINIC_API_TOKEN must be at least 24 characters.',
  KEY ? null : 'CLINIC_CONTACT_KEY must be the base64 of 32 bytes.',
  ORIGIN && /^https:\/\/[a-z0-9.-]+$/i.test(ORIGIN) ? null : 'CLINIC_ALLOWED_ORIGIN must be an https origin.',
].filter((problem): problem is string => problem !== null);

if (problems.length > 0 || !TOKEN || !KEY || !ORIGIN) {
  for (const problem of problems) console.error(`clinic booking: ${problem}`);
  console.error('clinic booking: not starting. See server/README.md.');
  process.exit(1);
}

const store = createBookingStore({ key: KEY });
const submitLimiter = createRateLimiter({ limit: 5, windowMs: 10 * 60_000 });
const readLimiter = createRateLimiter({ limit: 120, windowMs: 60_000 });
const companionLimiter = createRateLimiter({ limit: 20, windowMs: 60_000 });
/* A model is optional: without it the site answers with its local engine. */
const modelConfig = readModelConfig(process.env);
/* The facts a provider's own terms depend on; the policy decides if it may answer. */
const useFacts = modelConfig ? readUseFacts(process.env, modelConfig.provider) : null;
const policy = useFacts ? policyForUse(useFacts) : null;
const MAX_BODY_BYTES = 8 * 1024;

const securityHeaders = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'access-control-allow-origin': ORIGIN,
  'access-control-allow-headers': 'authorization, content-type',
  'access-control-allow-methods': 'GET, POST, PATCH, OPTIONS',
} as const;

const send = (response: ServerResponse, status: number, body: unknown): void => {
  response.writeHead(status, securityHeaders);
  response.end(JSON.stringify(body));
};

const clientOf = (request: IncomingMessage): string => {
  const forwarded = request.headers['x-forwarded-for'];
  const first = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  return (first ?? request.socket.remoteAddress ?? 'unknown').split(',')[0].trim();
};

/** Reads the body, and refuses anything larger than a request can be. */
const readJson = (request: IncomingMessage): Promise<unknown> =>
  new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('too-large'));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => {
      if (chunks.length === 0) return resolve(null);
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('not-json'));
      }
    });
    request.on('error', reject);
  });

const authorized = (request: IncomingMessage): boolean => {
  const header = request.headers.authorization ?? '';
  const provided = header.startsWith('Bearer ') ? header.slice(7) : undefined;
  return tokenMatches(provided, TOKEN);
};

const server = createServer(async (request, response) => {
  if (request.method === 'OPTIONS') {
    response.writeHead(204, securityHeaders);
    response.end();
    return;
  }

  const path = new URL(request.url ?? '/', 'http://clinic.invalid').pathname;

  // A request from the visitor's own browser: no token, rate limited, sealed.
  if (path === '/api/requests' && request.method === 'POST') {
    if (!submitLimiter.allow(clientOf(request))) {
      send(response, 429, { problem: 'Too many requests from this address. Try again later.' });
      return;
    }
    let body: unknown;
    try {
      body = await readJson(request);
    } catch {
      send(response, 400, { problem: 'The request body is not a small JSON object.' });
      return;
    }
    const checked = validateBooking(body);
    if (!checked.ok) {
      send(response, 422, { problem: checked.problem });
      return;
    }
    const created = store.create(checked.payload);
    send(response, 201, { request: created });
    return;
  }

  // Everything below is the clinic's own view and needs its token.
  if (path === '/api/requests' && request.method === 'GET') {
    if (!authorized(request)) {
      send(response, 401, { problem: 'A clinic token is required.' });
      return;
    }
    if (!readLimiter.allow(clientOf(request))) {
      send(response, 429, { problem: 'Too many reads from this address.' });
      return;
    }
    send(response, 200, { requests: store.list() });
    return;
  }

  const contactMatch = /^\/api\/requests\/([A-Za-z0-9-]{4,40})\/contact$/.exec(path);
  if (contactMatch && request.method === 'GET') {
    if (!authorized(request)) {
      send(response, 401, { problem: 'A clinic token is required.' });
      return;
    }
    if (!readLimiter.allow(clientOf(request))) {
      send(response, 429, { problem: 'Too many reads from this address.' });
      return;
    }
    const contact = store.openContact(contactMatch[1]);
    if (!contact) {
      send(response, 404, { problem: 'No such request.' });
      return;
    }
    send(response, 200, { reference: contactMatch[1], ...contact });
    return;
  }

  const statusMatch = /^\/api\/requests\/([A-Za-z0-9-]{4,40})$/.exec(path);
  if (statusMatch && request.method === 'PATCH') {
    if (!authorized(request)) {
      send(response, 401, { problem: 'A clinic token is required.' });
      return;
    }
    let body: unknown;
    try {
      body = await readJson(request);
    } catch {
      send(response, 400, { problem: 'The request body is not a small JSON object.' });
      return;
    }
    const status = (body as { status?: unknown } | null)?.status;
    if (status !== 'confirmed' && status !== 'cancelled' && status !== 'pending-confirmation') {
      send(response, 422, {
        problem: 'The status must be pending-confirmation, confirmed or cancelled.',
      });
      return;
    }
    const updated = store.updateStatus(statusMatch[1], status);
    if (!updated) {
      send(response, 404, { problem: 'No such request.' });
      return;
    }
    send(response, 200, { request: updated });
    return;
  }

  // The companion, inside one of the clinic's rooms or the general one.
  if (path === '/api/companion' && request.method === 'POST') {
    if (!companionLimiter.allow(clientOf(request))) {
      send(response, 429, {
        kind: 'unavailable',
        problem: 'Too many messages from this address. Try again in a minute.',
        fallback: 'local-engine',
      });
      return;
    }
    let body: unknown;
    try {
      body = await readJson(request);
    } catch {
      send(response, 400, {
        kind: 'unavailable',
        problem: 'The request body is not a small JSON object.',
        fallback: 'local-engine',
      });
      return;
    }
    const record = (body ?? {}) as Record<string, unknown>;
    const text = typeof record.text === 'string' ? record.text.trim() : '';
    const lang = record.lang === 'fa' || record.lang === 'en' ? record.lang : null;
    const room =
      typeof record.room === 'string' && ROOM_IDS.includes(record.room) ? record.room : null;
    const history = Array.isArray(record.history)
      ? record.history
          .filter(
            (turn): turn is { role: 'user' | 'assistant'; content: string } =>
              Boolean(turn) &&
              typeof turn === 'object' &&
              ((turn as Record<string, unknown>).role === 'user' ||
                (turn as Record<string, unknown>).role === 'assistant') &&
              typeof (turn as Record<string, unknown>).content === 'string',
          )
          .slice(-6)
          .map((turn) => ({ role: turn.role, content: turn.content.slice(0, 600) }))
      : [];

    if (!text || text.length > 1500 || !lang) {
      send(response, 422, {
        kind: 'unavailable',
        problem: 'A text of at most 1500 characters and a language are required.',
        fallback: 'local-engine',
      });
      return;
    }

    const reply = await requestCompanionReply(
      text,
      lang,
      { config: modelConfig, room, ...(useFacts ? { use: useFacts } : {}) },
      history,
    );
    send(response, reply.kind === 'unavailable' ? 503 : 200, reply);
    return;
  }

  // A platform health check, with no detail about anything it stores.
  if (path === '/health' && request.method === 'GET') {
    send(response, 200, { ok: true });
    return;
  }

  send(response, 404, { problem: 'No such endpoint.' });
});

server.listen(PORT, '0.0.0.0', () => {
  // No request detail is ever logged, only the fact that the port is open.
  console.log(`clinic booking: listening on 0.0.0.0:${PORT}`);
  console.log(
    modelConfig
      ? `clinic companion: ${modelConfig.model} through ${modelConfig.provider}, ${ROOM_IDS.length} rooms`
      : 'clinic companion: no model configured, the site answers with its local engine',
  );
  if (policy && !policy.allowed) {
    console.log(`clinic companion: the provider's terms hold it back (${policy.clause}). The local engine answers.`);
  }
});
