import { accountApiUrl, accountProblem, type AccountResult } from './accountClient';
import { hasLiveChat } from './chatClient';

/*
 * The clinic-side booking queue API.
 *
 * The visitor's name and mobile number are sealed on the Worker; the clinic
 * enters its bearer token at runtime (never in the bundle or localStorage) to
 * list requests, change a status and open one contact at a time.
 */
export type ClinicRequestStatus = 'pending-confirmation' | 'confirmed' | 'cancelled';

export interface ClinicRequest {
  reference: string;
  therapistId: string;
  therapistNameFa: string;
  mode: 'online' | 'in-person';
  date: string;
  window: string;
  status: ClinicRequestStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ClinicContact {
  reference: string;
  fullName: string;
  mobile: string;
}

const NETWORK = 'سرویس رزرو کلینیک در دسترس نیست.';

async function clinicCall<T>(
  path: string,
  token: string,
  init: RequestInit = {},
): Promise<AccountResult<T>> {
  if (!hasLiveChat() || !accountApiUrl) return { ok: false, problem: NETWORK };
  try {
    const response = await fetch(`${accountApiUrl}${path}`, {
      ...init,
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        ...(init.headers ?? {}),
      },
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
          typeof body.problem === 'string' ? body.problem : `سرویس کلینیک پاسخ ${response.status} داد.`,
      };
    }
    return { ...(body as object), ok: true } as unknown as AccountResult<T>;
  } catch {
    return { ok: false, problem: NETWORK };
  }
}

export function clinicProblem(problem: string, fa: boolean): string {
  if (problem === NETWORK && !fa) return 'The clinic booking service is unavailable.';
  return accountProblem(problem, fa);
}

const normalizeRequest = (value: unknown): ClinicRequest | null => {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  if (typeof row.reference !== 'string' || typeof row.therapistNameFa !== 'string') return null;
  return {
    reference: row.reference,
    therapistId: typeof row.therapistId === 'string' ? row.therapistId : '',
    therapistNameFa: row.therapistNameFa,
    mode: row.mode === 'online' ? 'online' : 'in-person',
    date: typeof row.date === 'string' ? row.date : '',
    window: typeof row.window === 'string' ? row.window : '',
    status:
      row.status === 'confirmed' || row.status === 'cancelled'
        ? row.status
        : 'pending-confirmation',
    createdAt: typeof row.createdAt === 'string' ? row.createdAt : '',
    updatedAt: typeof row.updatedAt === 'string' ? row.updatedAt : '',
  };
};

export async function listClinicRequests(
  token: string,
): Promise<AccountResult<{ requests: ClinicRequest[] }>> {
  const result = await clinicCall<{ requests?: unknown[] }>('/api/requests', token, { method: 'GET' });
  if (!result.ok) return result;
  const requests = (result.requests ?? [])
    .map(normalizeRequest)
    .filter((entry): entry is ClinicRequest => Boolean(entry));
  return { ok: true, requests };
}

export function updateClinicRequestStatus(
  token: string,
  reference: string,
  status: ClinicRequestStatus,
): Promise<AccountResult<{ request: ClinicRequest }>> {
  return clinicCall(`/api/requests/${encodeURIComponent(reference)}`, token, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export function readClinicContact(
  token: string,
  reference: string,
): Promise<AccountResult<ClinicContact>> {
  return clinicCall(`/api/requests/${encodeURIComponent(reference)}/contact`, token, {
    method: 'GET',
  });
}
