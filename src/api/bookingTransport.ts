/*
 * The one place the browser talks to the clinic's booking service.
 *
 * The service is the Worker's `/api/requests` routes, configured by
 * `VITE_BOOKING_API_URL`; without it (or without the clinic's contact key on
 * the Worker) every request stays in the visitor's own browser and says so.
 * When the clinic has a host, only this module changes — the request flow, the
 * reference and the wording of the receipt stay exactly as they are.
 *
 * Two rules this module keeps, whatever the service does:
 *
 * - It never claims delivery it did not have. A timeout, a refusal or a network
 *   error all end in `local-only`, with the reason, so the receipt can say that
 *   the clinic has not received the request.
 * - It sends the clinic only what the clinic needs: no other note, no mood, no
 *   health detail is part of the payload.
 */
export type Delivery = 'local-only' | 'sent-to-clinic';

export interface DeliverableRequest {
  therapistId: string;
  therapistNameFa: string;
  mode: 'online' | 'in-person';
  date: string;
  window: string;
  fullName: string;
  mobile: string;
}

export interface DeliveryResult {
  delivery: Delivery;
  /** The clinic's own reference, when the service accepted the request. */
  reference?: string;
  /** Why the clinic did not receive it, in a sentence fit to show a visitor. */
  problem?: string;
}

export interface DeliveryOptions {
  baseUrl?: string;
  fetcher?: typeof fetch;
  timeoutMs?: number;
}

const TIMEOUT_MS = 8000;

/**
 * Which path this build uses.
 *
 * Only an https address is accepted: a request carrying a name and a phone
 * number must never travel over plain http, whatever a mobile keyboard typed.
 */
export function transportFor(baseUrl: string | undefined): 'local' | 'http' {
  if (!baseUrl) return 'local';
  return /^https:\/\/[a-z0-9.-]+(\/|$)/i.test(baseUrl.trim()) ? 'http' : 'local';
}

export async function deliverRequest(
  request: DeliverableRequest,
  options: DeliveryOptions = {},
): Promise<DeliveryResult> {
  if (transportFor(options.baseUrl) === 'local') return { delivery: 'local-only' };

  const base = (options.baseUrl as string).trim().replace(/\/+$/, '');
  const fetcher = options.fetcher ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? TIMEOUT_MS);

  try {
    const response = await fetcher(`${base}/api/requests`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(request),
      signal: controller.signal,
    });
    if (!response.ok) {
      return {
        delivery: 'local-only',
        problem: `The clinic service answered ${response.status}, so it has not received this request.`,
      };
    }
    const body = (await response.json()) as { request?: { reference?: unknown } };
    const reference = body.request?.reference;
    return {
      delivery: 'sent-to-clinic',
      ...(typeof reference === 'string' ? { reference } : {}),
    };
  } catch {
    return {
      delivery: 'local-only',
      problem: 'The clinic service could not be reached, so it has not received this request.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export interface ClinicStatusRequest {
  reference: string;
  therapistId: string;
  therapistNameFa: string;
  mode: 'online' | 'in-person';
  date: string;
  window: string;
  status: 'pending-confirmation' | 'confirmed' | 'cancelled';
  createdAt: string;
  updatedAt: string;
}

export interface StatusResult {
  ok: boolean;
  request?: ClinicStatusRequest;
  problem?: string;
}

/**
 * Looks up one request's status with the reference and the mobile used to make
 * it. The Worker decrypts the sealed contact only to compare the mobile and
 * returns no name or phone number. A local-only request and a wrong mobile both
 * report honestly why no status was read.
 */
export async function checkRequestStatus(
  lookup: { reference: string; mobile: string },
  options: DeliveryOptions = {},
): Promise<StatusResult> {
  if (transportFor(options.baseUrl) === 'local') {
    return { ok: false, problem: 'The clinic service is not configured for this build.' };
  }
  const base = (options.baseUrl as string).trim().replace(/\/+$/, '');
  const fetcher = options.fetcher ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? TIMEOUT_MS);
  try {
    const response = await fetcher(`${base}/api/requests/status`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ reference: lookup.reference, mobile: lookup.mobile }),
      signal: controller.signal,
    });
    let body: Record<string, unknown> = {};
    try {
      body = (await response.json()) as Record<string, unknown>;
    } catch {
      body = {};
    }
    if (!response.ok) {
      return {
        ok: false,
        problem:
          typeof body.problem === 'string'
            ? body.problem
            : `The clinic service answered ${response.status}.`,
      };
    }
    const raw = body.request;
    if (!raw || typeof raw !== 'object') {
      return { ok: false, problem: 'The clinic service answered in an unexpected shape.' };
    }
    const record = raw as Record<string, unknown>;
    if (
      typeof record.reference !== 'string' ||
      typeof record.therapistNameFa !== 'string' ||
      typeof record.date !== 'string' ||
      typeof record.window !== 'string'
    ) {
      return { ok: false, problem: 'The clinic service answered in an unexpected shape.' };
    }
    return {
      ok: true,
      request: {
        reference: record.reference,
        therapistId: typeof record.therapistId === 'string' ? record.therapistId : '',
        therapistNameFa: record.therapistNameFa,
        mode: record.mode === 'online' ? 'online' : 'in-person',
        date: record.date,
        window: record.window,
        status:
          record.status === 'confirmed' || record.status === 'cancelled'
            ? record.status
            : 'pending-confirmation',
        createdAt: typeof record.createdAt === 'string' ? record.createdAt : '',
        updatedAt: typeof record.updatedAt === 'string' ? record.updatedAt : '',
      },
    };
  } catch {
    return { ok: false, problem: 'The clinic service could not be reached.' };
  } finally {
    clearTimeout(timer);
  }
}
