import { useState } from 'react';
import { Check, Eye, EyeOff, KeyRound, Loader2, Phone, RefreshCw, X } from 'lucide-react';
import type { LocaleCode } from '../types/mindsync';
import {
  clinicProblem,
  listClinicRequests,
  readClinicContact,
  updateClinicRequestStatus,
  type ClinicContact,
  type ClinicRequest,
  type ClinicRequestStatus,
} from '../api/clinicClient';

/*
 * The clinic's own booking queue.
 *
 * The clinic enters its API token in memory; the token is not saved to
 * localStorage or bundled into the site. The list never includes names or
 * phone numbers; one contact is opened on demand and hidden again. Status
 * changes are sent to the Worker and reflected in the list.
 */
export function ClinicRequestsPanel({ lang }: { lang: LocaleCode }) {
  const fa = lang === 'fa';
  const [token, setToken] = useState('');
  const [tokenSaved, setTokenSaved] = useState('');
  const [requests, setRequests] = useState<ClinicRequest[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [contactByRef, setContactByRef] = useState<Record<string, ClinicContact>>({});
  const [contactBusy, setContactBusy] = useState<string | null>(null);

  const statusLabel = (status: ClinicRequestStatus) => {
    if (status === 'confirmed') return fa ? 'تأییدشده' : 'Confirmed';
    if (status === 'cancelled') return fa ? 'لغوشده' : 'Cancelled';
    return fa ? 'در انتظار تأیید' : 'Awaiting confirmation';
  };

  const load = async (useToken = tokenSaved) => {
    if (!useToken.trim() || busy) return;
    setBusy(true);
    setNote(null);
    const listed = await listClinicRequests(useToken.trim());
    setBusy(false);
    if (!listed.ok) {
      setNote(clinicProblem(listed.problem, fa));
      return;
    }
    setRequests(listed.requests ?? []);
    setTokenSaved(useToken.trim());
    setToken('');
  };

  const changeStatus = (reference: string, status: ClinicRequestStatus) => {
    if (!tokenSaved || busy) return;
    setBusy(true);
    setNote(null);
    void (async () => {
      const result = await updateClinicRequestStatus(tokenSaved, reference, status);
      setBusy(false);
      if (!result.ok) {
        setNote(clinicProblem(result.problem, fa));
        return;
      }
      const updated = result.request;
      setRequests((prev) =>
        prev.map((request) => (request.reference === reference ? { ...request, ...updated } : request)),
      );
      setNote(fa ? 'وضعیت درخواست ذخیره شد.' : 'Request status saved.');
    })();
  };

  const toggleContact = (reference: string) => {
    if (!tokenSaved) return;
    if (contactByRef[reference]) {
      setContactByRef((prev) => {
        const next = { ...prev };
        delete next[reference];
        return next;
      });
      return;
    }
    if (contactBusy) return;
    setContactBusy(reference);
    setNote(null);
    void (async () => {
      const result = await readClinicContact(tokenSaved, reference);
      setContactBusy(null);
      if (!result.ok) {
        setNote(clinicProblem(result.problem, fa));
        return;
      }
      setContactByRef((prev) => ({ ...prev, [reference]: result }));
    })();
  };

  return (
    <section data-testid="clinic-requests-panel" className="mx-auto max-w-5xl space-y-4">
      <header className="spatial-glass space-y-2 rounded-3xl p-5 sm:p-6">
        <p className="text-xs font-medium text-sky-200">
          {fa ? 'درگاه کلینیک بینش نوین' : 'Binesh Novin clinic portal'}
        </p>
        <h1 className="font-display text-2xl font-semibold text-slate-50 sm:text-3xl">
          {fa ? 'درخواست‌های نوبت' : 'Booking requests'}
        </h1>
        <p className="max-w-3xl text-xs leading-relaxed text-slate-400">
          {fa
            ? 'توکن کلینیک فقط در همین صفحه و در حافظهٔ موقت نگه داشته می‌شود و در مرورگر ذخیره یا در بستهٔ سایت قرار داده نمی‌شود. فهرست هیچ نام یا شماره‌ای ندارد؛ تماس هر درخواست را جداگانه باز می‌کنید.'
            : 'The clinic token stays only in this page’s memory (never localStorage or the bundle). The list contains no names or numbers; open one request’s contact separately.'}
        </p>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void load(token.trim() ? token : tokenSaved);
          }}
          className="flex flex-wrap items-end gap-2 pt-2"
        >
          <div className="min-w-[220px] flex-1">
            <label htmlFor="clinic-token" className="block text-[11px] text-slate-300">
              {fa ? 'توکن API کلینیک' : 'Clinic API token'}
            </label>
            <input
              id="clinic-token"
              data-testid="clinic-token"
              type="password"
              autoComplete="off"
              value={token}
              onChange={(event) => setToken(event.target.value)}
              placeholder={tokenSaved ? (fa ? 'توکن در حافظه ثبت شده؛ برای تازه‌سازی خالی بگذارید' : 'Token in memory; refresh without retyping') : '••••••••••••'}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-white/5 px-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-300/60 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={busy || (!token.trim() && !tokenSaved)}
            data-testid="clinic-load"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-sky-200 px-4 text-xs font-semibold text-slate-950 hover:bg-sky-100 disabled:opacity-40"
          >
            {busy ? (
              <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />
            ) : tokenSaved ? (
              <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
            ) : (
              <KeyRound aria-hidden="true" className="h-3.5 w-3.5" />
            )}
            <span>{tokenSaved ? (fa ? 'تازه‌سازی فهرست' : 'Refresh list') : fa ? 'ورود' : 'Load'}</span>
          </button>
          {tokenSaved && (
            <button
              type="button"
              onClick={() => {
                setTokenSaved('');
                setRequests([]);
                setContactByRef({});
                setNote(null);
              }}
              className="liquid-pill inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-slate-200 hover:bg-white/15"
            >
              <X aria-hidden="true" className="h-3.5 w-3.5" />
              <span>{fa ? 'خروج از حافظه' : 'Clear token'}</span>
            </button>
          )}
        </form>
        {note && (
          <p role="status" data-testid="clinic-note" className="text-xs text-amber-200">
            {note}
          </p>
        )}
      </header>

      {tokenSaved && (
        <div className="space-y-3">
          {requests.length === 0 ? (
            <p data-testid="clinic-empty" className="spatial-glass rounded-3xl p-5 text-xs text-slate-300">
              {fa ? 'هنوز درخواستی ثبت نشده است.' : 'No booking request yet.'}
            </p>
          ) : (
            <ul className="space-y-3">
              {requests.map((request) => {
                const contact = contactByRef[request.reference];
                return (
                  <li
                    key={request.reference}
                    data-testid="clinic-request"
                    className="spatial-glass space-y-2 rounded-3xl p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-slate-50">
                          {request.reference} · {request.therapistNameFa}
                        </p>
                        <p className="text-xs text-slate-400">
                          {request.date} · {request.window} ·{' '}
                          {request.mode === 'online' ? (fa ? 'آنلاین' : 'Online') : fa ? 'حضوری' : 'In person'}
                        </p>
                      </div>
                      <span
                        data-testid="clinic-status"
                        className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                          request.status === 'confirmed'
                            ? 'bg-emerald-300/20 text-emerald-100'
                            : request.status === 'cancelled'
                              ? 'bg-rose-300/20 text-rose-100'
                              : 'bg-amber-300/15 text-amber-100'
                        }`}
                      >
                        {statusLabel(request.status)}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {request.status !== 'confirmed' && (
                        <button
                          type="button"
                          onClick={() => changeStatus(request.reference, 'confirmed')}
                          disabled={busy}
                          data-testid="clinic-confirm"
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-300/20 px-3 text-xs font-semibold text-emerald-100 hover:bg-emerald-300/30 disabled:opacity-40"
                        >
                          <Check aria-hidden="true" className="h-3.5 w-3.5" />
                          <span>{fa ? 'تأیید درخواست' : 'Confirm request'}</span>
                        </button>
                      )}
                      {request.status !== 'cancelled' && (
                        <button
                          type="button"
                          onClick={() => changeStatus(request.reference, 'cancelled')}
                          disabled={busy}
                          data-testid="clinic-cancel"
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-rose-300/20 px-3 text-xs font-semibold text-rose-100 hover:bg-rose-300/30 disabled:opacity-40"
                        >
                          <X aria-hidden="true" className="h-3.5 w-3.5" />
                          <span>{fa ? 'لغو درخواست' : 'Cancel request'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => toggleContact(request.reference)}
                        disabled={contactBusy === request.reference}
                        data-testid="clinic-contact-toggle"
                        className="liquid-pill inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-slate-200 hover:bg-white/15 disabled:opacity-40"
                      >
                        {contactBusy === request.reference ? (
                          <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />
                        ) : contact ? (
                          <EyeOff aria-hidden="true" className="h-3.5 w-3.5" />
                        ) : (
                          <Eye aria-hidden="true" className="h-3.5 w-3.5" />
                        )}
                        <span>{contact ? (fa ? 'پنهان کردن تماس' : 'Hide contact') : fa ? 'نمایش تماس' : 'Show contact'}</span>
                      </button>
                    </div>
                    {contact && (
                      <div
                        data-testid="clinic-contact"
                        className="flex flex-wrap items-center gap-3 rounded-2xl border border-sky-300/25 bg-sky-300/[0.05] p-3 text-xs text-slate-200"
                      >
                        <Phone aria-hidden="true" className="h-3.5 w-3.5 text-sky-300" />
                        <span>{contact.fullName}</span>
                        <a dir="ltr" href={`tel:${contact.mobile}`} className="font-mono text-sky-200 underline">
                          {contact.mobile}
                        </a>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
