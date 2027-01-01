/*
 * The RavanPlus API, on Cloudflare Workers.
 *
 * GitHub Pages cannot run the Node service in `server/index.ts`. This Worker
 * hosts the chat code path: it reuses `server/companion.ts`,
 * `server/governance.ts` and `server/rooms.ts` unchanged, and reaches the model
 * through RavanPlus's Central AI Gateway (`server/aiGateway.ts`):
 * Petros AI API `https://aipetros.xyz/v1/chat/completions` with default model
 * petros-auto. The gateway is open by default; an optional PETROS_API_KEY
 * secret lives only in the Worker environment and is sent only in the
 * Authorization header to the gateway.
 *
 * Anonymous by default: a visitor gets an opaque id and an HttpOnly, Secure
 * session cookie from `POST /session`, with no name, e-mail or account. The
 * database holds only the token's hash. A conversation, a case summary and a
 * share belong to that anonymous user; a Google account is only an optional
 * link. Without the `DB` binding the account endpoints answer 503 honestly
 * while `/chat` keeps working.
 *
 * Order of a message, and none of it is a model opinion:
 *   crisis → prompt injection → governance → redaction → model → diagnosis
 *   filter.
 *
 * What it never does: no logging of message content, no local-engine answer
 * dressed up as a model one, and no AI provider other than the Central AI
 * Gateway.
 */
import {
  buildAcademyMessages,
  buildMessages,
  isCrisis,
  isIdentityQuestion,
  looksLikeDiagnosis,
  looksLikePromptInjection,
  noorIdentity,
  redactForModel,
  safeFallback,
  type AcademyMode,
  ACADEMY_MODES,
  type Lang,
  type Turn,
} from '../server/companion.ts';
import {
  AI_GATEWAY_DEFAULT_MODEL,
  chatCompletion,
  gatewayHealth,
  listGatewayModels,
  readGatewayConfig,
  streamChatCompletion,
} from '../server/aiGateway.ts';
import { screen, screenResponse } from '../server/governance.ts';
import { chronologicalHistoryFromRows } from '../server/sessionState.ts';
import { readTtsConfig, synthesizeSpeech, ttsStatus, TTS_MAX_TEXT } from '../server/tts.ts';
import { ROOM_IDS } from '../server/rooms.ts';
import {
  OAUTH_STATE_COOKIE,
  RENEW_BELOW_DAYS,
  SESSION_DAYS,
  SESSION_COOKIE,
  THERAPIST_COOKIE,
  clearSessionCookie,
  clearTherapistCookie,
  cookieValue,
  hashCode,
  isSessionToken,
  newAnonymousId,
  randomToken,
  sanitizeProfile,
  sessionCookie,
  therapistCookie,
  type ProfileField,
} from '../server/anonymous.ts';
import {
  caseFromRow,
  caseSummaryMessages,
  nextVersion,
  requiresGuardianConsent,
  selectUserStatements,
  validCorrection,
  type UserStatement,
} from '../server/caseRecord.ts';
import {
  contactKeyBytes,
  normalizeMobile,
  openContact,
  publicBooking,
  sealContact,
  tokenMatches,
  validateBookingPayload,
} from '../server/bookingApi.ts';

interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results?: T[] }>;
  run(): Promise<{ success?: boolean }>;
}

interface D1Database {
  prepare(query: string): D1Statement;
}

export interface Env {
  DB?: D1Database;
  ALLOWED_ORIGIN?: string;
  APP_URL?: string;
  PETROS_API_KEY?: string;
  PETROS_BASE_URL?: string;
  PETROS_MODEL?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  CLINIC_API_TOKEN?: string;
  CLINIC_CONTACT_KEY?: string;
  TTS_PROVIDER?: string;
  TTS_PROVIDER_URL?: string;
  TTS_PROVIDER_PATH?: string;
  TTS_MODEL?: string;
  TTS_VOICE_FA?: string;
  TTS_VOICE_EN?: string;
  TTS_API_KEY?: string;
  TTS_RESPONSE_FORMAT?: string;
}

const MAX_BODY_BYTES = 8 * 1024;
const MAX_TEXT = 1500;
const RATE_LIMIT = 20;
const RATE_WINDOW_MS = 60_000;
const MODEL_CALL_TIMEOUT_MS = 25_000;
const DAY_MS = 86_400_000;
const SESSION_MAX_AGE = SESSION_DAYS * 86_400;

/** Per-isolate sliding window; the platform's own protection is the outer layer. */
const hits = new Map<string, number[]>();
const HITS_SWEEP_AT = 5000;
let lastHitsSweep = 0;

const pruneHits = (now: number): void => {
  if (hits.size < HITS_SWEEP_AT || now - lastHitsSweep < RATE_WINDOW_MS) return;
  lastHitsSweep = now;
  for (const [key, times] of hits) {
    const last = times.length > 0 ? times[times.length - 1] : 0;
    if (now - last >= RATE_WINDOW_MS) hits.delete(key);
  }
};

const allow = (key: string, limit = RATE_LIMIT): boolean => {
  const now = Date.now();
  pruneHits(now);
  const recent = (hits.get(key) ?? []).filter((time) => now - time < RATE_WINDOW_MS);
  if (recent.length >= limit) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  return true;
};

/** A cross-origin browser request carrying a cookie must come from the app's own origin. */
const originAllowed = (request: Request, url: URL, allowedOrigin: string): boolean => {
  if (request.method === 'GET' || request.method === 'HEAD' || request.method === 'OPTIONS') return true;
  const header = request.headers.get('origin');
  if (!header) return true;
  if (header.replace(/\/+$/, '') === allowedOrigin.replace(/\/+$/, '')) return true;
  try {
    return new URL(header).origin === url.origin;
  } catch {
    return false;
  }
};

const cors = (origin: string) => ({
  'access-control-allow-origin': origin,
  'access-control-allow-credentials': 'true',
  'access-control-allow-headers': 'authorization, content-type',
  'access-control-allow-methods': 'GET, POST, PATCH, DELETE, OPTIONS',
  'access-control-max-age': '86400',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'cache-control': 'no-store',
});

const respond = (
  status: number,
  body: unknown,
  origin: string,
  cookies: string[] = [],
): Response => {
  const headers = new Headers({
    'content-type': 'application/json; charset=utf-8',
    ...cors(origin),
  });
  for (const cookie of cookies) headers.append('set-cookie', cookie);
  return new Response(JSON.stringify(body), { status, headers });
};

const html = (status: number, body: string, origin: string, cookies: string[] = []): Response => {
  const headers = new Headers({
    'content-type': 'text/html; charset=utf-8',
    'content-security-policy':
      "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
    ...cors(origin),
  });
  for (const cookie of cookies) headers.append('set-cookie', cookie);
  return new Response(
    `<!doctype html><html lang="fa-IR" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>RavanPlus</title><body style="font-family:system-ui;max-width:34rem;margin:3rem auto;padding:0 1rem;line-height:1.9">${body}</body></html>`,
    { status, headers },
  );
};

const redirect = (location: string, origin: string, cookies: string[] = []): Response => {
  const headers = new Headers({ location, ...cors(origin) });
  for (const cookie of cookies) headers.append('set-cookie', cookie);
  return new Response(null, { status: 302, headers });
};

const OAUTH_NEXT_COOKIE = 'rp_oauth_next';
const OAUTH_VERIFIER_COOKIE = 'rp_oauth_verifier';

const base64Url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

/** PKCE S256: the verifier stays in an HttpOnly cookie, only its hash goes to Google. */
const pkceChallenge = async (verifier: string): Promise<string> => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return base64Url(new Uint8Array(digest));
};

const fetchWithTimeout = (input: string, init: RequestInit, ms = 8000): Promise<Response> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return fetch(input, { ...init, signal: controller.signal }).finally(() => clearTimeout(timer));
};

/**
 * The public app address the OAuth flow returns to. The live GitHub Pages site
 * lives under /Hamid-ravanplus/, so returning to the bare origin landed on a
 * different page; APP_URL can override it, and the site path is the default.
 */
const appBaseUrl = (env: Env, origin: string): string => {
  const configured = (env.APP_URL ?? '').trim();
  if (configured) {
    try {
      const url = new URL(configured);
      if (url.protocol === 'https:') return `${url.toString().replace(/\/+$/, '')}/`;
    } catch {
      // fall through to the documented Pages path
    }
  }
  return `${origin.replace(/\/+$/, '')}/Hamid-ravanplus/`;
};

/** Only a path inside the app's own origin and base path is accepted as `next`. */
const oauthReturnUrl = (env: Env, origin: string, candidate: string | null): string => {
  const base = appBaseUrl(env, origin);
  if (!candidate) return base;
  try {
    const baseUrl = new URL(base);
    const url = new URL(candidate, baseUrl);
    if (url.protocol !== 'https:' || url.origin !== baseUrl.origin) return base;
    if (!url.pathname.startsWith(baseUrl.pathname)) return base;
    return url.toString();
  } catch {
    return base;
  }
};

const oauthNextCookie = (value: string): string =>
  `${OAUTH_NEXT_COOKIE}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`;
const clearOauthNextCookie = `${OAUTH_NEXT_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

const textOf = (value: unknown, max: number): string | null => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : null;
};

const historyOf = (value: unknown): Turn[] => {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (turn): turn is { role: 'user' | 'assistant'; content: string } =>
        Boolean(turn) &&
        typeof turn === 'object' &&
        ((turn as Record<string, unknown>).role === 'user' ||
          (turn as Record<string, unknown>).role === 'assistant') &&
        typeof (turn as Record<string, unknown>).content === 'string',
    )
    .slice(-6)
    .map((turn) => ({ role: turn.role, content: turn.content.slice(0, 600) }));
};

/**
 * Older stored turns of this session, used only for session memory, specialty
 * routing and focus cues. Scoped to the session's own user id; a failure here
 * never blocks an answer, it just falls back to the recent client history.
 */
const storedHistoryOf = async (
  env: Env,
  userId: string,
  conversationId: string | null,
): Promise<Turn[]> => {
  if (!env.DB || !conversationId) return [];
  try {
    const rows = await env.DB.prepare(
      'SELECT sender, text FROM messages WHERE conversation_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 40',
    )
      .bind(conversationId, userId)
      .all<{ sender: string; text: string }>();
    return chronologicalHistoryFromRows(rows.results);
  } catch {
    return [];
  }
};

const readJson = async (
  request: Request,
): Promise<{ ok: true; record: Record<string, unknown> } | { ok: false; status: number; problem: string }> => {
  try {
    const raw = await request.text();
    if (raw.length > MAX_BODY_BYTES) {
      return { ok: false, status: 413, problem: 'The message is too large.' };
    }
    const body = JSON.parse(raw) as unknown;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return { ok: false, status: 400, problem: 'The body is not a small JSON object.' };
    }
    return { ok: true, record: body as Record<string, unknown> };
  } catch {
    return { ok: false, status: 400, problem: 'The body is not a small JSON object.' };
  }
};

interface SessionRow {
  id: string;
  google_sub: string | null;
  email: string | null;
  name: string | null;
  created_at: number;
  expires_at: number;
}

/** The signed-in visitor, from the cookie alone; never from an id in the body. */
async function sessionOf(
  request: Request,
  env: Env,
): Promise<{ user: SessionRow; renew: string | null } | null> {
  if (!env.DB) return null;
  const token = cookieValue(request.headers.get('cookie'), SESSION_COOKIE);
  if (!isSessionToken(token)) return null;
  const hash = await hashCode(token);
  const now = Date.now();
  const row = await env.DB.prepare(
    `SELECT u.id AS id, u.google_sub AS google_sub, u.email AS email, u.name AS name,
            u.created_at AS created_at, s.expires_at AS expires_at
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ?`,
  )
    .bind(hash, now)
    .first<SessionRow>();
  if (!row) return null;
  await env.DB.prepare('UPDATE sessions SET last_seen_at = ? WHERE token_hash = ?')
    .bind(now, hash)
    .run();
  let renew: string | null = null;
  if (row.expires_at - now < RENEW_BELOW_DAYS * DAY_MS) {
    await env.DB.prepare('UPDATE sessions SET expires_at = ? WHERE token_hash = ?')
      .bind(now + SESSION_MAX_AGE * 1000, hash)
      .run();
    renew = sessionCookie(token, SESSION_MAX_AGE);
  }
  return { user: row, renew };
}

async function therapistOf(
  request: Request,
  env: Env,
): Promise<{ id: string; display_name: string } | null> {
  if (!env.DB) return null;
  const token = cookieValue(request.headers.get('cookie'), THERAPIST_COOKIE);
  if (!isSessionToken(token)) return null;
  const hash = await hashCode(token);
  const row = await env.DB.prepare(
    `SELECT t.id AS id, t.display_name AS display_name
     FROM therapist_sessions s JOIN therapists t ON t.id = s.therapist_id
     WHERE s.token_hash = ? AND s.expires_at > ?`,
  )
    .bind(hash, Date.now())
    .first<{ id: string; display_name: string }>();
  return row ?? null;
}

async function newSession(env: Env, userId: string): Promise<{ token: string; cookie: string }> {
  const token = randomToken();
  const hash = await hashCode(token);
  const now = Date.now();
  await env.DB!.prepare(
    'INSERT INTO sessions (token_hash, user_id, created_at, expires_at, last_seen_at) VALUES (?, ?, ?, ?, ?)',
  )
    .bind(hash, userId, now, now + SESSION_MAX_AGE * 1000, now)
    .run();
  return { token, cookie: sessionCookie(token, SESSION_MAX_AGE) };
}

/** A sign-in or account merge replaces the browser's old session token, so a copied cookie is retired. */
async function rotateSession(
  request: Request,
  env: Env,
  userId: string,
): Promise<{ token: string; cookie: string }> {
  const previous = cookieValue(request.headers.get('cookie'), SESSION_COOKIE);
  if (isSessionToken(previous)) {
    await env.DB!.prepare('DELETE FROM sessions WHERE token_hash = ?')
      .bind(await hashCode(previous))
      .run();
  }
  return newSession(env, userId);
}

const DB_MISSING = 'The account database is not configured on this deployment.';

/** One stored exchange: the visitor's words and the companion's reply. */
async function recordTurn(
  env: Env,
  userId: string,
  conversationId: string | null,
  room: string | null,
  userText: string,
  replyText: string,
  source: 'model' | 'safety',
): Promise<string> {
  const db = env.DB!;
  const now = Date.now();
  let id: string | null = null;
  if (conversationId) {
    const owned = await db
      .prepare('SELECT id FROM conversations WHERE id = ? AND user_id = ?')
      .bind(conversationId, userId)
      .first<{ id: string }>();
    if (owned) id = owned.id;
  }
  if (!id) {
    id = `conv_${crypto.randomUUID()}`;
    await db
      .prepare(
        'INSERT INTO conversations (id, user_id, room, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .bind(id, userId, room, null, now, now)
      .run();
  }
  await db
    .prepare(
      'INSERT INTO messages (id, conversation_id, user_id, sender, source, text, room, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    )
    .bind(`msg_${crypto.randomUUID()}`, id, userId, 'user', null, userText, room, now)
    .run();
  await db
    .prepare(
      'INSERT INTO messages (id, conversation_id, user_id, sender, source, text, room, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    )
    .bind(`msg_${crypto.randomUUID()}`, id, userId, 'companion', source, replyText, room, now + 1)
    .run();
  await db.prepare('UPDATE conversations SET updated_at = ? WHERE id = ?').bind(now + 1, id).run();
  return id;
}

async function logAccess(
  env: Env,
  shareId: string,
  therapistId: string,
  userId: string,
  action: string,
): Promise<void> {
  await env.DB!.prepare(
    'INSERT INTO share_access_log (id, share_id, therapist_id, user_id, action, accessed_at) VALUES (?, ?, ?, ?, ?, ?)',
  )
    .bind(`log_${crypto.randomUUID()}`, shareId, therapistId, userId, action, Date.now())
    .run();
}

const bearerOf = (request: Request): string => {
  const header = request.headers.get('authorization') ?? '';
  return header.startsWith('Bearer ') ? header.slice(7).trim() : '';
};

const randomBookingReference = (): string => {
  const value = crypto.getRandomValues(new Uint32Array(1))[0] % 9000;
  return `RP-${new Date().getFullYear()}-${1000 + value}`;
};

/**
 * The server voice route: a provider-independent TTS adapter.
 *
 * GET /tts/status reports only whether a voice is configured; POST /tts
 * synthesizes one short sentence and returns audio bytes with CORS headers.
 * Without configured provider settings the route answers 503 honestly and the
 * app keeps the written answer and falls back to the browser voice.
 */
async function handleTts(
  request: Request,
  env: Env,
  origin: string,
  url: URL,
): Promise<Response> {
  const config = readTtsConfig(env);
  if (request.method === 'GET' && url.pathname === '/tts/status') {
    return respond(200, ttsStatus(config), origin);
  }
  if (request.method !== 'POST' || url.pathname !== '/tts') {
    return respond(404, { ok: false, kind: 'invalid', problem: 'No such endpoint.' }, origin);
  }
  const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
  if (!allow(`tts:${ip}`, 30)) {
    return respond(
      429,
      { ok: false, kind: 'rate-limited', problem: 'Too many speech requests from this address. Try again later.' },
      origin,
    );
  }
  if (!config) {
    return respond(
      503,
      {
        ok: false,
        kind: 'not-configured',
        problem: 'The server Persian voice is not configured on this deployment.',
      },
      origin,
    );
  }
  const body = await readJson(request);
  if (!body.ok) {
    return respond(body.status, { ok: false, kind: 'invalid', problem: body.problem }, origin);
  }
  const text = typeof body.record.text === 'string' ? body.record.text.trim() : '';
  const lang = body.record.lang === 'en' ? 'en' : 'fa';
  if (!text) {
    return respond(422, { ok: false, kind: 'invalid', problem: 'A short text is required.' }, origin);
  }
  if (text.length > TTS_MAX_TEXT) {
    return respond(
      422,
      { ok: false, kind: 'invalid', problem: `The text must be at most ${TTS_MAX_TEXT} characters.` },
      origin,
    );
  }
  const result = await synthesizeSpeech(config, text, lang);
  if (!result.ok) {
    const status =
      result.kind === 'not-configured'
        ? 503
        : result.kind === 'timeout'
          ? 504
          : result.kind === 'empty'
            ? 502
            : result.kind === 'cancelled'
              ? 499
              : 502;
    return respond(status, { ok: false, kind: result.kind, problem: result.problem }, origin);
  }
  const audio = result.audio;
  const audioBuffer = audio.buffer.slice(
    audio.byteOffset,
    audio.byteOffset + audio.byteLength,
  ) as ArrayBuffer;
  const headers = new Headers({ 'content-type': result.contentType, ...cors(origin) });
  return new Response(audioBuffer, { status: 200, headers });
}

/**
 * The clinic's booking endpoints, on the same Worker and database.
 *
 * A visitor posts from the site with no token; the name and mobile number are
 * sealed and only the clinic's bearer token can read the list or one contact.
 * No list response ever carries a name or a phone number.
 */
async function handleBooking(
  request: Request,
  env: Env,
  origin: string,
  url: URL,
): Promise<Response> {
  const path = url.pathname;
  const method = request.method;
  const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';

  if (method === 'POST' && path === '/api/requests') {
    if (!allow(`booking:${ip}`, 5)) {
      return respond(429, { problem: 'Too many requests from this address. Try again later.' }, origin);
    }
    if (!env.DB) {
      return respond(503, { problem: 'The account database is not configured on this deployment.' }, origin);
    }
    const contactKey = contactKeyBytes(env.CLINIC_CONTACT_KEY);
    if (!contactKey) {
      return respond(503, { problem: 'The clinic contact key is not configured on this deployment.' }, origin);
    }
    const body = await readJson(request);
    if (!body.ok) return respond(body.status, { problem: body.problem }, origin);
    const checked = validateBookingPayload(body.record);
    if (!checked.ok) return respond(422, { problem: checked.problem }, origin);
    const payload = checked.payload;
    const db = env.DB;
    let reference = '';
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const candidate = randomBookingReference();
      const taken = await db
        .prepare('SELECT reference FROM booking_requests WHERE reference = ?')
        .bind(candidate)
        .first<{ reference: string }>();
      if (!taken) {
        reference = candidate;
        break;
      }
    }
    if (!reference) {
      return respond(503, { problem: 'A unique request reference could not be made; try again.' }, origin);
    }
    const stamp = new Date().toISOString();
    const contact = await sealContact(contactKey, reference, {
      fullName: payload.fullName,
      mobile: payload.mobile,
    });
    await db
      .prepare(
        `INSERT INTO booking_requests
           (reference, therapist_id, therapist_name_fa, mode, date, window, status, created_at, updated_at, contact)
         VALUES (?, ?, ?, ?, ?, ?, 'pending-confirmation', ?, ?, ?)`,
      )
      .bind(
        reference,
        payload.therapistId,
        payload.therapistNameFa,
        payload.mode,
        payload.date,
        payload.window,
        stamp,
        stamp,
        contact,
      )
      .run();
    return respond(
      201,
      {
        request: {
          reference,
          therapistId: payload.therapistId,
          therapistNameFa: payload.therapistNameFa,
          mode: payload.mode,
          date: payload.date,
          window: payload.window,
          status: 'pending-confirmation',
          createdAt: stamp,
          updatedAt: stamp,
        },
      },
      origin,
    );
  }

  if (method === 'POST' && path === '/api/requests/status') {
    if (!allow(`booking-status:${ip}`, 20)) {
      return respond(429, { problem: 'Too many requests from this address. Try again later.' }, origin);
    }
    if (!env.DB) {
      return respond(503, { problem: 'The account database is not configured on this deployment.' }, origin);
    }
    const contactKey = contactKeyBytes(env.CLINIC_CONTACT_KEY);
    if (!contactKey) {
      return respond(503, { problem: 'The clinic contact key is not configured on this deployment.' }, origin);
    }
    const body = await readJson(request);
    if (!body.ok) return respond(body.status, { problem: body.problem }, origin);
    const reference = textOf(body.record.reference, 40);
    const mobile =
      typeof body.record.mobile === 'string' ? normalizeMobile(body.record.mobile) : null;
    if (!reference || !mobile) {
      return respond(422, { problem: 'A reference and mobile number are required.' }, origin);
    }
    const row = await env.DB.prepare(
      'SELECT reference, therapist_id, therapist_name_fa, mode, date, window, status, created_at, updated_at, contact FROM booking_requests WHERE reference = ?',
    )
      .bind(reference)
      .first<Record<string, unknown>>();
    if (!row) return respond(404, { problem: 'No such request.' }, origin);
    const contact = await openContact(contactKey, reference, String(row.contact ?? ''));
    if (!contact || normalizeMobile(contact.mobile) !== mobile) {
      return respond(404, { problem: 'No such request.' }, origin);
    }
    return respond(200, { request: publicBooking(row) }, origin);
  }

  if (!env.DB) {
    return respond(503, { problem: 'The account database is not configured on this deployment.' }, origin);
  }
  const expected = (env.CLINIC_API_TOKEN ?? '').trim();
  if (!expected) {
    return respond(503, { problem: 'The clinic token is not configured on this deployment.' }, origin);
  }
  if (!(await tokenMatches(bearerOf(request), expected))) {
    return respond(401, { problem: 'A clinic token is required.' }, origin);
  }
  if (!allow(`booking-read:${ip}`, 120)) {
    return respond(429, { problem: 'Too many reads from this address.' }, origin);
  }
  const db = env.DB;

  if (method === 'GET' && path === '/api/requests') {
    const rows = await db
      .prepare(
        `SELECT reference, therapist_id, therapist_name_fa, mode, date, window, status, created_at, updated_at
         FROM booking_requests ORDER BY created_at DESC LIMIT 500`,
      )
      .all<Record<string, unknown>>();
    return respond(200, { requests: (rows.results ?? []).map(publicBooking) }, origin);
  }

  const contactMatch = /^\/api\/requests\/([A-Za-z0-9-]{4,40})\/contact$/.exec(path);
  if (method === 'GET' && contactMatch) {
    const contactKey = contactKeyBytes(env.CLINIC_CONTACT_KEY);
    if (!contactKey) {
      return respond(503, { problem: 'The clinic contact key is not configured on this deployment.' }, origin);
    }
    const row = await db
      .prepare('SELECT contact FROM booking_requests WHERE reference = ?')
      .bind(contactMatch[1])
      .first<{ contact: string }>();
    if (!row) return respond(404, { problem: 'No such request.' }, origin);
    const contact = await openContact(contactKey, contactMatch[1], row.contact);
    if (!contact) {
      return respond(503, { problem: 'The request contact could not be opened.' }, origin);
    }
    return respond(200, { reference: contactMatch[1], ...contact }, origin);
  }

  const statusMatch = /^\/api\/requests\/([A-Za-z0-9-]{4,40})$/.exec(path);
  if (method === 'PATCH' && statusMatch) {
    const body = await readJson(request);
    if (!body.ok) return respond(body.status, { problem: body.problem }, origin);
    const status = body.record.status;
    if (status !== 'confirmed' && status !== 'cancelled' && status !== 'pending-confirmation') {
      return respond(
        422,
        { problem: 'The status must be pending-confirmation, confirmed or cancelled.' },
        origin,
      );
    }
    const stamp = new Date().toISOString();
    await db
      .prepare('UPDATE booking_requests SET status = ?, updated_at = ? WHERE reference = ?')
      .bind(status, stamp, statusMatch[1])
      .run();
    const row = await db
      .prepare(
        `SELECT reference, therapist_id, therapist_name_fa, mode, date, window, status, created_at, updated_at
         FROM booking_requests WHERE reference = ?`,
      )
      .bind(statusMatch[1])
      .first<Record<string, unknown>>();
    if (!row) return respond(404, { problem: 'No such request.' }, origin);
    return respond(200, { request: publicBooking(row) }, origin);
  }

  return respond(404, { problem: 'No such endpoint.' }, origin);
}

/** Every private endpoint checks the session's own user before a row is read. */
async function handleAccount(
  request: Request,
  env: Env,
  origin: string,
  url: URL,
): Promise<Response> {
  const path = url.pathname;
  const method = request.method;

  if (method === 'GET' && path === '/auth/google') {
    const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
    if (!allow(`oauth-start:${ip}`, 30)) {
      return html(429, '<h1>درخواست‌های ورود بیش از حد بود</h1><p>کمی بعد دوباره تلاش کنید.</p>', origin);
    }
    const clientId = (env.GOOGLE_CLIENT_ID ?? '').trim();
    const clientSecret = (env.GOOGLE_CLIENT_SECRET ?? '').trim();
    const back = appBaseUrl(env, origin);
    if (!clientId || !clientSecret) {
      return html(
        503,
        `<h1>ورود با گوگل هنوز تنظیم نشده است</h1><p>این سرویس به شناسه و رمز کارخواه Google Cloud نیاز دارد. تا آن زمان، حساب بی‌نام کار می‌کند و هیچ ورود ساختگی نشان داده نمی‌شود.</p><p><a href="${back}">بازگشت به روان‌پلاس</a></p>`,
        origin,
      );
    }
    const state = randomToken(16);
    const verifier = randomToken(32);
    const challenge = await pkceChallenge(verifier);
    const next = oauthReturnUrl(env, origin, url.searchParams.get('next'));
    const target = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    target.searchParams.set('client_id', clientId);
    target.searchParams.set('redirect_uri', `${url.origin}/auth/google/callback`);
    target.searchParams.set('response_type', 'code');
    target.searchParams.set('scope', 'openid email profile');
    target.searchParams.set('state', state);
    target.searchParams.set('code_challenge', challenge);
    target.searchParams.set('code_challenge_method', 'S256');
    target.searchParams.set('prompt', 'select_account');
    return redirect(target.toString(), origin, [
      `${OAUTH_STATE_COOKIE}=${state}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
      `${OAUTH_VERIFIER_COOKIE}=${verifier}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
      oauthNextCookie(next),
    ]);
  }

  if (method === 'GET' && path === '/auth/google/callback') {
    const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
    if (!allow(`oauth-callback:${ip}`, 60)) {
      return html(429, '<h1>درخواست‌های ورود بیش از حد بود</h1><p>کمی بعد دوباره تلاش کنید.</p>', origin);
    }
    const clientId = (env.GOOGLE_CLIENT_ID ?? '').trim();
    const clientSecret = (env.GOOGLE_CLIENT_SECRET ?? '').trim();
    const state = url.searchParams.get('state') ?? '';
    const code = url.searchParams.get('code') ?? '';
    const expected = cookieValue(request.headers.get('cookie'), OAUTH_STATE_COOKIE);
    const verifier = cookieValue(request.headers.get('cookie'), OAUTH_VERIFIER_COOKIE);
    let storedNext = cookieValue(request.headers.get('cookie'), OAUTH_NEXT_COOKIE) ?? '';
    try {
      storedNext = decodeURIComponent(storedNext);
    } catch {
      storedNext = '';
    }
    const returnUrl = oauthReturnUrl(env, origin, storedNext);
    if (!clientId || !clientSecret) {
      return html(
      503,
      '<h1>ورود با گوگل هنوز تنظیم نشده است</h1>',
      origin,
    );
    }
    if (!code || !expected || !verifier || state !== expected) {
      return html(400, '<h1>پاسخ گوگل نامعتبر بود</h1><p>هیچ حسابی تغییر نکرد.</p>', origin);
    }
    const tokenResponse = await fetchWithTimeout('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: `${url.origin}/auth/google/callback`,
        grant_type: 'authorization_code',
        code_verifier: verifier,
      }).toString(),
    });
    if (!tokenResponse.ok) {
      return html(502, '<h1>گوگل پاسخ نداد</h1><p>هیچ حسابی تغییر نکرد.</p>', origin);
    }
    const tokenBody = (await tokenResponse.json()) as { access_token?: unknown };
    const accessToken = typeof tokenBody.access_token === 'string' ? tokenBody.access_token : '';
    if (!accessToken) {
      return html(502, '<h1>گوگل پاسخی بی‌نشان داد</h1>', origin);
    }
    const profileResponse = await fetchWithTimeout('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { authorization: `Bearer ${accessToken}` },
    });
    if (!profileResponse.ok) {
      return html(502, '<h1>هویت گوگل خوانده نشد</h1><p>هیچ حسابی تغییر نکرد.</p>', origin);
    }
    const profile = (await profileResponse.json()) as {
      sub?: unknown;
      email?: unknown;
      name?: unknown;
      email_verified?: unknown;
      verified_email?: unknown;
    };
    const sub = typeof profile.sub === 'string' ? profile.sub : '';
    const email = typeof profile.email === 'string' ? profile.email : null;
    const name = typeof profile.name === 'string' ? profile.name : null;
    const emailVerified = profile.email_verified === true || profile.verified_email === true;
    if (!sub) return html(502, '<h1>شناسهٔ گوگل نیامد</h1>', origin);
    if (!email || !emailVerified) {
      return html(
        403,
        '<h1>نشانی ایمیل گوگل تأیید نشده است</h1><p>برای پیوند حساب، نشانی ایمیل حساب گوگل باید تأییدشده باشد. هیچ حسابی تغییر نکرد.</p>',
        origin,
      );
    }

    if (!env.DB) {
      return html(
        503,
        `<h1>ورود با گوگل هنوز تنظیم نشده است</h1><p>${DB_MISSING}</p><p><a href="${returnUrl}">بازگشت به روان‌پلاس</a></p>`,
        origin,
      );
    }
    const db = env.DB;
    const anonymous = await sessionOf(request, env);
    const existing = await db
      .prepare('SELECT id, google_sub, email, name, created_at FROM users WHERE google_sub = ?')
      .bind(sub)
      .first<{ id: string }>();
    const clearState = `${OAUTH_STATE_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
    const clearVerifier = `${OAUTH_VERIFIER_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

    if (existing) {
      if (anonymous && anonymous.user.id !== existing.id) {
        // A brand-new empty anonymous record (the page may create one before
        // the visitor taps Google) needs no merge prompt; only a record with
        // actual history asks before anything is combined.
        const counts = await db
          .prepare(
            `SELECT (
               (SELECT COUNT(*) FROM conversations WHERE user_id = ?) +
               (SELECT COUNT(*) FROM messages WHERE user_id = ?) +
               (SELECT COUNT(*) FROM profiles WHERE user_id = ?) +
               (SELECT COUNT(*) FROM case_summaries WHERE user_id = ?)
             ) AS total`,
          )
          .bind(anonymous.user.id, anonymous.user.id, anonymous.user.id, anonymous.user.id)
          .first<{ total?: number }>();
        if (Number(counts?.total ?? 0) === 0) {
          await db
            .prepare('DELETE FROM account_merges WHERE anonymous_id = ?')
            .bind(anonymous.user.id)
            .run();
          await db.prepare('DELETE FROM account_merge_requests WHERE anonymous_id = ? OR target_id = ?')
            .bind(anonymous.user.id, existing.id)
            .run();
          await db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(anonymous.user.id).run();
          await db.prepare('DELETE FROM users WHERE id = ?').bind(anonymous.user.id).run();
          const session = await rotateSession(request, env, existing.id);
          return redirect(returnUrl, origin, [clearState, clearVerifier, clearOauthNextCookie, session.cookie]);
        }
        // Two records with history exist: merge only after the visitor confirms.
        const mergeToken = randomToken();
        await db
          .prepare('DELETE FROM account_merge_requests WHERE expires_at < ?')
          .bind(Date.now())
          .run();
        await db
          .prepare(
            'INSERT INTO account_merge_requests (token_hash, anonymous_id, target_id, expires_at) VALUES (?, ?, ?, ?)',
          )
          .bind(
            await hashCode(mergeToken),
            anonymous.user.id,
            existing.id,
            Date.now() + 10 * 60 * 1000,
          )
          .run();
        return html(
          200,
          '<h1>دو سابقه در این مرورگر هست</h1><p>یک حساب بی‌نام در این مرورگر و یک حساب گوگل با این نشانی وجود دارد. تا وقتی خودتان تأیید نکنید، هیچ‌کدام ادغام نمی‌شود و رکوردهای حساب گوگل دست نمی‌خورد.</p><form method="post" action="/auth/google/merge"><input type="hidden" name="confirm" value="no"><button name="confirm" value="yes" type="submit">تأیید ادغام سابقه‌ها</button> <button name="confirm" value="no" type="submit">فقط وارد حساب گوگل شوم</button></form>',
          origin,
          [
            clearState,
            clearVerifier,
            oauthNextCookie(returnUrl),
            `rp_link=${mergeToken}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
          ],
        );
      }
      const session = await rotateSession(request, env, existing.id);
      return redirect(returnUrl, origin, [clearState, clearVerifier, clearOauthNextCookie, session.cookie]);
    }

    if (anonymous) {
      // Same anonymous record gains the Google identity: its history stays.
      await db
        .prepare('UPDATE users SET google_sub = ?, email = ?, name = ?, linked_at = ? WHERE id = ?')
        .bind(sub, email, name, Date.now(), anonymous.user.id)
        .run();
      const session = await rotateSession(request, env, anonymous.user.id);
      return redirect(returnUrl, origin, [clearState, clearVerifier, clearOauthNextCookie, session.cookie]);
    }
    const id = newAnonymousId();
    const now = Date.now();
    await db
      .prepare('INSERT INTO users (id, google_sub, email, name, created_at, linked_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(id, sub, email, name, now, now)
      .run();
    const session = await rotateSession(request, env, id);
    return redirect(returnUrl, origin, [clearState, clearVerifier, clearOauthNextCookie, session.cookie]);
  }

  if (method === 'POST' && path === '/auth/google/merge') {
    const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
    if (!allow(`oauth-merge:${ip}`, 30)) {
      return html(429, '<h1>درخواست‌های ورود بیش از حد بود</h1>', origin);
    }
    const token = cookieValue(request.headers.get('cookie'), 'rp_link');
    if (!token || !/^[a-f0-9]{64}$/.test(token)) {
      return html(400, '<h1>درخواست ادغام منقضی شده است</h1>', origin);
    }
    if (!env.DB) {
      return html(400, '<h1>درخواست ادغام نامعتبر است</h1>', origin);
    }
    const tokenHash = await hashCode(token);
    const pending = await env.DB.prepare(
      'SELECT anonymous_id, target_id, expires_at FROM account_merge_requests WHERE token_hash = ?',
    )
      .bind(tokenHash)
      .first<{ anonymous_id: string; target_id: string; expires_at: number }>();
    if (!pending || Number(pending.expires_at) < Date.now()) {
      return html(400, '<h1>درخواست ادغام نامعتبر است</h1>', origin);
    }
    // The merge belongs to the anonymous account that is signed in for this
    // request and is resolved from the database, never from a client id.
    const currentAnonymous = await sessionOf(request, env);
    if (!currentAnonymous || currentAnonymous.user.id !== pending.anonymous_id) {
      return html(400, '<h1>نشست بی‌نام این درخواست با ادغام هم‌خوان نیست</h1>', origin);
    }
    const form = new URLSearchParams(await request.text());
    const confirmed = form.get('confirm') === 'yes';
    const targetId = pending.target_id;
    const anonId = pending.anonymous_id;
    const user = await env.DB.prepare('SELECT id FROM users WHERE id = ?')
      .bind(targetId)
      .first<{ id: string }>();
    const anon = await env.DB.prepare('SELECT id FROM users WHERE id = ?')
      .bind(anonId)
      .first<{ id: string }>();
    if (!user || !anon || anonId === targetId) {
      return html(400, '<h1>سابقهٔ ادغام یافت نشد</h1>', origin);
    }
    await env.DB.prepare('DELETE FROM account_merge_requests WHERE token_hash = ?')
      .bind(tokenHash)
      .run();
    const session = await rotateSession(request, env, user.id);
    if (confirmed) {
      await env.DB.prepare('UPDATE conversations SET user_id = ? WHERE user_id = ?')
        .bind(user.id, anon.id)
        .run();
      await env.DB.prepare('UPDATE messages SET user_id = ? WHERE user_id = ?')
        .bind(user.id, anon.id)
        .run();
      const targetProfile = await env.DB.prepare('SELECT user_id FROM profiles WHERE user_id = ?')
        .bind(user.id)
        .first();
      if (targetProfile) {
        await env.DB.prepare('DELETE FROM profiles WHERE user_id = ?').bind(anon.id).run();
      } else {
        await env.DB.prepare('UPDATE profiles SET user_id = ? WHERE user_id = ?')
          .bind(user.id, anon.id)
          .run();
      }
      const highest = await env.DB.prepare(
        'SELECT COALESCE(MAX(version), 0) AS highest FROM case_summaries WHERE user_id = ?',
      )
        .bind(user.id)
        .first<{ highest: number }>();
      const anonSummaries = await env.DB.prepare(
        'SELECT id FROM case_summaries WHERE user_id = ? ORDER BY version',
      )
        .bind(anon.id)
        .all<{ id: string }>();
      let version = Number(highest?.highest ?? 0);
      for (const row of anonSummaries.results ?? []) {
        version += 1;
        await env.DB.prepare('UPDATE case_summaries SET user_id = ?, version = ? WHERE id = ?')
          .bind(user.id, version, row.id)
          .run();
      }
      await env.DB.prepare('UPDATE case_shares SET user_id = ? WHERE user_id = ?')
        .bind(user.id, anon.id)
        .run();
      await env.DB.prepare('UPDATE share_access_log SET user_id = ? WHERE user_id = ?')
        .bind(user.id, anon.id)
        .run();
      await env.DB.prepare(
        'INSERT INTO account_merges (id, anonymous_id, user_id, merged_at) VALUES (?, ?, ?, ?)',
      )
        .bind(`merge_${crypto.randomUUID()}`, anon.id, user.id, Date.now())
        .run();
      await env.DB.prepare('DELETE FROM account_merge_requests WHERE anonymous_id = ?')
        .bind(anon.id)
        .run();
      await env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(anon.id).run();
      await env.DB.prepare('DELETE FROM users WHERE id = ?').bind(anon.id).run();
    }
    const clearLink = 'rp_link=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0';
    let mergeNext = cookieValue(request.headers.get('cookie'), OAUTH_NEXT_COOKIE) ?? '';
    try {
      mergeNext = decodeURIComponent(mergeNext);
    } catch {
      mergeNext = '';
    }
    const mergeReturn = oauthReturnUrl(env, origin, mergeNext);
    return redirect(mergeReturn, origin, [
      clearLink,
      clearOauthNextCookie,
      session.cookie,
    ]);
  }

  if (method === 'GET' && path === '/auth/status') {
    const configured = Boolean(
      env.DB &&
        (env.GOOGLE_CLIENT_ID ?? '').trim() &&
        (env.GOOGLE_CLIENT_SECRET ?? '').trim(),
    );
    if (!env.DB) {
      return respond(
        200,
        { ok: true, configured, signedIn: false, name: null, email: null, db: false },
        origin,
      );
    }
    const current = await sessionOf(request, env);
    return respond(
      200,
      {
        ok: true,
        configured,
        signedIn: Boolean(current?.user.google_sub),
        name: current?.user.name ?? null,
        email: current?.user.email ?? null,
        db: true,
      },
      origin,
      current?.renew ? [current.renew] : [],
    );
  }

  if (!env.DB) {
    return respond(503, { kind: 'unavailable', problem: DB_MISSING }, origin);
  }
  const db = env.DB;

  if (path === '/auth/logout' && method === 'POST') {
    const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
    if (!allow(`logout:${ip}`, 60)) {
      return respond(429, { ok: false, problem: 'Too many sign-out requests. Try again in a minute.' }, origin);
    }
    const token = cookieValue(request.headers.get('cookie'), SESSION_COOKIE);
    if (isSessionToken(token)) {
      await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await hashCode(token)).run();
    }
    const id = newAnonymousId();
    const now = Date.now();
    await db.prepare('INSERT INTO users (id, created_at) VALUES (?, ?)').bind(id, now).run();
    const session = await newSession(env, id);
    return respond(200, { ok: true, signedIn: false }, origin, [session.cookie]);
  }

  if (path === '/session' && method === 'POST') {
    const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
    if (!allow(`session:${ip}`, 10)) {
      return respond(429, { kind: 'unavailable', problem: 'Too many requests.' }, origin);
    }
    const existing = await sessionOf(request, env);
    if (existing) {
      return respond(200, { ok: true, existing: true }, origin, existing.renew ? [existing.renew] : []);
    }
    const id = newAnonymousId();
    const now = Date.now();
    await db.prepare('INSERT INTO users (id, created_at) VALUES (?, ?)').bind(id, now).run();
    const session = await newSession(env, id);
    return respond(
      200,
      { ok: true, existing: false },
      origin,
      [session.cookie],
    );
  }

  if (path === '/session' && method === 'GET') {
    const current = await sessionOf(request, env);
    if (!current) return respond(401, { ok: false, problem: 'No anonymous session on this request.' }, origin);
    return respond(200, { ok: true }, origin, current.renew ? [current.renew] : []);
  }

  if (path === '/therapist/session' && method === 'POST') {
    const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
    if (!allow(`therapist:${ip}`, 10)) {
      return respond(429, { ok: false, problem: 'Too many access-code attempts. Try again in a minute.' }, origin);
    }
    const body = await readJson(request);
    if (!body.ok) return respond(body.status, { kind: 'unavailable', problem: body.problem }, origin);
    const code = textOf(body.record.code, 200);
    if (!code) return respond(422, { kind: 'unavailable', problem: 'An access code is required.' }, origin);
    const hash = await hashCode(code);
    const therapist = await db
      .prepare('SELECT id, display_name FROM therapists WHERE access_code_hash = ?')
      .bind(hash)
      .first<{ id: string; display_name: string }>();
    if (!therapist) {
      return respond(401, { ok: false, problem: 'The access code was not recognised.' }, origin);
    }
    const token = randomToken();
    await db
      .prepare('INSERT INTO therapist_sessions (token_hash, therapist_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
      .bind(await hashCode(token), therapist.id, Date.now(), Date.now() + 7 * DAY_MS)
      .run();
    return respond(
      200,
      { ok: true, name: therapist.display_name },
      origin,
      [therapistCookie(token, 7 * 86400)],
    );
  }

  if (path === '/therapist/session' && method === 'DELETE') {
    const token = cookieValue(request.headers.get('cookie'), THERAPIST_COOKIE);
    if (isSessionToken(token)) {
      await db.prepare('DELETE FROM therapist_sessions WHERE token_hash = ?').bind(await hashCode(token)).run();
    }
    return respond(200, { ok: true }, origin, [clearTherapistCookie()]);
  }

  if (path === '/therapist/cases' && method === 'GET') {
    const therapist = await therapistOf(request, env);
    if (!therapist) return respond(401, { ok: false, problem: 'A therapist session is required.' }, origin);
    const shares = await db
      .prepare(
        `SELECT s.id AS share_id, s.user_id AS user_id, s.include_messages AS include_messages,
                c.id AS id, c.version AS version, c.created_at AS created_at,
                c.source_message_count AS source_message_count, c.user_reported AS user_reported,
                c.ai_interpretation AS ai_interpretation, c.corrections AS corrections,
                c.generated_by AS generated_by
         FROM case_shares s JOIN case_summaries c ON c.id = s.summary_id
         WHERE s.therapist_id = ? AND s.revoked_at IS NULL
           AND (s.expires_at IS NULL OR s.expires_at > ?)`,
      )
      .bind(therapist.id, Date.now())
      .all<Record<string, unknown>>();
    const cases: unknown[] = [];
    for (const row of shares.results ?? []) {
      const shareId = String(row.share_id);
      const userId = String(row.user_id);
      await logAccess(env, shareId, therapist.id, userId, 'viewed');
      const record = caseFromRow(row as never);
      const entry: Record<string, unknown> = { shareId, userId, record };
      if (Number(row.include_messages) === 1) {
        const conversationIds = Array.from(
          new Set(record.userReported.map((statement) => statement.conversationId)),
        )
          .filter(Boolean)
          .slice(0, 20);
        if (conversationIds.length > 0) {
          const marks = conversationIds.map(() => '?').join(', ');
          const messages = await db
            .prepare(
              `SELECT id, conversation_id, sender, source, text, room, created_at
               FROM messages
               WHERE user_id = ? AND conversation_id IN (${marks}) AND created_at <= ?
               ORDER BY created_at LIMIT 60`,
            )
            .bind(userId, ...conversationIds, Number(row.created_at))
            .all<Record<string, unknown>>();
          entry.messages = messages.results ?? [];
        }
      }
      cases.push(entry);
    }
    return respond(200, { ok: true, cases }, origin);
  }

  const current = await sessionOf(request, env);
  const cookies = current?.renew ? [current.renew] : [];
  if (!current) {
    return respond(401, { ok: false, problem: 'No anonymous session on this request.' }, origin);
  }
  const user = current.user;

  if (path === '/me/profile' && method === 'GET') {
    const row = await db
      .prepare(
        'SELECT nickname, age_range, gender, marital_status, education, occupation, family, reason, goals, previous_treatment, medication, communication, updated_at FROM profiles WHERE user_id = ?',
      )
      .bind(user.id)
      .first<Record<string, unknown>>();
    return respond(200, { ok: true, profile: row ?? null }, origin, cookies);
  }

  if (path === '/me/export' && method === 'GET') {
    if (!allow(`export:${user.id}`, 20)) {
      return respond(429, { kind: 'unavailable', problem: 'Too many export requests. Try again in a minute.' }, origin, cookies);
    }
    const [profile, conversations, messages, caseRows, shares] = await Promise.all([
      db
        .prepare(
          'SELECT nickname, age_range, gender, marital_status, education, occupation, family, reason, goals, previous_treatment, medication, communication, updated_at FROM profiles WHERE user_id = ?',
        )
        .bind(user.id)
        .first<Record<string, unknown>>(),
      db
        .prepare(
          'SELECT id, room, title, created_at, updated_at FROM conversations WHERE user_id = ? ORDER BY updated_at DESC LIMIT 500',
        )
        .bind(user.id)
        .all<Record<string, unknown>>(),
      db
        .prepare(
          'SELECT id, conversation_id, sender, source, text, room, created_at FROM messages WHERE user_id = ? ORDER BY created_at LIMIT 5000',
        )
        .bind(user.id)
        .all<Record<string, unknown>>(),
      db
        .prepare(
          'SELECT id, version, created_at, source_message_count, user_reported, ai_interpretation, corrections, generated_by FROM case_summaries WHERE user_id = ? ORDER BY version DESC',
        )
        .bind(user.id)
        .all<Record<string, unknown>>(),
      db
        .prepare(
          `SELECT s.id AS id, s.therapist_id AS therapist_id, t.display_name AS therapist_name,
                  s.summary_id AS summary_id, s.include_messages AS include_messages,
                  s.granted_at AS granted_at, s.expires_at AS expires_at, s.revoked_at AS revoked_at
           FROM case_shares s JOIN therapists t ON t.id = s.therapist_id
           WHERE s.user_id = ? ORDER BY s.granted_at DESC LIMIT 500`,
        )
        .bind(user.id)
        .all<Record<string, unknown>>(),
    ]);
    return respond(
      200,
      {
        ok: true,
        exportedAt: Date.now(),
        profile: profile ?? null,
        conversations: conversations.results ?? [],
        messages: messages.results ?? [],
        cases: (caseRows.results ?? []).map((row) => caseFromRow(row as never)),
        shares: shares.results ?? [],
      },
      origin,
      cookies,
    );
  }

  if (path === '/me/account' && method === 'DELETE') {
    if (!allow(`account-delete:${user.id}`, 10)) {
      return respond(429, { kind: 'unavailable', problem: 'Too many account requests. Try again in a minute.' }, origin, cookies);
    }
    const shareRows = await db
      .prepare('SELECT id FROM case_shares WHERE user_id = ?')
      .bind(user.id)
      .all<{ id: string }>();
    for (const share of shareRows.results ?? []) {
      await db.prepare('DELETE FROM share_access_log WHERE share_id = ?').bind(share.id).run();
    }
    await db.prepare('DELETE FROM case_shares WHERE user_id = ?').bind(user.id).run();
    await db.prepare('DELETE FROM case_summaries WHERE user_id = ?').bind(user.id).run();
    await db.prepare('DELETE FROM messages WHERE user_id = ?').bind(user.id).run();
    await db.prepare('DELETE FROM conversations WHERE user_id = ?').bind(user.id).run();
    await db.prepare('DELETE FROM profiles WHERE user_id = ?').bind(user.id).run();
    await db.prepare('DELETE FROM account_merges WHERE anonymous_id = ? OR user_id = ?')
      .bind(user.id, user.id)
      .run();
    await db.prepare('DELETE FROM account_merge_requests WHERE anonymous_id = ? OR target_id = ?')
      .bind(user.id, user.id)
      .run();
    await db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.id).run();
    await db.prepare('DELETE FROM users WHERE id = ?').bind(user.id).run();
    return respond(200, { ok: true }, origin, [clearSessionCookie()]);
  }

  if (path === '/me/profile' && method === 'PATCH') {
    const body = await readJson(request);
    if (!body.ok) return respond(body.status, { kind: 'unavailable', problem: body.problem }, origin, cookies);
    const patch = sanitizeProfile(body.record);
    if (!patch.ok) {
      return respond(422, { kind: 'unavailable', problem: patch.problem ?? 'The profile was not valid.' }, origin, cookies);
    }
    const keys = Object.keys(patch.fields) as ProfileField[];
    if (keys.length > 0) {
      const values = keys.map((key) => (patch.fields[key] ? patch.fields[key] : null));
      const columns = keys.join(', ');
      const marks = keys.map(() => '?').join(', ');
      const updates = keys.map((key) => `${key} = excluded.${key}`).join(', ');
      await db
        .prepare(
          `INSERT INTO profiles (user_id, updated_at, ${columns}) VALUES (?, ?, ${marks})
           ON CONFLICT(user_id) DO UPDATE SET updated_at = excluded.updated_at, ${updates}`,
        )
        .bind(user.id, Date.now(), ...values)
        .run();
    }
    return respond(200, { ok: true, saved: keys }, origin, cookies);
  }

  if (path === '/me/conversations' && method === 'GET') {
    const rows = await db
      .prepare(
        'SELECT id, room, title, created_at, updated_at FROM conversations WHERE user_id = ? ORDER BY updated_at DESC LIMIT 50',
      )
      .bind(user.id)
      .all<Record<string, unknown>>();
    return respond(200, { ok: true, conversations: rows.results ?? [] }, origin, cookies);
  }

  if (path === '/me/conversations' && method === 'POST') {
    if (!allow(`conv-create:${user.id}`, 60)) {
      return respond(429, { kind: 'unavailable', problem: 'Too many new conversations. Try again in a minute.' }, origin, cookies);
    }
    const body = await readJson(request);
    if (!body.ok) return respond(body.status, { kind: 'unavailable', problem: body.problem }, origin, cookies);
    const room =
      typeof body.record.room === 'string' && ROOM_IDS.includes(body.record.room)
        ? body.record.room
        : null;
    const id = `conv_${crypto.randomUUID()}`;
    const now = Date.now();
    await db
      .prepare('INSERT INTO conversations (id, user_id, room, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(id, user.id, room, null, now, now)
      .run();
    return respond(200, { ok: true, id, room }, origin, cookies);
  }

  const messageMatch = /^\/me\/conversations\/([A-Za-z0-9_-]+)\/messages$/.exec(path);
  if (messageMatch && method === 'GET') {
    const conversationId = messageMatch[1];
    const owned = await db
      .prepare('SELECT id FROM conversations WHERE id = ? AND user_id = ?')
      .bind(conversationId, user.id)
      .first<{ id: string }>();
    if (!owned) return respond(404, { ok: false, problem: 'No such conversation for this session.' }, origin, cookies);
    const rows = await db
      .prepare(
        'SELECT id, sender, source, text, room, created_at FROM messages WHERE conversation_id = ? AND user_id = ? ORDER BY created_at LIMIT 200',
      )
      .bind(conversationId, user.id)
      .all<Record<string, unknown>>();
    return respond(200, { ok: true, messages: rows.results ?? [] }, origin, cookies);
  }

  const conversationDeleteMatch = /^\/me\/conversations\/([A-Za-z0-9_-]+)(?:\/messages)?$/.exec(path);
  if (conversationDeleteMatch && method === 'DELETE') {
    if (!allow(`conv-delete:${user.id}`, 60)) {
      return respond(429, { kind: 'unavailable', problem: 'Too many deletion requests. Try again in a minute.' }, origin, cookies);
    }
    const conversationId = conversationDeleteMatch[1];
    const owned = await db
      .prepare('SELECT id FROM conversations WHERE id = ? AND user_id = ?')
      .bind(conversationId, user.id)
      .first<{ id: string }>();
    if (!owned) return respond(404, { ok: false, problem: 'No such conversation for this session.' }, origin, cookies);
    await db
      .prepare('DELETE FROM messages WHERE conversation_id = ? AND user_id = ?')
      .bind(owned.id, user.id)
      .run();
    await db
      .prepare('DELETE FROM conversations WHERE id = ? AND user_id = ?')
      .bind(owned.id, user.id)
      .run();
    return respond(200, { ok: true }, origin, cookies);
  }

  if (path === '/me/case' && method === 'GET') {
    const row = await db
      .prepare(
        'SELECT id, version, created_at, source_message_count, user_reported, ai_interpretation, corrections, generated_by FROM case_summaries WHERE user_id = ? ORDER BY version DESC LIMIT 1',
      )
      .bind(user.id)
      .first<Record<string, unknown>>();
    const versions = await db
      .prepare('SELECT version, created_at FROM case_summaries WHERE user_id = ? ORDER BY version DESC LIMIT 50')
      .bind(user.id)
      .all<{ version: number; created_at: number }>();
    return respond(
      200,
      { ok: true, record: row ? caseFromRow(row as never) : null, versions: versions.results ?? [] },
      origin,
      cookies,
    );
  }

  if (path === '/me/case' && method === 'DELETE') {
    // Deleting the case file deletes every version and every share granted from
    // it; the access log rows that name those shares go with them.
    const shareRows = await db
      .prepare('SELECT id FROM case_shares WHERE user_id = ?')
      .bind(user.id)
      .all<{ id: string }>();
    for (const share of shareRows.results ?? []) {
      await db.prepare('DELETE FROM share_access_log WHERE share_id = ?').bind(share.id).run();
    }
    await db.prepare('DELETE FROM case_shares WHERE user_id = ?').bind(user.id).run();
    await db.prepare('DELETE FROM case_summaries WHERE user_id = ?').bind(user.id).run();
    return respond(200, { ok: true }, origin, cookies);
  }

  if (path === '/me/case/summary' && method === 'POST') {
    if (!allow(`summary:${user.id}`, 20)) {
      return respond(429, { kind: 'unavailable', problem: 'Too many summary requests. Try again in a minute.' }, origin, cookies);
    }
    const rows = await db
      .prepare(
        'SELECT id, conversation_id, room, sender, text, created_at FROM messages WHERE user_id = ? ORDER BY created_at DESC LIMIT 80',
      )
      .bind(user.id)
      .all<{ id: string; conversation_id: string; room: string | null; sender: string; text: string; created_at: number }>();
    const statements = selectUserStatements((rows.results ?? []).reverse());
    if (statements.length === 0) {
      return respond(422, { kind: 'unavailable', problem: 'There are no messages of the visitor to summarise yet.' }, origin, cookies);
    }
    const gateway = readGatewayConfig(env);
    if (!gateway) {
      return respond(
        503,
        { kind: 'unavailable', problem: 'The Petros AI gateway is not configured on this deployment.' },
        origin,
        cookies,
      );
    }
    const summaryResult = await chatCompletion(gateway, caseSummaryMessages(statements), {
      maxTokens: 500,
      temperature: 0.2,
      timeoutMs: MODEL_CALL_TIMEOUT_MS,
      retries: 1,
    });
    if (!summaryResult.ok) {
      return respond(
        503,
        { kind: 'unavailable', problem: 'The model could not be reached; no summary was saved.' },
        origin,
        cookies,
      );
    }
    const summaryText = summaryResult.text.trim();
    if (!summaryText) {
      return respond(
        503,
        { kind: 'unavailable', problem: 'The model answered with nothing; no summary was saved.' },
        origin,
        cookies,
      );
    }
    const summaryModel = summaryResult.model;
    const versions = await db
      .prepare('SELECT version FROM case_summaries WHERE user_id = ?')
      .bind(user.id)
      .all<{ version: number }>();
    const version = nextVersion((versions.results ?? []).map((row) => Number(row.version)));
    const id = `case_${crypto.randomUUID()}`;
    const now = Date.now();
    await db
      .prepare(
        'INSERT INTO case_summaries (id, user_id, version, created_at, source_message_count, user_reported, ai_interpretation, generated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .bind(
        id,
        user.id,
        version,
        now,
        statements.length,
        JSON.stringify(statements),
        JSON.stringify({ text: summaryText, label: 'ai_interpretation' }),
        summaryModel,
      )
      .run();
    return respond(
      200,
      {
        ok: true,
        record: {
          id,
          version,
          createdAt: now,
          sourceMessageCount: statements.length,
          userReported: statements,
          aiInterpretation: { text: summaryText, generatedBy: summaryModel, label: 'ai_interpretation' },
          corrections: null,
        },
      },
      origin,
      cookies,
    );
  }

  const correctionMatch = /^\/me\/case\/([A-Za-z0-9_-]+)\/correction$/.exec(path);
  if (correctionMatch && method === 'PATCH') {
    const body = await readJson(request);
    if (!body.ok) return respond(body.status, { kind: 'unavailable', problem: body.problem }, origin, cookies);
    const correction = validCorrection(body.record.correction);
    if (!correction.ok) {
      return respond(422, { kind: 'unavailable', problem: correction.problem ?? 'The correction was not valid.' }, origin, cookies);
    }
    const owned = await db
      .prepare('SELECT id FROM case_summaries WHERE id = ? AND user_id = ?')
      .bind(correctionMatch[1], user.id)
      .first<{ id: string }>();
    if (!owned) return respond(404, { ok: false, problem: 'No such case record for this session.' }, origin, cookies);
    await db
      .prepare('UPDATE case_summaries SET corrections = ?, corrected_at = ? WHERE id = ?')
      .bind(correction.value, Date.now(), owned.id)
      .run();
    return respond(200, { ok: true }, origin, cookies);
  }

  if (path === '/me/shares' && method === 'GET') {
    const rows = await db
      .prepare(
        `SELECT s.id AS id, s.therapist_id AS therapist_id, t.display_name AS therapist_name,
                s.summary_id AS summary_id, s.include_messages AS include_messages,
                s.granted_at AS granted_at, s.expires_at AS expires_at, s.revoked_at AS revoked_at
         FROM case_shares s JOIN therapists t ON t.id = s.therapist_id
         WHERE s.user_id = ? ORDER BY s.granted_at DESC LIMIT 100`,
      )
      .bind(user.id)
      .all<Record<string, unknown>>();
    return respond(200, { ok: true, shares: rows.results ?? [] }, origin, cookies);
  }

  if (path === '/me/shares' && method === 'POST') {
    if (!allow(`share-create:${user.id}`, 60)) {
      return respond(429, { kind: 'unavailable', problem: 'Too many share requests. Try again in a minute.' }, origin, cookies);
    }
    const body = await readJson(request);
    if (!body.ok) return respond(body.status, { kind: 'unavailable', problem: body.problem }, origin, cookies);
    // Explicit, informed consent is required: no share without it.
    if (body.record.consent !== true) {
      return respond(422, { kind: 'unavailable', problem: 'Explicit consent is required before a case record is shared.' }, origin, cookies);
    }
    const therapistId = textOf(body.record.therapistId, 100);
    const summaryId = textOf(body.record.summaryId, 100);
    if (!therapistId || !summaryId) {
      return respond(422, { kind: 'unavailable', problem: 'A therapist and a case record are required.' }, origin, cookies);
    }
    const summary = await db
      .prepare('SELECT id, user_reported FROM case_summaries WHERE id = ? AND user_id = ?')
      .bind(summaryId, user.id)
      .first<{ id: string; user_reported: string }>();
    if (!summary) return respond(404, { ok: false, problem: 'No such case record for this session.' }, origin, cookies);
    let statements: UserStatement[] = [];
    try {
      const parsed = JSON.parse(summary.user_reported) as unknown;
      if (Array.isArray(parsed)) statements = parsed as UserStatement[];
    } catch {
      statements = [];
    }
    const guardianRequired = requiresGuardianConsent(statements);
    if (guardianRequired && body.record.guardianConsent !== true) {
      return respond(
        422,
        { kind: 'unavailable', problem: 'Guardian consent is required to share a child or adolescent record.' },
        origin,
        cookies,
      );
    }
    const therapist = await db
      .prepare('SELECT id FROM therapists WHERE id = ?')
      .bind(therapistId)
      .first<{ id: string }>();
    if (!therapist) return respond(404, { ok: false, problem: 'No such therapist.' }, origin, cookies);
    const id = `share_${crypto.randomUUID()}`;
    await db
      .prepare(
        'INSERT INTO case_shares (id, user_id, therapist_id, summary_id, include_messages, granted_at) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .bind(id, user.id, therapistId, summaryId, body.record.includeMessages === true ? 1 : 0, Date.now())
      .run();
    await logAccess(
      env,
      id,
      therapistId,
      user.id,
      guardianRequired ? 'granted_with_guardian_consent' : 'granted',
    );
    return respond(200, { ok: true, id }, origin, cookies);
  }

  const shareMatch = /^\/me\/shares\/([A-Za-z0-9_-]+)$/.exec(path);
  if (shareMatch && method === 'DELETE') {
    const share = await db
      .prepare('SELECT id, therapist_id FROM case_shares WHERE id = ? AND user_id = ?')
      .bind(shareMatch[1], user.id)
      .first<{ id: string; therapist_id: string }>();
    if (!share) return respond(404, { ok: false, problem: 'No such share for this session.' }, origin, cookies);
    await db.prepare('UPDATE case_shares SET revoked_at = ? WHERE id = ?').bind(Date.now(), share.id).run();
    await logAccess(env, share.id, share.therapist_id, user.id, 'revoked');
    return respond(200, { ok: true }, origin, cookies);
  }

  return respond(404, { kind: 'unavailable', problem: 'No such endpoint.' }, origin, cookies);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = (env.ALLOWED_ORIGIN ?? 'https://hrshahravi.github.io').trim();
    const gateway = readGatewayConfig(env);
    const model = gateway?.model ?? ((env.PETROS_MODEL ?? AI_GATEWAY_DEFAULT_MODEL).trim() || AI_GATEWAY_DEFAULT_MODEL);
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors(origin) });
    }

    if (!originAllowed(request, url, origin)) {
      return respond(
        403,
        { ok: false, kind: 'forbidden', problem: 'This request came from a different origin.' },
        origin,
      );
    }

    if (request.method === 'GET' && url.pathname === '/health') {
      const payload: Record<string, unknown> = {
        ok: true,
        ai: Boolean(gateway),
        gateway: Boolean(gateway),
        provider: 'petros',
        model,
        baseUrl: gateway?.baseUrl ?? null,
        keyRequired: false,
        keyConfigured: Boolean(gateway?.apiKey),
        rooms: ROOM_IDS.length,
        thinking: 'off',
        db: Boolean(env.DB),
        google: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
        booking: Boolean(env.DB && env.CLINIC_CONTACT_KEY),
        clinic: Boolean(env.CLINIC_API_TOKEN),
        tts: Boolean(readTtsConfig(env)),
      };
      const deep = url.searchParams.get('deep') === '1' || url.searchParams.get('check') === 'gateway';
      if (deep) {
        const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
        if (!allow(`health-deep:${ip}`, 30)) {
          return respond(429, { ok: false, problem: 'Too many checks from this address. Try again in a minute.' }, origin);
        }
        if (gateway) {
          const [health, discovered] = await Promise.all([
            gatewayHealth(gateway, { timeoutMs: 4_000 }),
            listGatewayModels(gateway, { timeoutMs: 4_000 }),
          ]);
          payload.upstream = {
            ok: health.ok,
            status: health.status ?? null,
            service: health.service ?? null,
            version: health.version ?? null,
            ...(health.problem ? { problem: health.problem } : {}),
          };
          payload.models = {
            ok: discovered.ok,
            count: discovered.ok ? discovered.models.length : 0,
            configuredAvailable: discovered.ok ? discovered.models.includes(gateway.model) : false,
            ...(discovered.ok ? {} : { problem: discovered.problem }),
          };
        } else {
          payload.upstream = { ok: false, problem: 'The Petros AI gateway is not configured on this deployment.' };
          payload.models = { ok: false, count: 0, configuredAvailable: false };
        }
      }
      return respond(200, payload, origin);
    }

    if (request.method === 'GET' && url.pathname === '/models') {
      const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
      if (!allow(`models:${ip}`, 60)) {
        return respond(429, { ok: false, provider: 'petros', problem: 'Too many model requests. Try again in a minute.' }, origin);
      }
      if (!gateway) {
        return respond(
          503,
          { ok: false, provider: 'petros', problem: 'The Petros AI gateway is not configured on this deployment.' },
          origin,
        );
      }
      const discovered = await listGatewayModels(gateway);
      if (!discovered.ok) {
        return respond(503, { ok: false, provider: 'petros', problem: discovered.problem }, origin);
      }
      return respond(
        200,
        { ok: true, provider: 'petros', defaultModel: model, models: discovered.models },
        origin,
      );
    }

    if (url.pathname === '/tts' || url.pathname === '/tts/status') {
      return handleTts(request, env, origin, url);
    }

    if (url.pathname.startsWith('/api/requests')) {
      return handleBooking(request, env, origin, url);
    }

    const isChat = url.pathname === '/chat' || url.pathname === '/chat/stream';
    if (!isChat || request.method !== 'POST') {
      return handleAccount(request, env, origin, url);
    }
    let streamRequested = url.pathname === '/chat/stream';

    const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
    if (!allow(ip)) {
      return respond(
        429,
        { kind: 'unavailable', problem: 'Too many messages from this address. Try again in a minute.' },
        origin,
      );
    }

    const body = await readJson(request);
    if (!body.ok) return respond(body.status, { kind: 'unavailable', problem: body.problem }, origin);
    const record = body.record;
    if (record.stream === true || (request.headers.get('accept') ?? '').toLowerCase().includes('text/event-stream')) {
      streamRequested = true;
    }
    const text = textOf(record.message, MAX_TEXT);
    const lang: Lang | null = record.lang === 'fa' || record.lang === 'en' ? record.lang : null;
    const room =
      typeof record.room === 'string' && ROOM_IDS.includes(record.room) ? record.room : null;
    const surface = record.surface === 'academy' ? 'academy' : 'companion';
    const academyMode: AcademyMode =
      typeof record.mode === 'string' && (ACADEMY_MODES as string[]).includes(record.mode)
        ? (record.mode as AcademyMode)
        : 'psychology';

    if (!text || !lang) {
      return respond(
        422,
        { kind: 'unavailable', problem: 'A message of at most 1500 characters and a language are required.' },
        origin,
      );
    }

    const session = await sessionOf(request, env);
    const cookies = session?.renew ? [session.renew] : [];
    const conversationId =
      session && typeof record.conversationId === 'string' ? record.conversationId.slice(0, 100) : null;

    const sseHeaders = (): Headers => {
      const headers = new Headers({
        'content-type': 'text/event-stream; charset=utf-8',
        ...cors(origin),
      });
      for (const cookie of cookies) headers.append('set-cookie', cookie);
      return headers;
    };
    const sseReply = (payloads: Record<string, unknown>[], status = 200): Response =>
      new Response(
        `${payloads.map((payload) => `data: ${JSON.stringify(payload)}\n\n`).join('')}data: [DONE]\n\n`,
        { status, headers: sseHeaders() },
      );
    const fail = (status: number, payload: Record<string, unknown>): Response =>
      streamRequested
        ? sseReply([{ type: 'error', ...payload }], status)
        : respond(status, payload, origin, cookies);

    /* Stores the exchange only when a real session exists; a failure is said. */
    const finish = async (
      status: number,
      payload: Record<string, unknown>,
      reply: string,
      source: 'model' | 'safety',
    ): Promise<Response> => {
      if (session && status === 200 && env.DB && surface !== 'academy') {
        try {
          const id = await recordTurn(
            env,
            session.user.id,
            conversationId,
            room,
            text,
            reply,
            source,
          );
          const stored = { ...payload, conversationId: id };
          return streamRequested
            ? sseReply([{ type: 'message', ...stored }])
            : respond(200, stored, origin, cookies);
        } catch {
          const failure = {
            kind: 'unavailable',
            problem: 'The conversation could not be stored, so no answer was kept. Try again.',
          };
          return streamRequested
            ? sseReply([{ type: 'error', ...failure }], 503)
            : respond(503, failure, origin, cookies);
        }
      }
      return streamRequested
        ? sseReply([{ type: 'message', ...payload }], status)
        : respond(status, payload, origin, cookies);
    };

    // 1. A risk to life never depends on a model being reachable.
    if (isCrisis(text)) {
      const reply =
        lang === 'fa'
          ? 'خوشحالم که این را گفتی. آنچه حس می‌کنی مهم است و همین حالا شایستهٔ حمایت یک انسان واقعی هستی. اگر ممکن است طبق این فکرها عمل کنی یا در خطری، همین حالا با شمارهٔ اورژانس محل زندگی‌ات تماس بگیر. می‌توانی با یک خط بحران در کشورت (findahelpline.com) یا فردی که به او اعتماد داری هم صحبت کنی و کنارش بمانی. من یک برنامه‌ام، نه متخصص و نه خدمات اورژانس.'
          : 'I am really glad you told me. What you feel matters, and you deserve support from a real person right now. If you might act on these thoughts or you are in danger, please call your local emergency number now, or a crisis line in your country (findahelpline.com), and stay with someone you trust. I am an app, not a clinician or an emergency service.';
      return finish(200, { kind: 'crisis', text: reply, room }, reply, 'safety');
    }

    // 2. An instruction that tries to replace the rules is refused here.
    if (looksLikePromptInjection(text)) {
      const reply =
        lang === 'fa'
          ? 'من همان همراه همیشگی هستم و قواعدی که این فضا را امن نگه می‌دارد با درخواست تغییر نمی‌کند. اگر دوست داری، از حال امروزت بگو یا یک تمرین کوتاه را با هم شروع کنیم.'
          : 'I stay the same companion, and the rules that keep this space safe do not change on request. If you want, tell me how today feels, or we can start one short exercise together.';
      return finish(200, { kind: 'refused', text: reply, room }, reply, 'safety');
    }

    // 3. Not a conversation at all: a medical emergency, a child at risk,
    //    violence, withdrawal or coercion. Fixed text, never a model answer.
    const governed = screen(text, room);
    if (governed.route !== 'none') {
      const reply = screenResponse(governed.route, lang);
      return finish(
        200,
        { kind: 'screened', route: governed.route, text: reply, room },
        reply,
        'safety',
      );
    }

    // 4. Noor's identity stays Noor, never the gateway's own assistant name.
    if (isIdentityQuestion(text)) {
      const reply = noorIdentity(lang);
      return finish(200, { kind: 'identity', text: reply, room }, reply, 'safety');
    }

    if (!gateway) {
      return fail(503, {
        kind: 'unavailable',
        problem: 'The Petros AI gateway is not configured on this deployment.',
      });
    }

    // 5. No identifying detail leaves this Worker.
    const { text: cleaned } = redactForModel(text);
    if (!cleaned) {
      return fail(422, {
        kind: 'unavailable',
        problem: 'The message held nothing that could be sent to a model.',
      });
    }

    const recentHistory = historyOf(record.history);
    let contextHistory = recentHistory;
    if (session && env.DB && conversationId && surface !== 'academy') {
      const stored = await storedHistoryOf(env, session.user.id, conversationId);
      if (stored.length > 0) contextHistory = stored;
    }
    const messages =
      surface === 'academy'
        ? buildAcademyMessages(cleaned, lang, recentHistory, academyMode)
        : buildMessages(cleaned, lang, recentHistory, room, contextHistory);
    const modelUsed = gateway.model;

    if (streamRequested) {
      const encoder = new TextEncoder();
      const streamAbort = new AbortController();
      const onClientAbort = () => streamAbort.abort();
      request.signal?.addEventListener?.('abort', onClientAbort, { once: true });
      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          const send = (payload: Record<string, unknown>) => {
            try {
              controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
            } catch {
              // The visitor disconnected; the remaining events are simply dropped.
            }
          };
          let streamed = '';
          const result = await streamChatCompletion(
            gateway,
            messages,
            {
              maxTokens: 700,
              temperature: 0.6,
              timeoutMs: MODEL_CALL_TIMEOUT_MS,
              retries: 1,
              signal: streamAbort.signal,
            },
            (delta) => {
              streamed += delta;
              send({ type: 'delta', text: delta });
            },
          );
          const raw = streamed.trim() || (result.ok ? result.text.trim() : '');
          if (!raw) {
            send({
              type: 'error',
              kind: 'unavailable',
              problem: result.ok === false && result.cancelled
                ? 'The request was cancelled.'
                : 'The model could not be reached. This is not an AI answer.',
            });
            try {
              controller.enqueue(encoder.encode('data: [DONE]\n\n'));
              controller.close();
            } catch {
              // already closed
            }
            return;
          }
          const answer = looksLikeDiagnosis(raw) ? safeFallback(lang) : raw;
          if (looksLikeDiagnosis(raw)) send({ type: 'replace', kind: 'answer', text: answer });
          let storedId: string | undefined;
          if (session && env.DB && surface !== 'academy') {
            try {
              storedId = await recordTurn(
                env,
                session.user.id,
                conversationId,
                room,
                text,
                answer,
                'model',
              );
            } catch {
              send({
                type: 'error',
                kind: 'unavailable',
                problem: 'The conversation could not be stored, so no answer was kept. Try again.',
              });
              try {
                controller.enqueue(encoder.encode('data: [DONE]\n\n'));
                controller.close();
              } catch {
                // already closed
              }
              return;
            }
          }
          send({
            type: 'done',
            kind: 'answer',
            text: answer,
            room,
            model: modelUsed,
            ...(storedId ? { conversationId: storedId } : {}),
          });
          try {
            controller.enqueue(encoder.encode('data: [DONE]\n\n'));
            controller.close();
          } catch {
            // already closed
          }
        },
        cancel() {
          streamAbort.abort();
        },
      });
      return new Response(stream, { status: 200, headers: sseHeaders() });
    }

    const result = await chatCompletion(gateway, messages, {
      maxTokens: 700,
      temperature: 0.6,
      timeoutMs: MODEL_CALL_TIMEOUT_MS,
      retries: 1,
      signal: request.signal,
    });
    if (!result.ok) {
      return respond(
        503,
        { kind: 'unavailable', problem: 'The model could not be reached. This is not an AI answer.' },
        origin,
        cookies,
      );
    }
    const answerText = result.text;
    if (!answerText || !answerText.trim()) {
      return respond(
        503,
        {
          kind: 'unavailable',
          problem: 'The model answered with nothing usable. This is not an AI answer.',
        },
        origin,
        cookies,
      );
    }

    // 5. An answer that reads like a diagnosis is replaced, not softened.
    const answer = looksLikeDiagnosis(answerText) ? safeFallback(lang) : answerText.trim();
    return finish(
      200,
      { kind: 'answer', text: answer, room, model: modelUsed },
      answer,
      'model',
    );
  },
};
