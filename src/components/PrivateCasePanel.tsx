import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Check, Download, KeyRound, Link2, Loader2, LogIn, LogOut, ShieldCheck, Trash2 } from 'lucide-react';
import {
  accountProblem,
  correctCaseRecord,
  createShare,
  deleteAccount,
  deleteCaseRecord,
  ensureAnonymousSession,
  exportAccountData,
  generateCaseSummary,
  googleAccountUrl,
  listShares,
  listTherapistCases,
  loadCaseRecord,
  loadProfile,
  revokeShare,
  saveProfile,
  therapistLogin,
  therapistLogout,
  type CaseRecordView,
  type ShareRow,
  type TherapistCaseEntry,
} from '../api/accountClient';
import { THERAPIST_LIST } from '../data/therapists';
import type { LocaleCode } from '../types/mindsync';
import { buildCaseExportHtml, caseExportFilename } from '../utils/caseExport';

/*
 * The visitor's private case file and the secure sharing workflow.
 *
 * Everything here is anonymous by default: the Worker's HttpOnly session owns
 * the record. A share is never automatic. The visitor chooses one colleague,
 * sees the exact summary that will be shared, ticks explicit consent, and can
 * revoke it again. A therapist signs in with their own access code and sees
 * only the records assigned to them.
 */

const PROFILE_FIELDS = [
  { key: 'nickname', fa: 'نام دلخواه', en: 'Display name', max: 60 },
  { key: 'age_range', fa: 'بازهٔ سنی', en: 'Age range', max: 20 },
  { key: 'gender', fa: 'جنسیت', en: 'Gender', max: 30 },
  { key: 'marital_status', fa: 'وضعیت تأهل', en: 'Marital status', max: 40 },
  { key: 'education', fa: 'تحصیلات', en: 'Education', max: 80 },
  { key: 'occupation', fa: 'شغل', en: 'Occupation', max: 100 },
  { key: 'family', fa: 'وضعیت خانوادگی', en: 'Family', max: 300, multiline: true },
  { key: 'reason', fa: 'دلیل مراجعه', en: 'Reason for coming', max: 500, multiline: true },
  { key: 'goals', fa: 'هدف‌های من', en: 'My goals', max: 500, multiline: true },
  {
    key: 'previous_treatment',
    fa: 'درمان‌های قبلی',
    en: 'Previous treatment',
    max: 500,
    multiline: true,
  },
  { key: 'medication', fa: 'داروهای مصرفی', en: 'Medication', max: 500, multiline: true },
  { key: 'communication', fa: 'شیوهٔ گفت‌وگوی ترجیحی', en: 'Preferred communication', max: 100 },
] as const;

type ProfileKey = (typeof PROFILE_FIELDS)[number]['key'];

const EMPTY_PROFILE: Record<ProfileKey, string> = {
  nickname: '',
  age_range: '',
  gender: '',
  marital_status: '',
  education: '',
  occupation: '',
  family: '',
  reason: '',
  goals: '',
  previous_treatment: '',
  medication: '',
  communication: '',
};

function profileFromServer(value: Record<string, string> | null): Record<ProfileKey, string> {
  const next = { ...EMPTY_PROFILE };
  if (!value) return next;
  for (const field of PROFILE_FIELDS) {
    const raw = value[field.key];
    if (typeof raw === 'string') next[field.key] = raw;
  }
  return next;
}

function therapistName(id: string, fallback?: string): string {
  return THERAPIST_LIST.find((entry) => entry.id === id)?.nameFa ?? fallback ?? id;
}

function digits(value: number, fa: boolean): string {
  return fa ? value.toLocaleString('fa-IR') : String(value);
}

function when(stamp: number, fa: boolean): string {
  try {
    return new Date(stamp).toLocaleString(fa ? 'fa-IR' : [], {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return '';
  }
}

export function PrivateCasePanel({ lang }: { lang: LocaleCode }) {
  const fa = lang === 'fa';
  const [record, setRecord] = useState<CaseRecordView | null>(null);
  const [versions, setVersions] = useState<number[]>([]);
  const [shares, setShares] = useState<ShareRow[]>([]);
  const [profile, setProfile] = useState<Record<ProfileKey, string>>({ ...EMPTY_PROFILE });
  const [busy, setBusy] = useState(false);
  const [profileBusy, setProfileBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [profileNote, setProfileNote] = useState<string | null>(null);
  const [correction, setCorrection] = useState('');
  const [therapistId, setTherapistId] = useState('');
  const [includeMessages, setIncludeMessages] = useState(false);
  const [consent, setConsent] = useState(false);
  const [guardianConsent, setGuardianConsent] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [portalOpen, setPortalOpen] = useState(false);
  const [code, setCode] = useState('');
  const [therapistNameSignedIn, setTherapistNameSignedIn] = useState<string | null>(null);
  const [therapistCases, setTherapistCases] = useState<TherapistCaseEntry[]>([]);
  const [portalBusy, setPortalBusy] = useState(false);
  const [portalNote, setPortalNote] = useState<string | null>(null);
  const [accountBusy, setAccountBusy] = useState(false);
  const [accountNote, setAccountNote] = useState<string | null>(null);
  const [confirmAccountDelete, setConfirmAccountDelete] = useState(false);
  const guardianNeeded = Boolean(
    record?.userReported.some((statement) => statement.room === 'child-adolescent'),
  );

  const reload = async () => {
    const session = await ensureAnonymousSession();
    if (!session.ok) {
      setNote(accountProblem(session.problem, fa));
    }
    const [loaded, listed, loadedProfile] = await Promise.all([
      loadCaseRecord(),
      listShares(),
      loadProfile(),
    ]);
    if (loaded.ok) {
      setRecord(loaded.record);
      setVersions((loaded.versions ?? []).map((entry) => entry.version));
      setCorrection(loaded.record?.corrections ?? '');
    } else {
      setNote(accountProblem(loaded.problem, fa));
    }
    if (listed.ok) {
      setShares(listed.shares ?? []);
    } else {
      setNote(accountProblem(listed.problem, fa));
    }
    if (loadedProfile.ok) {
      setProfile(profileFromServer(loadedProfile.profile));
    } else {
      setProfileNote(accountProblem(loadedProfile.problem, fa));
    }
  };

  useEffect(() => {
    void reload();
    // The Worker owns the record; this screen reads it once when it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const saveMyProfile = () => {
    if (profileBusy) return;
    setProfileBusy(true);
    setProfileNote(null);
    void (async () => {
      const result = await saveProfile({ ...profile });
      setProfileBusy(false);
      if (!result.ok) {
        setProfileNote(accountProblem(result.problem, fa));
        return;
      }
      setProfileNote(fa ? 'اطلاعات شما ذخیره شد.' : 'Your information was saved.');
    })();
  };

  const updateProfile = (key: ProfileKey, value: string) => {
    setProfile((prev) => {
      const next = { ...prev };
      next[key] = value;
      return next;
    });
  };

  const makeSummary = () => {
    if (busy) return;
    setBusy(true);
    setNote(null);
    void (async () => {
      const generated = await generateCaseSummary();
      setBusy(false);
      if (!generated.ok) {
        setNote(accountProblem(generated.problem, fa));
        return;
      }
      await reload();
    })();
  };

  const saveCorrection = () => {
    if (!record?.id || busy) return;
    setBusy(true);
    setNote(null);
    void (async () => {
      const result = await correctCaseRecord(record.id, correction);
      setBusy(false);
      if (!result.ok) {
        setNote(accountProblem(result.problem, fa));
        return;
      }
      await reload();
      setNote(fa ? 'اصلاح شما ذخیره شد.' : 'Your correction was saved.');
    })();
  };

  const exportCaseFile = () => {
    if (!record) return;
    try {
      const html = buildCaseExportHtml(record, fa ? 'fa' : 'en');
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = caseExportFilename(record);
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      setNote(
        fa
          ? 'فایل قابل چاپ خلاصه ساخته شد؛ برای PDF می‌توانید آن را در مرورگر چاپ کنید.'
          : 'Printable summary created; open it in a browser to save as PDF.',
      );
    } catch {
      setNote(fa ? 'ساخت فایل خلاصه ممکن نشد.' : 'The summary file could not be created.');
    }
  };

  const removeCase = () => {
    if (busy) return;
    setBusy(true);
    setNote(null);
    void (async () => {
      const result = await deleteCaseRecord();
      setBusy(false);
      if (!result.ok) {
        setNote(accountProblem(result.problem, fa));
        return;
      }
      setRecord(null);
      setVersions([]);
      setShares([]);
      setCorrection('');
      setTherapistId('');
      setIncludeMessages(false);
      setConsent(false);
      setGuardianConsent(false);
      setConfirmDelete(false);
      setNote(fa ? 'کل پروندهٔ خصوصی شما حذف شد.' : 'Your whole private case file was deleted.');
    })();
  };

  const share = () => {
    if (
      !record?.id ||
      !therapistId ||
      !consent ||
      (guardianNeeded && !guardianConsent) ||
      busy
    ) {
      return;
    }
    setBusy(true);
    setNote(null);
    void (async () => {
      const created = await createShare({
        therapistId,
        summaryId: record.id,
        includeMessages,
        guardianConsent: guardianNeeded ? guardianConsent : undefined,
        consent: true,
      });
      setBusy(false);
      if (!created.ok) {
        setNote(accountProblem(created.problem, fa));
        return;
      }
      setTherapistId('');
      setIncludeMessages(false);
      setConsent(false);
      setGuardianConsent(false);
      await reload();
      setNote(
        fa
          ? 'خلاصهٔ انتخاب‌شده با این درمانگر به اشتراک گذاشته شد.'
          : 'The chosen summary was shared with this therapist.',
      );
    })();
  };

  const revoke = (id: string) => {
    if (busy) return;
    setBusy(true);
    setNote(null);
    void (async () => {
      const result = await revokeShare(id);
      setBusy(false);
      if (!result.ok) {
        setNote(accountProblem(result.problem, fa));
        return;
      }
      await reload();
      setNote(fa ? 'دسترسی این درمانگر لغو شد.' : 'That therapist’s access was revoked.');
    })();
  };

  const signIn = (event: FormEvent) => {
    event.preventDefault();
    if (portalBusy || !code.trim()) return;
    setPortalBusy(true);
    setPortalNote(null);
    void (async () => {
      const signed = await therapistLogin(code.trim());
      if (!signed.ok) {
        setPortalBusy(false);
        setPortalNote(accountProblem(signed.problem, fa));
        return;
      }
      setTherapistNameSignedIn(signed.name);
      setCode('');
      const cases = await listTherapistCases();
      setPortalBusy(false);
      if (!cases.ok) {
        setPortalNote(accountProblem(cases.problem, fa));
        return;
      }
      setTherapistCases(cases.cases ?? []);
    })();
  };

  const signOut = () => {
    if (portalBusy) return;
    setPortalBusy(true);
    setPortalNote(null);
    void (async () => {
      await therapistLogout();
      setPortalBusy(false);
      setTherapistNameSignedIn(null);
      setTherapistCases([]);
    })();
  };

  const downloadAccountData = () => {
    if (accountBusy) return;
    setAccountBusy(true);
    setAccountNote(null);
    void (async () => {
      const exported = await exportAccountData();
      setAccountBusy(false);
      if (!exported.ok) {
        setAccountNote(accountProblem(exported.problem, fa));
        return;
      }
      try {
        const blob = new Blob([JSON.stringify(exported, null, 2)], {
          type: 'application/json;charset=utf-8',
        });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = `ravanplus-my-data-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        URL.revokeObjectURL(url);
        setAccountNote(fa ? 'پروندهٔ داده‌های شما دانلود شد.' : 'Your data export was downloaded.');
      } catch {
        setAccountNote(fa ? 'ساخت فایل خروجی ممکن نشد.' : 'The export file could not be created.');
      }
    })();
  };

  const removeAccount = () => {
    if (accountBusy) return;
    setAccountBusy(true);
    setAccountNote(null);
    void (async () => {
      const result = await deleteAccount();
      setAccountBusy(false);
      if (!result.ok) {
        setAccountNote(accountProblem(result.problem, fa));
        return;
      }
      setRecord(null);
      setVersions([]);
      setShares([]);
      setCorrection('');
      setTherapistId('');
      setIncludeMessages(false);
      setConsent(false);
      setGuardianConsent(false);
      setConfirmDelete(false);
      setConfirmAccountDelete(false);
      setProfile({ ...EMPTY_PROFILE });
      setTherapistNameSignedIn(null);
      setTherapistCases([]);
      setAccountNote(fa ? 'حساب بی‌نام و همهٔ داده‌های آن حذف شد.' : 'Your anonymous account and all its data were deleted.');
    })();
  };

  return (
    <section className="spatial-glass space-y-4 rounded-3xl p-4" data-testid="private-case-panel">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-50">
            {fa ? 'پروندهٔ خصوصی من' : 'My private case file'}
          </h2>
          <p className="text-[11px] text-slate-400">
            {fa
              ? 'نوشته‌های خودتان عیناً نقل می‌شوند و تفسیر هوش مصنوعی جدا و برچسب‌دار است؛ این تشخیص نیست.'
              : 'Your own words are quoted exactly and the AI interpretation is separate and labelled; this is not a diagnosis.'}
          </p>
        </div>
        <button
          type="button"
          onClick={makeSummary}
          disabled={busy}
          data-testid="case-make-summary"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-sky-200 px-3 text-xs font-semibold text-slate-950 hover:bg-sky-100 disabled:opacity-40"
        >
          {busy ? <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" /> : null}
          <span>
            {fa ? 'ساختن خلاصهٔ تازه' : 'Make a new summary'}
          </span>
        </button>
      </div>

      {note && (
        <p role="status" data-testid="case-note" className="text-xs text-amber-200">
          {note}
        </p>
      )}

      <section
        data-testid="profile-panel"
        className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3"
      >
        <div className="space-y-1">
          <h3 className="text-xs font-semibold text-slate-100">
            {fa ? 'اطلاعات شخصی من' : 'My profile'}
          </h3>
          <p className="text-[11px] leading-relaxed text-slate-400">
            {fa
              ? 'همهٔ خانه‌ها اختیاری‌اند و فقط در حساب بی‌نام شما روی سرور کلینیک ذخیره می‌شوند. هر زمان می‌توانید آن‌ها را ویرایش یا با خالی گذاشتن خانه پاک کنید. این اطلاعات خودکار با درمانگر به اشتراک گذاشته نمی‌شود.'
              : 'Every field is optional and is stored only in your anonymous account on the clinic server. You can edit or clear any field at any time. This information is not shared with a therapist automatically.'}
          </p>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {PROFILE_FIELDS.map((field) => {
            const multiline = 'multiline' in field && field.multiline;
            const label = fa ? field.fa : field.en;
            const id = `profile-${field.key}`;
            return (
              <div key={field.key} className={multiline ? 'sm:col-span-2' : ''}>
                <label htmlFor={id} className="block text-[11px] text-slate-300">
                  {label}
                </label>
                {multiline ? (
                  <textarea
                    id={id}
                    data-testid={id}
                    rows={2}
                    maxLength={field.max}
                    value={profile[field.key]}
                    onChange={(event) => updateProfile(field.key, event.target.value)}
                    className="mt-1 min-h-[44px] w-full resize-none rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs leading-relaxed text-slate-100 placeholder:text-slate-400 focus:border-sky-300/60 focus:outline-none disabled:opacity-50"
                  />
                ) : (
                  <input
                    id={id}
                    data-testid={id}
                    type="text"
                    maxLength={field.max}
                    value={profile[field.key]}
                    onChange={(event) => updateProfile(field.key, event.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-white/15 bg-white/5 px-3 text-xs text-slate-100 placeholder:text-slate-400 focus:border-sky-300/60 focus:outline-none disabled:opacity-50"
                  />
                )}
              </div>
            );
          })}
        </div>
        {profileNote && (
          <p role="status" data-testid="profile-note" className="text-xs text-amber-200">
            {profileNote}
          </p>
        )}
        <button
          type="button"
          onClick={saveMyProfile}
          disabled={profileBusy}
          data-testid="profile-save"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-sky-200 px-3 text-xs font-semibold text-slate-950 hover:bg-sky-100 disabled:opacity-40"
        >
          {profileBusy ? <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" /> : null}
          <span>{fa ? 'ذخیرهٔ اطلاعات' : 'Save profile'}</span>
        </button>
      </section>

      {!record ? (
        <p className="text-xs text-slate-300" data-testid="case-empty">
          {fa ? 'هنوز خلاصه‌ای ساخته نشده است.' : 'No summary has been made yet.'}
        </p>
      ) : (
        <>
          <p className="text-[11px] text-slate-400" data-testid="case-version">
            {fa
              ? `نسخهٔ ${digits(record.version, fa)}`
              : `Version ${digits(record.version, fa)}`}
            {versions.length > 1
              ? fa
                ? ` · ${digits(versions.length, fa)} نسخه نگه داشته شده`
                : ` · ${digits(versions.length, fa)} versions kept`
              : ''}
          </p>

          <div className="space-y-1" data-testid="case-share-preview">
            <p className="text-xs font-semibold text-slate-100">
              {fa ? 'نوشته‌های خودتان' : 'Your own words'}
            </p>
            {record.userReported.map((statement) => (
              <p
                key={statement.messageId}
                data-testid="case-user-statement"
                className="rounded-xl bg-white/[0.04] px-2.5 py-1.5 text-xs text-slate-200"
              >
                {statement.text}
              </p>
            ))}
          </div>

          <div className="space-y-1">
            <p className="text-xs font-semibold text-slate-100">
              {fa ? 'تفسیر هوش مصنوعی' : 'AI interpretation'}
            </p>
            <p
              data-testid="case-ai-interpretation"
              className="rounded-xl border border-sky-300/25 bg-sky-300/[0.05] px-2.5 py-1.5 text-xs text-slate-200"
            >
              {record.aiInterpretation.text}
            </p>
            {record.aiInterpretation.generatedBy && (
              <p className="text-[11px] text-slate-400">
                {fa ? 'تولیدشده با ' : 'Generated by '}
                {record.aiInterpretation.generatedBy}
              </p>
            )}
          </div>

          <div className="space-y-1">
            <p className="text-xs font-semibold text-slate-100">
              {fa ? 'اصلاح شما' : 'Your correction'}
            </p>
            {record.corrections && (
              <p data-testid="case-saved-correction" className="text-[11px] text-emerald-200">
                {fa ? 'اصلاح ذخیره‌شده: ' : 'Saved correction: '}
                {record.corrections}
              </p>
            )}
            <label htmlFor="case-correction" className="sr-only">
              {fa ? 'اصلاح نوشته‌های خلاصه' : 'Correct the summary text'}
            </label>
            <textarea
              id="case-correction"
              data-testid="case-correction"
              rows={2}
              maxLength={1000}
              value={correction}
              onChange={(event) => setCorrection(event.target.value)}
              placeholder={
                fa
                  ? 'اگر بخشی از این خلاصه درست نیست، همین‌جا بنویسید…'
                  : 'If part of this summary is not right, write it here…'
              }
              className="min-h-[44px] w-full resize-none rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-xs leading-relaxed text-slate-100 placeholder:text-slate-400 focus:border-sky-300/60 focus:outline-none disabled:opacity-50"
            />
            <button
              type="button"
              onClick={saveCorrection}
              disabled={busy || !record.id}
              data-testid="case-save-correction"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-300/20 px-3 text-xs font-semibold text-emerald-100 hover:bg-emerald-300/30 disabled:opacity-40"
            >
              <Check aria-hidden="true" className="h-3.5 w-3.5" />
              <span>{fa ? 'ذخیرهٔ اصلاح' : 'Save correction'}</span>
            </button>
            <button
              type="button"
              onClick={exportCaseFile}
              data-testid="case-export"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-sky-200/15 px-3 text-xs font-semibold text-sky-100 hover:bg-sky-200/25"
            >
              <Download aria-hidden="true" className="h-3.5 w-3.5" />
              <span>{fa ? 'خروجی قابل چاپ (HTML/PDF)' : 'Printable export (HTML/PDF)'}</span>
            </button>
          </div>

          <div className="space-y-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3">
            <h3 className="text-xs font-semibold text-slate-100">
              {fa ? 'اشتراک‌گذاری با درمانگر' : 'Share with a therapist'}
            </h3>
            <p className="text-[11px] text-slate-400">
              {fa
                ? 'فقط خلاصهٔ همین نسخه (نوشته‌های شما و تفسیر هوش مصنوعی) با درمانگر انتخاب‌شده به اشتراک گذاشته می‌شود. بدون اجازهٔ شما هیچ‌چیز به اشتراک گذاشته نمی‌شود.'
                : 'Only this version’s summary (your words and the AI interpretation) is shared with the chosen therapist. Nothing is shared without your consent.'}
            </p>
            <label htmlFor="case-therapist" className="block text-[11px] text-slate-300">
              {fa ? 'درمانگر' : 'Therapist'}
            </label>
            <select
              id="case-therapist"
              data-testid="case-therapist"
              value={therapistId}
              onChange={(event) => setTherapistId(event.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-white/15 bg-slate-900 px-3 text-xs text-slate-100 focus:border-sky-300/60 focus:outline-none"
            >
              <option value="">{fa ? 'یک درمانگر انتخاب کنید' : 'Choose a therapist'}</option>
              {THERAPIST_LIST.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.nameFa}
                </option>
              ))}
            </select>

            <label className="flex min-h-[44px] items-start gap-2 text-[11px] text-slate-300">
              <input
                type="checkbox"
                data-testid="case-include-messages"
                checked={includeMessages}
                onChange={(event) => setIncludeMessages(event.target.checked)}
                className="mt-0.5 h-4 w-4 accent-sky-300"
              />
              <span>
                {fa
                  ? 'پیام‌های گفت‌وگوهایی که این خلاصه از آن‌ها ساخته شده هم به اشتراک گذاشته شود (تا ۶۰ پیام، تا زمان ساختن خلاصه).'
                  : 'Also share the messages of the conversations this summary was made from (up to 60 messages, up to when the summary was made).'}
              </span>
            </label>

            <label className="flex min-h-[44px] items-start gap-2 text-[11px] text-slate-300">
              <input
                type="checkbox"
                data-testid="case-consent"
                checked={consent}
                onChange={(event) => setConsent(event.target.checked)}
                className="mt-0.5 h-4 w-4 accent-sky-300"
              />
              <span>
                {fa
                  ? `رضایت می‌دهم که خلاصهٔ نسخهٔ ${digits(record.version, fa)} با این درمانگر به اشتراک گذاشته شود و می‌توانم بعداً دسترسی او را لغو کنم.`
                  : `I consent to sharing version ${digits(record.version, fa)}’s summary with this therapist; I can revoke their access later.`}
              </span>
            </label>

            {guardianNeeded && (
              <label className="flex min-h-[44px] items-start gap-2 rounded-xl border border-amber-300/30 bg-amber-300/10 p-2.5 text-[11px] text-amber-100">
                <input
                  type="checkbox"
                  data-testid="case-guardian-consent"
                  checked={guardianConsent}
                  onChange={(event) => setGuardianConsent(event.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-amber-300"
                />
                <span>
                  {fa
                    ? 'این خلاصه از اتاق کودک و نوجوان است؛ رضایت سرپرست قانونی برای به اشتراک گذاشتن آن گرفته شده است.'
                    : 'This summary comes from the child and adolescent room; the legal guardian has consented to sharing it.'}
                </span>
              </label>
            )}

            <button
              type="button"
              onClick={share}
              disabled={
                busy || !therapistId || !consent || (guardianNeeded && !guardianConsent) || !record.id
              }
              data-testid="case-share-button"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-sky-200 px-3 text-xs font-semibold text-slate-950 hover:bg-sky-100 disabled:opacity-40"
            >
              <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5" />
              <span>{fa ? 'اشتراک‌گذاری با رضایت' : 'Share with consent'}</span>
            </button>
          </div>

          <div className="space-y-2" data-testid="case-shares">
            <h3 className="text-xs font-semibold text-slate-100">
              {fa ? 'دسترسی‌های داده‌شده' : 'Access granted'}
            </h3>
            {shares.length === 0 ? (
              <p className="text-[11px] text-slate-400">
                {fa ? 'هنوز با درمانگری به اشتراک گذاشته نشده است.' : 'Not shared with a therapist yet.'}
              </p>
            ) : (
              <ul className="space-y-1.5">
                {shares.map((entry) => {
                  const active = !entry.revoked_at;
                  return (
                    <li
                      key={entry.id}
                      data-testid="case-share"
                      className="rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-2 text-[11px] text-slate-300"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-slate-100">
                          {therapistName(entry.therapist_id, entry.therapist_name)}
                        </span>
                        <span className={active ? 'text-emerald-200' : 'text-rose-200'}>
                          {active
                            ? fa
                              ? 'فعال'
                              : 'Active'
                            : fa
                              ? 'لغوشده'
                              : 'Revoked'}
                        </span>
                      </div>
                      <p className="mt-1">
                        {fa
                          ? `خلاصه از ${when(entry.granted_at, fa)}`
                          : `Summary shared on ${when(entry.granted_at, fa)}`}
                        {Number(entry.include_messages) === 1
                          ? fa
                            ? ' · همراه با پیام‌های گفت‌وگو'
                            : ' · with conversation messages'
                          : ''}
                      </p>
                      {active && (
                        <button
                          type="button"
                          onClick={() => revoke(entry.id)}
                          disabled={busy}
                          data-testid="case-revoke"
                          className="mt-1.5 inline-flex min-h-[36px] items-center rounded-lg bg-rose-300/20 px-2.5 text-[11px] font-semibold text-rose-100 hover:bg-rose-300/30 disabled:opacity-40"
                        >
                          {fa ? 'لغو دسترسی' : 'Revoke access'}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="space-y-2 border-t border-white/10 pt-3">
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              disabled={busy}
              data-testid="case-delete"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-rose-300/20 px-3 text-xs font-semibold text-rose-100 hover:bg-rose-300/30 disabled:opacity-40"
            >
              <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
              <span>{fa ? 'حذف کل پروندهٔ خصوصی' : 'Delete my whole case file'}</span>
            </button>
            {confirmDelete && (
              <div
                role="dialog"
                aria-label={fa ? 'حذف کل پروندهٔ خصوصی' : 'Delete the whole case file'}
                data-testid="case-delete-confirm"
                className="space-y-2 rounded-2xl border border-rose-300/35 bg-rose-400/10 p-3"
              >
                <p className="text-[11px] text-rose-50">
                  {fa
                    ? 'همهٔ نسخه‌های خلاصه و همهٔ دسترسی‌های داده‌شده حذف می‌شوند. گفت‌وگوها جدا می‌مانند و این کار برگشت‌پذیر نیست.'
                    : 'Every summary version and every access granted will be deleted. Conversations stay separate, and this cannot be undone.'}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={removeCase}
                    disabled={busy}
                    data-testid="case-delete-confirm-button"
                    className="min-h-[40px] rounded-xl bg-rose-200 px-3 text-xs font-semibold text-slate-950 hover:bg-white disabled:opacity-40"
                  >
                    {fa ? 'بله، حذف شود' : 'Yes, delete it'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="liquid-pill min-h-[40px] rounded-xl px-3 text-xs text-slate-100 hover:bg-white/15"
                  >
                    {fa ? 'انصراف' : 'Cancel'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {googleAccountUrl() && (
        <a
          href={googleAccountUrl()}
          data-testid="case-google-link"
          className="inline-flex min-h-[40px] items-center gap-1.5 text-xs text-sky-200 hover:underline"
        >
          <Link2 aria-hidden="true" className="h-3.5 w-3.5" />
          <span>{fa ? 'اتصال اختیاری حساب گوگل' : 'Optional Google account link'}</span>
        </a>
      )}

      <div className="space-y-2 border-t border-white/10 pt-3" data-testid="account-data-panel">
        <h3 className="text-xs font-semibold text-slate-100">
          {fa ? 'داده‌های من' : 'My data'}
        </h3>
        <p className="text-[11px] leading-relaxed text-slate-400">
          {fa
            ? 'همهٔ داده‌های حساب بی‌نام خود را یک‌جا دانلود کنید یا کل حساب و گفت‌وگوها و پرونده را حذف کنید. '
            : 'Download every record of your anonymous account, or delete the whole account and its conversations and case file. '}
          <a href="#/trust" className="text-sky-200 underline hover:text-sky-100">
            {fa ? 'اعتماد و حریم خصوصی' : 'Trust & privacy'}
          </a>
        </p>
        {accountNote && (
          <p role="status" data-testid="account-note" className="text-xs text-amber-200">
            {accountNote}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={downloadAccountData}
            disabled={accountBusy}
            data-testid="account-export"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-sky-200/15 px-3 text-xs font-semibold text-sky-100 hover:bg-sky-200/25 disabled:opacity-40"
          >
            {accountBusy ? (
              <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download aria-hidden="true" className="h-3.5 w-3.5" />
            )}
            <span>{fa ? 'دانلود داده‌های من (JSON)' : 'Download my data (JSON)'}</span>
          </button>
          <button
            type="button"
            onClick={() => setConfirmAccountDelete(true)}
            disabled={accountBusy}
            data-testid="account-delete"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-rose-300/20 px-3 text-xs font-semibold text-rose-100 hover:bg-rose-300/30 disabled:opacity-40"
          >
            <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
            <span>{fa ? 'حذف کل حساب بی‌نام' : 'Delete my anonymous account'}</span>
          </button>
        </div>
        {confirmAccountDelete && (
          <div
            role="dialog"
            aria-label={fa ? 'حذف کل حساب بی‌نام' : 'Delete the anonymous account'}
            data-testid="account-delete-confirm"
            className="space-y-2 rounded-2xl border border-rose-300/35 bg-rose-400/10 p-3"
          >
            <p className="text-[11px] text-rose-50">
              {fa
                ? 'همهٔ گفت‌وگوها، پیام‌ها، پروفایل، پرونده‌ها و دسترسی‌های درمانگران این حساب حذف می‌شوند و این کار برگشت‌پذیر نیست.'
                : 'Every conversation, message, profile, case record and therapist share of this account will be deleted. This cannot be undone.'}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={removeAccount}
                disabled={accountBusy}
                data-testid="account-delete-confirm-button"
                className="min-h-[40px] rounded-xl bg-rose-200 px-3 text-xs font-semibold text-slate-950 hover:bg-white disabled:opacity-40"
              >
                {fa ? 'بله، حساب حذف شود' : 'Yes, delete it'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmAccountDelete(false)}
                className="liquid-pill min-h-[40px] rounded-xl px-3 text-xs text-slate-100 hover:bg-white/15"
              >
                {fa ? 'انصراف' : 'Cancel'}
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="space-y-2 border-t border-white/10 pt-3">
        <button
          type="button"
          onClick={() => setPortalOpen((open) => !open)}
          data-testid="therapist-portal-toggle"
          aria-expanded={portalOpen}
          className="liquid-pill inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-slate-200 hover:bg-white/15"
        >
          <KeyRound aria-hidden="true" className="h-3.5 w-3.5 text-sky-300" />
          <span>{fa ? 'ورود درمانگر' : 'Therapist sign in'}</span>
        </button>
        {portalOpen && (
          <div className="space-y-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3" data-testid="therapist-portal">
            <p className="text-[11px] text-slate-400">
              {fa
                ? 'ورود با کد دسترسی خودِ درمانگر؛ فقط پرونده‌هایی که با رضایت او به اشتراک گذاشته شده‌اند دیده می‌شوند.'
                : 'Sign in with the therapist’s own access code; only records shared with their consent are shown.'}
            </p>
            {portalNote && (
              <p role="status" data-testid="therapist-note" className="text-xs text-amber-200">
                {portalNote}
              </p>
            )}
            {therapistNameSignedIn ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p data-testid="therapist-name" className="text-xs font-semibold text-emerald-200">
                    {fa ? `واردشده: ${therapistNameSignedIn}` : `Signed in: ${therapistNameSignedIn}`}
                  </p>
                  <button
                    type="button"
                    onClick={signOut}
                    disabled={portalBusy}
                    data-testid="therapist-logout"
                    className="liquid-pill inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-xs text-slate-100 hover:bg-white/15 disabled:opacity-40"
                  >
                    <LogOut aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>{fa ? 'خروج' : 'Sign out'}</span>
                  </button>
                </div>
                {therapistCases.length === 0 ? (
                  <p className="text-xs text-slate-300" data-testid="therapist-empty">
                    {fa ? 'هنوز پرونده‌ای با شما به اشتراک گذاشته نشده است.' : 'No record has been shared with you yet.'}
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {therapistCases.map((entry) => (
                      <li
                        key={entry.shareId}
                        data-testid="therapist-case"
                        className="space-y-2 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-[11px] text-slate-300"
                      >
                        <p className="text-xs font-semibold text-slate-100">
                          {fa
                            ? `پروندهٔ به اشتراک‌گذاشته‌شده — نسخهٔ ${digits(entry.record.version, fa)}`
                            : `Shared case — version ${digits(entry.record.version, fa)}`}
                        </p>
                        <div>
                          <p className="font-semibold text-slate-200">
                            {fa ? 'نوشته‌های مراجع' : 'The visitor’s own words'}
                          </p>
                          {entry.record.userReported.map((statement) => (
                            <p
                              key={statement.messageId}
                              data-testid="therapist-case-statement"
                              className="rounded-lg bg-white/[0.04] px-2 py-1.5"
                            >
                              {statement.text}
                            </p>
                          ))}
                        </div>
                        <div>
                          <p className="font-semibold text-slate-200">
                            {fa ? 'تفسیر هوش مصنوعی' : 'AI interpretation'}
                          </p>
                          <p
                            data-testid="therapist-case-interpretation"
                            className="rounded-lg border border-sky-300/25 bg-sky-300/[0.05] px-2 py-1.5"
                          >
                            {entry.record.aiInterpretation.text}
                          </p>
                        </div>
                        {entry.messages && entry.messages.length > 0 && (
                          <div>
                            <p className="font-semibold text-slate-200">
                              {fa ? 'پیام‌های گفت‌وگو' : 'Conversation messages'}
                            </p>
                            <ul className="space-y-1">
                              {entry.messages.map((message) => (
                                <li
                                  key={message.id}
                                  data-testid="therapist-case-message"
                                  className="rounded-lg bg-white/[0.04] px-2 py-1"
                                >
                                  <span className="text-slate-400">
                                    {message.sender === 'user'
                                      ? fa
                                        ? 'مراجع: '
                                        : 'Visitor: '
                                      : fa
                                        ? 'همراه: '
                                        : 'Companion: '}
                                  </span>
                                  {message.text}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ) : (
              <form onSubmit={signIn} className="space-y-2">
                <label htmlFor="therapist-code" className="block text-[11px] text-slate-300">
                  {fa ? 'کد دسترسی درمانگر' : 'Therapist access code'}
                </label>
                <div className="flex flex-wrap gap-2">
                  <input
                    id="therapist-code"
                    type="password"
                    autoComplete="off"
                    data-testid="therapist-code"
                    value={code}
                    onChange={(event) => setCode(event.target.value)}
                    className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-white/15 bg-white/5 px-3 text-xs text-slate-100 focus:border-sky-300/60 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={portalBusy || !code.trim()}
                    data-testid="therapist-login"
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-sky-200 px-3 text-xs font-semibold text-slate-950 hover:bg-sky-100 disabled:opacity-40"
                  >
                    {portalBusy ? (
                      <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <LogIn aria-hidden="true" className="h-3.5 w-3.5" />
                    )}
                    <span>{fa ? 'ورود' : 'Sign in'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
