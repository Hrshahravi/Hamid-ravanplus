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

/**
 * The Worker's problem sentences are developer text; the Persian screen shows
 * a Persian sentence for the cases it knows, and a plain failure otherwise.
 */
export function accountProblem(problem: string, fa: boolean): string {
  if (!fa) return problem;
  if (/[\u0600-\u06FF]/.test(problem)) return problem;
  const known: [RegExp, string][] = [
    [/database is not configured/i, 'پایگاه دادهٔ حساب هنوز روی این نسخه تنظیم نشده است.'],
    [/AI gateway is not configured/i, 'سرویس هوش مصنوعی روی این نسخه تنظیم نشده است.'],
    [/No anonymous session/i, 'نشست بی‌نام این صفحه پیدا نشد؛ صفحه را تازه کنید.'],
    [/No such conversation/i, 'این گفت‌وگو برای این نشست پیدا نشد.'],
    [/Explicit consent is required/i, 'رضایت صریح شما برای اشتراک‌گذاری لازم است.'],
    [
      /Guardian consent is required/i,
      'برای به اشتراک‌گذاری پروندهٔ کودک یا نوجوان، رضایت سرپرست قانونی لازم است.',
    ],
    [/A therapist and a case record are required/i, 'انتخاب درمانگر و خلاصهٔ پرونده لازم است.'],
    [/No such therapist/i, 'این درمانگر در سامانهٔ درمانگران ثبت نشده است.'],
    [/access code/i, 'کد دسترسی درمانگر پذیرفته نشد.'],
    [/therapist session is required/i, 'ورود درمانگر لازم است.'],
    [/Too many requests|Too many access-code attempts/i, 'درخواست‌ها زیاد بود؛ کمی بعد دوباره تلاش کنید.'],
    [/clinic token is required/i, 'توکن کلینیک لازم است یا پذیرفته نشد.'],
    [/clinic contact key is not configured/i, 'کلید تماس کلینیک روی این نسخه تنظیم نشده است.'],
    [/no messages of the visitor/i, 'هنوز پیام نوشته‌شده‌ای برای ساختن خلاصه نیست.'],
    [/model (could not be reached|answered with nothing)/i, 'مدل در این لحظه پاسخ نداد؛ دوباره تلاش کنید.'],
    [/No such endpoint/i, 'این سرویس در این نسخه در دسترس نیست.'],
    [/Google.*(not configured|sign-in)/i, 'ورود با گوگل هنوز روی سرور فعال نشده است.'],
  ];
  for (const [pattern, message] of known) {
    if (pattern.test(problem)) return message;
  }
  return 'درخواست انجام نشد؛ لطفاً دوباره تلاش کنید.';
}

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

export interface AccountExport {
  exportedAt: number;
  profile: Record<string, string> | null;
  conversations: { id: string; room: string | null; title?: string | null; created_at?: number; updated_at?: number }[];
  messages: StoredMessage[];
  cases: CaseRecordView[];
  shares: ShareRow[];
}

/** Every record this anonymous account owns, for the visitor's own download. */
export function exportAccountData(): Promise<AccountResult<AccountExport>> {
  return call('/me/export', { method: 'GET' });
}

/** Deletes this anonymous account and every conversation, case, share and profile it owns. */
export function deleteAccount(): Promise<AccountResult<{}>> {
  return call('/me/account', { method: 'DELETE' });
}

export function saveProfile(
  fields: Record<string, string>,
): Promise<AccountResult<{ saved: string[] }>> {
  return call('/me/profile', { method: 'PATCH', body: JSON.stringify(fields) });
}

export interface CaseRecordView {
  id: string;
  version: number;
  createdAt?: number;
  sourceMessageCount?: number;
  userReported: { messageId: string; conversationId: string; room?: string | null; text: string; createdAt?: number }[];
  aiInterpretation: { text: string; generatedBy?: string; label: 'ai_interpretation' };
  corrections: string | null;
}

export interface ShareRow {
  id: string;
  therapist_id: string;
  therapist_name?: string;
  summary_id: string;
  include_messages: number;
  granted_at: number;
  expires_at?: number | null;
  revoked_at?: number | null;
}

export interface TherapistCaseEntry {
  shareId: string;
  userId: string;
  record: CaseRecordView;
  messages?: StoredMessage[];
}

export function loadCaseRecord(): Promise<
  AccountResult<{ record: CaseRecordView | null; versions: { version: number; created_at: number }[] }>
> {
  return call('/me/case', { method: 'GET' });
}

export function generateCaseSummary(): Promise<AccountResult<{ record: CaseRecordView }>> {
  return call('/me/case/summary', { method: 'POST', body: '{}' });
}

/** Deletes every version of this anonymous user's case file and its shares. */
export function deleteCaseRecord(): Promise<AccountResult<{}>> {
  return call('/me/case', { method: 'DELETE' });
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
  guardianConsent?: boolean;
  consent: true;
}): Promise<AccountResult<{ id: string }>> {
  return call('/me/shares', { method: 'POST', body: JSON.stringify(options) });
}

export function listShares(): Promise<AccountResult<{ shares: ShareRow[] }>> {
  return call('/me/shares', { method: 'GET' });
}

export function revokeShare(id: string): Promise<AccountResult<{}>> {
  return call(`/me/shares/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

/** Therapist access: the code is sent once and the Worker sets an HttpOnly cookie. */
export function therapistLogin(code: string): Promise<AccountResult<{ name: string }>> {
  return call('/therapist/session', { method: 'POST', body: JSON.stringify({ code }) });
}

export function therapistLogout(): Promise<AccountResult<{}>> {
  return call('/therapist/session', { method: 'DELETE' });
}

/** Only shares this authenticated therapist is assigned to are returned. */
export function listTherapistCases(): Promise<AccountResult<{ cases: TherapistCaseEntry[] }>> {
  return call('/therapist/cases', { method: 'GET' });
}

/** Whether Google sign-in is available, and who this session belongs to. */
export interface AuthStatus {
  configured: boolean;
  signedIn: boolean;
  name: string | null;
  email: string | null;
  db?: boolean;
}

export function googleAuthStatus(): Promise<AccountResult<AuthStatus>> {
  return call<AuthStatus>('/auth/status', { method: 'GET' });
}

/** Signs out of the Google account and starts a fresh anonymous session. */
export function googleLogout(): Promise<AccountResult<{}>> {
  return call('/auth/logout', { method: 'POST', body: '{}' });
}

/** The optional Google link: its address starts the real OAuth redirect. */
export function googleAccountUrl(next?: string): string {
  if (!accountApiUrl) return '';
  const base = `${accountApiUrl}/auth/google`;
  return next ? `${base}?next=${encodeURIComponent(next)}` : base;
}
