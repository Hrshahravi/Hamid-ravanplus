/*
 * The browser's way to the anonymous account service.
 *
 * Every request goes with credentials, so the HttpOnly session cookie the
 * Worker set travels with it and nothing about the visitor is kept in
 * localStorage. Without a chat API address there is no account service, and
 * each call says `unavailable` instead of pretending to have worked.
 */
import { chatApiUrl, hasLiveChat } from './chatClient';

/** The Worker's origin, whatever the chat address carries after it. */
export function accountApiBase(chatUrl: string): string {
  const value = chatUrl.trim();
  if (!/^https:\/\//i.test(value)) return '';
  try {
    const url = new URL(value);
    url.pathname = url.pathname.replace(/\/chat\/?$/i, '').replace(/\/$/, '');
    url.search = '';
    url.hash = '';
    return url.toString().replace(/\/$/, '');
  } catch {
    return '';
  }
}

export const accountApiUrl: string = accountApiBase(chatApiUrl);

export type AccountResult<T> = ({ ok: true } & T) | { ok: false; problem: string };

const NETWORK = 'سرویس حساب در دسترس نیست.';

async function call<T>(
  path: string,
  init: RequestInit = {},
): Promise<AccountResult<T>> {
  if (!hasLiveChat() || !accountApiUrl) return { ok: false, problem: NETWORK };
  try {
    const response = await fetch(`${accountApiUrl}${path}`, {
      ...init,
      credentials: 'include',
      headers: { 'content-type': 'application/json', ...(init.headers ?? {}) },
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
            : `سرویس حساب پاسخ ${response.status} داد.`,
      };
    }
    return { ...(body as object), ok: true } as unknown as AccountResult<T>;
  } catch {
    return { ok: false, problem: NETWORK };
  }
}

export function ensureAnonymousSession(): Promise<AccountResult<{ existing: boolean }>> {
  return call<{ existing: boolean }>('/session', { method: 'POST', body: '{}' });
}

export interface StoredConversation {
  id: string;
  room: string | null;
  updated_at?: number;
}

export function listConversations(): Promise<AccountResult<{ conversations: StoredConversation[] }>> {
  return call('/me/conversations', { method: 'GET' });
}

export interface StoredMessage {
  id: string;
  sender: 'user' | 'companion';
  source?: string | null;
  text: string;
  room?: string | null;
  created_at?: number;
}

export function listConversationMessages(
  conversationId: string,
): Promise<AccountResult<{ messages: StoredMessage[] }>> {
  return call(`/me/conversations/${encodeURIComponent(conversationId)}/messages`, {
    method: 'GET',
  });
}

/** Clears one conversation this session owns: its messages and the thread. */
export function deleteConversation(conversationId: string): Promise<AccountResult<{}>> {
  return call(`/me/conversations/${encodeURIComponent(conversationId)}`, { method: 'DELETE' });
}

export function loadProfile(): Promise<AccountResult<{ profile: Record<string, string> | null }>> {
  return call('/me/profile', { method: 'GET' });
}

export function saveProfile(
  fields: Record<string, string>,
): Promise<AccountResult<{ saved: string[] }>> {
  return call('/me/profile', { method: 'PATCH', body: JSON.stringify(fields) });
}

export function loadCaseRecord(): Promise<
  AccountResult<{ record: unknown; versions: { version: number; created_at: number }[] }>
> {
  return call('/me/case', { method: 'GET' });
}

export function generateCaseSummary(): Promise<AccountResult<{ record: unknown }>> {
  return call('/me/case/summary', { method: 'POST', body: '{}' });
}

export function correctCaseRecord(id: string, correction: string): Promise<AccountResult<{}>> {
  return call(`/me/case/${encodeURIComponent(id)}/correction`, {
    method: 'PATCH',
    body: JSON.stringify({ correction }),
  });
}

export function createShare(options: {
  therapistId: string;
  summaryId: string;
  includeMessages?: boolean;
  consent: true;
}): Promise<AccountResult<{ id: string }>> {
  return call('/me/shares', { method: 'POST', body: JSON.stringify(options) });
}

export function listShares(): Promise<AccountResult<{ shares: unknown[] }>> {
  return call('/me/shares', { method: 'GET' });
}

export function revokeShare(id: string): Promise<AccountResult<{}>> {
  return call(`/me/shares/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

/** The optional Google link: its address starts the real OAuth redirect. */
export function googleAccountUrl(): string {
  return accountApiUrl ? `${accountApiUrl}/auth/google` : '';
}
