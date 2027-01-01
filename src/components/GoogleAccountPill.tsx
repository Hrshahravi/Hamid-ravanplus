import { Loader2, LogOut } from 'lucide-react';
import { useEffect, useState } from 'react';
import { hasLiveChat } from '../api/chatClient';
import {
  accountProblem,
  googleAccountUrl,
  googleAuthStatus,
  googleLogout,
  type AuthStatus,
} from '../api/accountClient';
import type { LocaleCode } from '../types/mindsync';

/*
 * Optional Google sign-in for visitors who want their conversation history
 * kept on their own Google account across devices. Anonymous use stays the
 * default: without Google the visitor keeps the same local/Worker anonymous
 * session as before. When the server's Google OAuth credentials are not set
 * the button is still shown and explains that plainly instead of opening an
 * error page.
 */

function GoogleMark() {
  return (
    <svg viewBox="0 0 18 18" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.91c1.7-1.57 2.69-3.88 2.69-6.62z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.91-2.26c-.81.54-1.84.86-3.05.86-2.34 0-4.33-1.58-5.04-3.71H.96v2.33A9 9 0 0 0 9 18z"
      />
      <path
        fill="#FBBC05"
        d="M3.96 10.71A5.41 5.41 0 0 1 3.68 9c0-.6.1-1.17.28-1.71V4.96H.96A9 9 0 0 0 0 9c0 1.45.35 2.82.96 4.04l3-2.33z"
      />
      <path
        fill="#EA4335"
        d="M9 3.58c1.32 0 2.51.45 3.44 1.35l2.58-2.58C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.96l3 2.33C4.67 5.16 6.66 3.58 9 3.58z"
      />
    </svg>
  );
}

export function GoogleAccountPill({
  lang,
  showHint = false,
}: {
  lang: LocaleCode;
  showHint?: boolean;
}) {
  const fa = lang === 'fa';
  const [info, setInfo] = useState<AuthStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    if (!hasLiveChat()) return;
    let alive = true;
    void googleAuthStatus().then((result) => {
      if (!alive || !result.ok) return;
      setInfo({
        configured: result.configured,
        signedIn: result.signedIn,
        name: result.name ?? null,
        email: result.email ?? null,
        db: result.db,
      });
    });
    return () => {
      alive = false;
    };
  }, []);

  if (!hasLiveChat() || !info) return null;

  const hint = fa
    ? 'ورود کاملاً اختیاری است؛ با ورود با گوگل تاریخچهٔ گفت‌وگوهایتان روی سرور کلینیک به حسابتان گره می‌خورد و در دستگاه‌های دیگر هم باز می‌شود.'
    : 'Google sign-in is optional: your conversation history is tied to your account on the clinic server and follows you to other devices.';
  const description = fa
    ? 'ورود اختیاری با گوگل برای نگه داشتن تاریخچه در همه دستگاه‌ها'
    : 'Optional Google sign-in to keep history across devices';

  if (info.signedIn) {
    const label = info.name || info.email || (fa ? 'حساب گوگل' : 'Google account');
    return (
      <div
        data-testid="google-account-bar"
        className="flex min-w-0 flex-wrap items-center gap-2"
      >
        <span
          data-testid="google-account-name"
          title={info.email ?? label}
          className="inline-flex min-h-[44px] max-w-[170px] items-center gap-1.5 rounded-xl border border-emerald-300/35 bg-emerald-300/10 px-2.5 text-xs text-emerald-100"
        >
          <GoogleMark />
          <span className="truncate">{label}</span>
        </span>
        <button
          type="button"
          onClick={() => {
            if (busy) return;
            setBusy(true);
            setNote(null);
            void googleLogout().then((result) => {
              if (result.ok) {
                window.location.reload();
                return;
              }
              setBusy(false);
              setNote(accountProblem(result.problem, fa));
            });
          }}
          disabled={busy}
          data-testid="google-signout"
          aria-label={fa ? 'خروج از حساب گوگل' : 'Sign out of your Google account'}
          className="liquid-pill inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs text-slate-100 hover:bg-white/15 disabled:opacity-40"
        >
          {busy ? (
            <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <LogOut aria-hidden="true" className="h-3.5 w-3.5" />
          )}
          <span>{fa ? 'خروج از گوگل' : 'Sign out'}</span>
        </button>
        {showHint && <span className="w-full text-xs leading-relaxed text-slate-300">{hint}</span>}
        {note && (
          <span role="status" data-testid="google-note" className="w-full text-xs text-amber-200">
            {note}
          </span>
        )}
      </div>
    );
  }

  const label = fa ? 'ورود با گوگل' : 'Sign in with Google';
  if (info.configured) {
    const href = googleAccountUrl(typeof window !== 'undefined' ? window.location.href : undefined);
    return (
      <div
        data-testid="google-account-bar"
        className="flex min-w-0 flex-wrap items-center gap-2"
      >
        <a
          href={href || undefined}
          data-testid="google-signin"
          title={description}
          aria-label={description}
          className="liquid-pill inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] px-3 text-xs font-medium text-slate-100 hover:bg-white/15"
        >
          <GoogleMark />
          <span>{label}</span>
        </a>
        {showHint && <span className="w-full text-xs leading-relaxed text-slate-300">{hint}</span>}
      </div>
    );
  }

  return (
    <div
      data-testid="google-account-bar"
      className="flex min-w-0 flex-wrap items-center gap-2"
    >
      <button
        type="button"
        onClick={() =>
          setNote(
            fa
              ? 'ورود با گوگل هنوز روی سرور فعال نشده است؛ گفت‌وگوها در همین حساب بی‌نام و مرورگر می‌مانند.'
              : 'Google sign-in is not switched on yet; conversations stay in this anonymous account and browser.',
          )
        }
        data-testid="google-signin"
        title={description}
        aria-label={description}
        className="liquid-pill inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] px-3 text-xs font-medium text-slate-100 hover:bg-white/15"
      >
        <GoogleMark />
        <span>{label}</span>
      </button>
      {showHint && <span className="w-full text-xs leading-relaxed text-slate-300">{hint}</span>}
      {note && (
        <span role="status" data-testid="google-note" className="w-full text-xs text-amber-200">
          {note}
        </span>
      )}
    </div>
  );
}
