import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeftRight,
  Bookmark,
  BookmarkCheck,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  Clock,
  CloudOff,
  ExternalLink,
  Loader2,
  MapPin,
  MessageCircleHeart,
  Printer,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Video,
  X,
} from 'lucide-react';
import { LocaleCode } from '../types/mindsync';
import { checkRequestStatus, deliverRequest } from '../api/bookingTransport';
import { bookingIcsFilename, buildBookingIcs } from '../utils/bookingCalendar';
import { roomChatHashForTherapist, roomForTherapist } from '../utils/therapistRoom';
import {
  CREDENTIAL_FA,
  DEGREE_FA,
  MISSING_FIELDS_FA,
  SOURCE_URL,
  THERAPIST_LIST,
  isPinned,
} from '../data/therapists';
import { PORTRAIT_REUSE_PERMISSION, portraitFor } from '../data/portraits';
import { filtersFor, specialtyLabel, specialtiesFor } from '../data/specialties';
import {
  compareRowsFor,
  missingFactLabel,
  readShortlist,
  shareTextFor,
  shareUrlFor,
  therapistIdFromHash,
  toggleShortlist,
  writeShortlist,
} from '../utils/therapistDirectoryTools';
import {
  JALALI_MONTHS_EN,
  JALALI_MONTHS_FA,
  JALALI_WEEKDAYS_EN,
  JALALI_WEEKDAYS_FA,
  formatJalali,
  jalaliOf,
  jalaliMonthLength,
  jalaliWeekday,
  nextDays,
} from '../utils/jalali';

/*
 * Specialized Support: the therapist directory of the Binesh Novin centre.
 *
 * Every card and profile is built from src/data/therapists.ts, which was read from
 * the centre's own page. Nothing is invented: a field the page does not state is
 * shown as needing confirmation, and no availability, price or phone number is ever
 * made up.
 *
 * The public directory lists THE THERAPISTS ONLY: the colleagues the clinic's page
 * presents as providing therapeutic or psychological consultation. The two others
 * on the page — a lawyer and the website and finance colleague — are kept in the
 * records (they are the clinic's own staff) but are not listed, searched or
 * filtered here, and no group selector is offered for them.
 *
 * Booking here is a REQUEST. There is no clinic schedule connected to this build
 * and no backend on GitHub Pages, so the form records the request in this browser,
 * gives it a reference, and labels it as waiting for the clinic. It never says an
 * appointment is confirmed.
 */

const STORE_KEY = 'ravanplus.support.requests.v1';

export type ConsultationMode = 'online' | 'in-person';

export interface BookingRequest {
  reference: string;
  therapistId: string;
  therapistNameFa: string;
  mode: ConsultationMode;
  /** Jalali date, as 1404/09/21. */
  date: string;
  /** A preferred window the visitor asks for; this is not confirmed availability. */
  window: string;
  /** The visitor's name. Held for this visit only, never written to storage. */
  fullName?: string;
  /** The visitor's mobile. Held for this visit only, never written to storage. */
  mobile?: string;
  status: 'pending-confirmation' | 'confirmed' | 'cancelled';
  createdAt: string;
  /** Whether the clinic service accepted it; local-only never claims delivery. */
  delivery?: 'local-only' | 'sent-to-clinic';
  deliveryProblem?: string;
}

/*
 * The preferred windows, as the clinic's staff read them.
 *
 * The Persian label is what is stored with a request, so a record means the same
 * thing whatever the visitor's language; the English label is only what an English
 * page shows for it.
 */
const WINDOWS = [
  { fa: '۹ تا ۱۱', en: '9–11' },
  { fa: '۱۱ تا ۱۳', en: '11–13' },
  { fa: '۱۴ تا ۱۶', en: '14–16' },
  { fa: '۱۶ تا ۱۸', en: '16–18' },
  { fa: '۱۸ تا ۲۰', en: '18–20' },
];

const windowLabel = (value: string, fa: boolean): string =>
  fa ? value : WINDOWS.find((option) => option.fa === value)?.en ?? value;

/*
 * How many speciality chips a phone shows before it offers the rest.
 *
 * The source states many areas of expertise, and one row of chips per speciality
 * pushed the first therapist card 700 px down the screen. Eight chips is one
 * comfortable block of rows; the button under them says how many are left.
 */
const SPECIALTY_CHIP_LIMIT = 8;

function readRequests(): BookingRequest[] {
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isRequest).map(withoutContactDetails) : [];
  } catch {
    return [];
  }
}

/*
 * The storage belongs to the visitor: an older version of this page wrote into
 * it, and it can be edited by hand. A record that is not a request is dropped,
 * because reading it as one broke the whole directory on the next visit.
 */
function isRequest(value: unknown): value is BookingRequest {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.reference === 'string' &&
    typeof record.therapistId === 'string' &&
    typeof record.therapistNameFa === 'string' &&
    (record.mode === 'online' || record.mode === 'in-person') &&
    typeof record.date === 'string' &&
    typeof record.window === 'string' &&
    (record.status === 'pending-confirmation' ||
      record.status === 'confirmed' ||
      record.status === 'cancelled') &&
    typeof record.createdAt === 'string'
  );
}

/*
 * Requests saved before the contact details were kept out of storage still carry
 * a name and a mobile number. Reading them without these fields leaves the
 * record as it is shown, and the rewrite on load takes them off the device.
 */
function withoutContactDetails(request: BookingRequest): BookingRequest {
  if (!request.fullName && !request.mobile) return request;
  const { fullName: name, mobile: number, ...rest } = request;
  void name;
  void number;
  return rest;
}

function writeRequests(requests: BookingRequest[]): void {
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify(requests));
  } catch {
    // A blocked storage keeps the request in memory for this visit only.
  }
}

const dayKey = (date: { year: number; month: number; day: number }): number =>
  date.year * 10_000 + date.month * 100 + date.day;

/** 1404/09/21 as «سه‌شنبه 21 آذر 1404» or «Tuesday 21 Azar 1404». */
function readableDate(value: string, fa: boolean): string {
  const [year, month, day] = value.split('/').map((part) => Number(part));
  const months = fa ? JALALI_MONTHS_FA : JALALI_MONTHS_EN;
  const weekdays = fa ? JALALI_WEEKDAYS_FA : JALALI_WEEKDAYS_EN;
  const monthName = months[month - 1] ?? '';
  const weekday = weekdays[jalaliWeekday(year, month, day)] ?? '';
  return `${weekday} ${day} ${monthName} ${year}`;
}

function reference(): string {
  const random = Math.floor(Math.random() * 9_000 + 1_000);
  return `RP-${new Date().getFullYear()}-${random}`;
}

/* ------------------------------------------------------------------ calendar */

function JalaliCalendar({
  value,
  onSelect,
  fa,
}: {
  value: string | null;
  onSelect: (date: string) => void;
  fa: boolean;
}) {
  const today = useMemo(() => jalaliOf(new Date()), []);
  const [month, setMonth] = useState(today.month);
  const [year, setYear] = useState(today.year);

  const length = jalaliMonthLength(year, month);
  /* The column the 1st belongs under: 0 is Saturday, as a Persian month is set. */
  const leading = useMemo(() => jalaliWeekday(year, month, 1), [year, month]);
  const days = Array.from({ length }, (_, index) => index + 1);
  const todayKey = dayKey(today);

  /*
   * «ماه قبل» is offered only while the month before this one still holds a day
   * that is today or later. It used to walk into a month of disabled days, which
   * reads as a broken calendar instead of as a month that has already passed.
   */
  const previousMonthLastDayKey = useMemo(
    () =>
      month === 1
        ? dayKey({ year: year - 1, month: 12, day: jalaliMonthLength(year - 1, 12) })
        : dayKey({ year, month: month - 1, day: jalaliMonthLength(year, month - 1) }),
    [year, month],
  );
  const canGoBack = previousMonthLastDayKey >= todayKey;
  const months = fa ? JALALI_MONTHS_FA : JALALI_MONTHS_EN;
  const weekdays = fa ? JALALI_WEEKDAYS_FA : JALALI_WEEKDAYS_EN;

  const shift = (direction: -1 | 1) => {
    const nextMonth = month + direction;
    if (nextMonth < 1) {
      setMonth(12);
      setYear(year - 1);
    } else if (nextMonth > 12) {
      setMonth(1);
      setYear(year + 1);
    } else {
      setMonth(nextMonth);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => shift(-1)}
          disabled={!canGoBack}
          className="liquid-pill inline-flex min-h-[44px] items-center rounded-xl px-3 text-xs text-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
          aria-label={fa ? 'ماه پیش' : 'Previous month'}
        >
          {fa ? 'ماه قبل' : 'Previous'}
        </button>
        <p aria-live="polite" className="font-display text-sm font-semibold text-slate-50">
          {months[month - 1]} {year}
        </p>
        <button
          type="button"
          onClick={() => shift(1)}
          className="liquid-pill inline-flex min-h-[44px] items-center rounded-xl px-3 text-xs text-slate-100"
          aria-label={fa ? 'ماه بعد' : 'Next month'}
        >
          {fa ? 'ماه بعد' : 'Next'}
        </button>
      </div>

      {/* A group of day buttons, not a grid: the days are not arrow-navigable,
          and role="grid" without rows is not valid ARIA. */}
      <div
        role="group"
        aria-label={fa ? 'تقویم شمسی' : 'Jalali calendar'}
        className="grid grid-cols-7 gap-1"
      >
        {weekdays.map((weekday) => (
          <p key={weekday} className="pb-1 text-center text-xs text-slate-500">
            {weekday.slice(0, fa ? 1 : 2)}
          </p>
        ))}
        {/* The empty cells before the 1st, so it sits under its own weekday. */}
        {Array.from({ length: leading }, (_, index) => (
          <span key={`blank-${index}`} aria-hidden="true" />
        ))}
        {days.map((day) => {
          const date = { year, month, day };
          const label = formatJalali(date);
          const past = dayKey(date) < todayKey;
          const active = value === label;
          const isToday = dayKey(date) === todayKey;
          return (
            <button
              key={day}
              type="button"
              disabled={past}
              aria-pressed={active}
              aria-current={isToday ? 'date' : undefined}
              aria-label={label}
              onClick={() => onSelect(label)}
              className={`min-h-[44px] rounded-lg text-xs tabular-nums transition-colors ${
                active
                  ? 'bg-sky-200 font-semibold text-slate-950'
                  : past
                    ? 'cursor-not-allowed bg-white/[0.02] text-slate-600'
                    : isToday
                      ? 'border border-sky-300/50 bg-white/[0.08] text-sky-100'
                      : 'bg-white/[0.06] text-slate-100 hover:bg-white/15'
              }`}
            >
              {day}
            </button>
          );
        })}
      </div>
      {value && (
        <p className="text-xs text-sky-200">
          {readableDate(value, fa)}
        </p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ portrait */

/*
 * A colleague's frame.
 *
 * The clinic's own photograph fills the frame as it is, served from
 * public/portraits/ with the clinic's permission. The one colleague whose card
 * carries the clinic's logo instead of a face keeps a designed monogram, so no
 * face is ever generated for a real person.
 */
function Portrait({
  name,
  photoUrl,
  variant,
}: {
  name: string;
  photoUrl?: string;
  variant: 'card' | 'featured' | 'profile' | 'chip';
}) {
  const initial = name.trim().charAt(0);
  const frame =
    variant === 'card'
      ? 'h-24 w-24 rounded-2xl text-3xl sm:h-28 sm:w-28'
      : variant === 'featured'
        ? 'h-32 w-32 rounded-3xl text-4xl sm:h-36 sm:w-36'
        : variant === 'profile'
          ? 'h-28 w-28 rounded-3xl text-4xl'
          : 'h-11 w-11 rounded-xl text-base';
  return (
    <div
      data-testid="portrait"
      data-portrait={photoUrl ? 'photo' : 'monogram'}
      className={`relative shrink-0 overflow-hidden ${frame} bg-[linear-gradient(140deg,#1b3b49_0%,#0e1c29_56%,#241f2e_100%)]`}
    >
      {photoUrl ? (
        <img
          src={photoUrl}
          alt={name}
          loading="lazy"
          decoding="async"
          width={112}
          height={112}
          className="h-full w-full object-cover object-center"
        />
      ) : (
        <span aria-hidden="true" className="flex h-full w-full items-center justify-center">
          <span className="font-display font-semibold text-sky-100/85">{initial}</span>
        </span>
      )}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-inset ring-white/10"
      />
    </div>
  );
}

/*
 * What the profile says about the portrait, so a visitor knows whether the frame
 * holds the colleague's own photograph, or the monogram that stands in for the
 * one whose card carries the clinic's logo rather than a face.
 */
function portraitNoteText(id: string, fa: boolean): string {
  const portrait = portraitFor(id);
  if (!portrait) {
    return fa
      ? 'عکسی از این همکار در صفحهٔ رسمی مرکز نیامده است؛ قاب حرف‌نویسی نشان داده می‌شود.'
      : 'The centre’s official page carries no photograph of this colleague; the letters stand in.';
  }
  if (portrait.kind === 'logo') {
    return fa
      ? 'در صفحهٔ رسمی، به‌جای عکس این همکار، نشان کلینیک آمده است؛ پس قاب حرف‌نویسی نشان داده می‌شود.'
      : 'The official page sets the clinic’s logo beside this colleague rather than a face, so the letters stand in.';
  }
  if (PORTRAIT_REUSE_PERMISSION !== 'verified') {
    return fa
      ? 'عکس واقعی این همکار در صفحهٔ رسمی مرکز موجود است و در مخزن پروژه نگه داشته شده است؛ تا دریافت اجازهٔ بازنشر از مرکز، به‌جای عکس قاب حرف‌نویسی نشان داده می‌شود.'
      : 'The colleague’s real photograph is on the centre’s official page and kept in this project; until the centre allows it to be republished, the letters stand in.';
  }
  return fa
    ? 'عکس واقعی این همکار، همان‌گونه که در صفحهٔ رسمی مرکز آمده است و با اجازهٔ مرکز بازنشر شده است.'
    : 'The colleague’s real photograph, as the centre’s official page publishes it, republished with the centre’s permission.';
}

/* ------------------------------------------------------------------ directory */

export function TherapistDirectory({ lang }: { lang: LocaleCode }) {
  const fa = lang === 'fa';
  const [query, setQuery] = useState('');
  const [specialty, setSpecialty] = useState('all');
  const [mode, setMode] = useState<'all' | ConsultationMode>('all');
  /* A phone shows the first row of specialities; this opens the rest. */
  const [allSpecialties, setAllSpecialties] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [requests, setRequests] = useState<BookingRequest[]>([]);
  const [shortlist, setShortlist] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareChoice, setCompareChoice] = useState<[string | null, string | null]>([null, null]);
  const [shareStatus, setShareStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [online, setOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine !== false,
  );

  // Request flow state.
  const [step, setStep] = useState<0 | 1 | 2 | 3>(0);
  const [bookingMode, setBookingMode] = useState<ConsultationMode>('in-person');
  const [date, setDate] = useState<string | null>(null);
  const [windowSlot, setWindowSlot] = useState<string>(WINDOWS[0].fa);
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [problem, setProblem] = useState('');
  const [receipt, setReceipt] = useState<BookingRequest | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  useEffect(() => {
    const loaded = readRequests();
    setRequests(loaded);
    /* A record from an older visit may still hold a name and a phone number, so
       the list is written back without them the first time it is read. */
    writeRequests(loaded);
  }, []);

  useEffect(() => {
    setShortlist(readShortlist(THERAPIST_LIST.map((therapist) => therapist.id)));
  }, []);

  useEffect(() => {
    const syncOnline = () => setOnline(navigator.onLine !== false);
    syncOnline();
    window.addEventListener('online', syncOnline);
    window.addEventListener('offline', syncOnline);
    return () => {
      window.removeEventListener('online', syncOnline);
      window.removeEventListener('offline', syncOnline);
    };
  }, []);

  /*
   * The list being browsed: the clinic's therapists, and only them. The lawyer
   * and the website colleague stay in src/data/therapists.ts (they are the
   * clinic's own staff) but are not listed, searched or filtered here.
   *
   * This is declared before the filters below: a filter is built from this
   * list, and reading it before its declaration stopped the whole screen with a
   * temporal-dead-zone error.
   */
  const base = THERAPIST_LIST;

  /*
   * The canonical filters, taken from the therapists through the taxonomy in
   * src/data/specialties.ts rather than from the raw phrases. One chip per
   * specialty: «سایکوآنکولوژی» was printed twice, with and without a
   * zero-width joiner, and «زوج درمانی» and «زوج درمانگر» split one
   * specialty's colleagues across two chips.
   */
  const specialties = useMemo(() => filtersFor(base), [base]);

  /* The chips on screen, and how many the records offer beyond them. */
  const visibleSpecialties = useMemo(() => {
    if (allSpecialties) return specialties;
    const head = specialties.slice(0, SPECIALTY_CHIP_LIMIT);
    /* A chosen filter stays in the row even when it sits past the first row. */
    return specialty !== 'all' && !head.some((item) => item.id === specialty)
      ? [...head, ...specialties.filter((item) => item.id === specialty)]
      : head;
  }, [specialties, allSpecialties, specialty]);
  const remainingSpecialties = specialties.length - visibleSpecialties.length;

  /*
   * The methods offered, taken from the records instead of assumed.
   *
   * The source page states in-person, telephone and online consultation for the
   * centre as a whole, not per colleague, so no record carries an online
   * statement. An «Online» chip would therefore always answer with an empty list,
   * which reads as a broken filter; it is offered only once the clinic states it
   * for someone.
   */
  const modeOptions = useMemo(() => {
    const options: Array<'all' | ConsultationMode> = ['all'];
    if (THERAPIST_LIST.some((therapist) => therapist.inPerson === 'stated')) {
      options.push('in-person');
    }
    if (THERAPIST_LIST.some((therapist) => therapist.online === 'stated')) {
      options.push('online');
    }
    return options;
  }, []);
  const offersOnline = modeOptions.includes('online');

  const filtered = useMemo(() => {
    const needle = query.trim();
    /* A filter narrows the list; it never moves the pinned therapist out of the
       results she belongs in, because the order is preserved by filter(). */
    return base.filter((therapist) => {
      if (specialty !== 'all' && !specialtiesFor(therapist).includes(specialty)) return false;
      if (mode === 'online' && therapist.online !== 'stated') return false;
      if (mode === 'in-person' && therapist.inPerson !== 'stated') return false;
      if (!needle) return true;
      return (
        therapist.nameFa.includes(needle) ||
        therapist.specialtiesFa.some((item) => item.includes(needle)) ||
        specialtiesFor(therapist).some((id) => specialtyLabel(id, fa).includes(needle)) ||
        therapist.degrees.some((degree) => DEGREE_FA[degree].includes(needle))
      );
    });
  }, [base, query, specialty, mode, fa]);

  /*
   * The profile is looked up in the ordered therapists' list, which is where the
   * pinned priority lives: a record read from the unordered records lost it,
   * and her profile was shown without its featured badge. Every card in the
   * directory is in that list, so every card's own button opens its profile.
   */
  const open = openId
    ? THERAPIST_LIST.find((therapist) => therapist.id === openId) ?? null
    : null;

  const shortlisted = useMemo(
    () =>
      shortlist.flatMap((id) => {
        const therapist = base.find((item) => item.id === id);
        return therapist ? [therapist] : [];
      }),
    [shortlist, base],
  );
  const isSaved = (id: string) => shortlist.includes(id);
  const toggleSaved = (id: string) => {
    setShortlist((previous) => {
      const next = toggleShortlist(previous, id);
      writeShortlist(next);
      return next;
    });
  };
  const clearShortlist = () => {
    setShortlist([]);
    writeShortlist([]);
  };

  /* Two colleagues from the shortlist or the directory, side by side. */
  const openCompare = (firstId?: string, secondId?: string) => {
    const saved = shortlist.filter((id) => base.some((therapist) => therapist.id === id));
    const a = firstId ?? saved[0] ?? base[0]?.id ?? null;
    const b =
      secondId ??
      saved.find((id) => id !== a) ??
      base.find((therapist) => therapist.id !== a)?.id ??
      null;
    setCompareChoice([a, b]);
    setCompareOpen(true);
  };
  const chooseCompare = (side: 0 | 1, id: string) => {
    setCompareChoice(([a, b]) => {
      if (side === 0) return id === b ? [b, a] : [id, b];
      return id === a ? [b, a] : [a, id];
    });
  };
  const swapCompare = () => setCompareChoice(([a, b]) => [b, a]);
  const compareA = compareChoice[0]
    ? base.find((therapist) => therapist.id === compareChoice[0]) ?? null
    : null;
  const compareB = compareChoice[1]
    ? base.find((therapist) => therapist.id === compareChoice[1]) ?? null
    : null;
  const compareRows = compareA && compareB ? compareRowsFor(compareA, compareB, fa) : [];

  const shareProfile = async (therapist: (typeof base)[number]) => {
    const url = shareUrlFor(therapist.id, window.location.href);
    const text = shareTextFor(therapist, fa, url);
    const title = fa ? 'پروفایل درمانگر در روان‌پلاس' : 'Therapist profile on RavanPlus';
    setShareStatus('idle');
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text, url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setShareStatus('copied');
        return;
      }
    } catch {
      // Fall through to the plain failure message below.
    }
    setShareStatus('failed');
  };

  const printProfile = () => {
    document.body.classList.add('printing-profile');
    window.print();
  };

  const openRoomForProfile = (therapist: (typeof base)[number]) => {
    const hash = roomChatHashForTherapist(therapist);
    setOpenId(null);
    setStep(0);
    setCompareOpen(false);
    if (typeof window !== 'undefined') window.location.hash = hash;
  };

  /* Nothing matched: one action takes the reader back to the whole list. */
  const clearFilters = () => {
    setQuery('');
    setSpecialty('all');
    setMode('all');
  };

  const resetFlow = () => {
    setStep(0);
    setBookingMode('in-person');
    setDate(null);
    setWindowSlot(WINDOWS[0].fa);
    setFullName('');
    setMobile('');
    setProblem('');
    setReceipt(null);
    setStatusNote(null);
    setStatusBusy(false);
    setShareStatus('idle');
  };

  /*
   * A shared `#/pathways/<id>` link opens that colleague's profile, and a name
   * the clinic does not list is ignored rather than opening a fake profile.
   */
  useEffect(() => {
    const openShared = () => {
      const id = therapistIdFromHash(
        window.location.hash,
        THERAPIST_LIST.map((therapist) => therapist.id),
      );
      if (!id) return;
      setOpenId(id);
      resetFlow();
    };
    openShared();
    window.addEventListener('hashchange', openShared);
    return () => window.removeEventListener('hashchange', openShared);
  }, []);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const compareRef = useRef<HTMLDivElement | null>(null);

  /* Print shows the open profile, or the current directory when none is open. */
  useEffect(() => {
    const beforePrint = () => {
      document.body.classList.toggle('printing-profile', Boolean(open));
    };
    const afterPrint = () => document.body.classList.remove('printing-profile');
    window.addEventListener('beforeprint', beforePrint);
    window.addEventListener('afterprint', afterPrint);
    return () => {
      window.removeEventListener('beforeprint', beforePrint);
      window.removeEventListener('afterprint', afterPrint);
      document.body.classList.remove('printing-profile');
    };
  }, [open]);

  /* The comparison panel closes on Escape and keeps the focus inside it. */
  useEffect(() => {
    if (!compareOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    const panel = compareRef.current;
    panel?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setCompareOpen(false);
        return;
      }
      if (event.key !== 'Tab' || !panel) return;
      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => !element.hasAttribute('disabled') && element.offsetParent !== null);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      previous?.focus?.();
    };
  }, [compareOpen]);

  /*
   * A dialog has to behave like one for a keyboard and a screen reader.
   *
   * It had aria-modal but nothing put the focus inside it, Escape did nothing,
   * Tab walked out of it into the page behind, and closing it dropped the reader
   * at the top of the document instead of back on the card they opened.
   */
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const dialog = dialogRef.current;
    dialog?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenId(null);
        resetFlow();
        return;
      }
      if (event.key !== 'Tab' || !dialog) return;
      const focusable = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => !element.hasAttribute('disabled') && element.offsetParent !== null);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      previous?.focus?.();
    };
  }, [open]);

  /*
   * A step change replaces the block the pressed button lived in, so the focus
   * fell to the body and a keyboard or screen-reader user lost their place in
   * the dialog. The new step takes the focus instead.
   */
  const firstStep = useRef(true);
  useEffect(() => {
    if (firstStep.current) {
      firstStep.current = false;
      return;
    }
    if (!open) return;
    dialogRef.current?.focus();
  }, [open, step]);

  const submit = async () => {
    if (!open || !date) return;
    const trimmedMobile = mobile.replace(/\s+/g, '');
    if (fullName.trim().length < 3 || !/^0?9\d{9}$/.test(trimmedMobile)) {
      setProblem(fa ? 'نام و شمارهٔ همراه معتبر لازم است.' : 'A full name and a valid mobile number are required.');
      return;
    }
    const duplicate = requests.find(
      (request) =>
        request.status === 'pending-confirmation' &&
        request.therapistId === open.id &&
        request.date === date &&
        request.window === windowSlot,
    );
    if (duplicate) {
      setProblem(
        fa
          ? `برای همین متخصص و همین روز، یک درخواست در بازهٔ ${windowSlot} ثبت شده است (${duplicate.reference}).`
          : `A request for this therapist on this day in the ${windowLabel(windowSlot, fa)} window already exists (${duplicate.reference}).`,
      );
      return;
    }
    const localReference = reference();
    const delivered = await deliverRequest(
      {
        therapistId: open.id,
        therapistNameFa: open.nameFa,
        mode: bookingMode,
        date,
        window: windowSlot,
        fullName: fullName.trim(),
        mobile: trimmedMobile,
      },
      { baseUrl: import.meta.env?.VITE_BOOKING_API_URL },
    );
    const request: BookingRequest = {
      reference:
        delivered.delivery === 'sent-to-clinic' && delivered.reference
          ? delivered.reference
          : localReference,
      therapistId: open.id,
      therapistNameFa: open.nameFa,
      mode: bookingMode,
      date,
      window: windowSlot,
      fullName: fullName.trim(),
      mobile: trimmedMobile,
      status: 'pending-confirmation',
      createdAt: new Date().toISOString(),
      delivery: delivered.delivery,
      ...(delivered.problem ? { deliveryProblem: delivered.problem } : {}),
    };
    /*
     * Privacy: the name and mobile number are kept for this visit only.
     *
     * They were being written into localStorage with every request, which left a
     * real person's name and phone number on the device long after they had left
     * the page. The server keeps the contact sealed under its own key; this
     * browser keeps only what identifies the request — therapist, date, window,
     * reference, delivery and status — and the contact details live in memory
     * until the tab is closed.
     */
    const { fullName: contactName, mobile: contactMobile, ...rest } = request;
    void contactName;
    void contactMobile;
    const next: BookingRequest[] = [rest, ...requests];
    setRequests(next);
    writeRequests(next);
    setProblem('');
    setReceipt(request);
    setStep(3);
  };

  const cancel = (ref: string) => {
    const next = requests.map((request) =>
      request.reference === ref ? { ...request, status: 'cancelled' as const } : request,
    );
    setRequests(next);
    writeRequests(next);
  };

  const refreshReceiptStatus = () => {
    if (!receipt || statusBusy) return;
    const mobile = receipt.mobile;
    if (!mobile) {
      setStatusNote(
        fa
          ? 'برای بررسی وضعیت، شمارهٔ موبایلی که با آن درخواست ثبت شد لازم است.'
          : 'The mobile number used for the request is needed to check its status.',
      );
      return;
    }
    setStatusBusy(true);
    setStatusNote(null);
    void (async () => {
      const result = await checkRequestStatus(
        { reference: receipt.reference, mobile },
        { baseUrl: import.meta.env?.VITE_BOOKING_API_URL },
      );
      setStatusBusy(false);
      if (!result.ok || !result.request) {
        setStatusNote(
          fa
            ? 'وضعیت از کلینیک خوانده نشد؛ ممکن است درخواست هنوز به سرویس کلینیک نرسیده باشد یا اطلاعات مطابقت نداشته باشد.'
            : 'The status could not be read from the clinic; the request may not have reached the service or the details did not match.',
        );
        return;
      }
      const nextStatus = result.request.status;
      setReceipt((prev) => (prev ? { ...prev, status: nextStatus } : prev));
      setRequests((prev) => {
        const next = prev.map((item) =>
          item.reference === receipt.reference ? { ...item, status: nextStatus } : item,
        );
        writeRequests(next);
        return next;
      });
      setStatusNote(
        nextStatus === 'confirmed'
          ? fa
            ? 'وضعیت: تأییدشده توسط کلینیک.'
            : 'Status: confirmed by the clinic.'
          : nextStatus === 'cancelled'
            ? fa
              ? 'وضعیت: لغوشده.'
              : 'Status: cancelled.'
            : fa
              ? 'وضعیت: هنوز در انتظار تأیید کلینیک.'
              : 'Status: still awaiting clinic confirmation.',
      );
    })();
  };

  const addReceiptToCalendar = () => {
    if (!receipt) return;
    try {
      const ics = buildBookingIcs(receipt, fa ? 'fa' : 'en');
      const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = bookingIcsFilename(receipt);
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      setStatusNote(
        fa
          ? receipt.status === 'confirmed'
            ? 'فایل تقویم ساخته شد.'
            : 'فایل تقویم با برچسب «در انتظار تأیید» ساخته شد.'
          : receipt.status === 'confirmed'
            ? 'Calendar file created.'
            : 'Calendar file created with an “awaiting confirmation” label.',
      );
    } catch {
      setStatusNote(fa ? 'ساخت فایل تقویم ممکن نشد.' : 'The calendar file could not be created.');
    }
  };

  const renderCompareColumn = (side: 0 | 1) => {
    const therapist = side === 0 ? compareA : compareB;
    const label = fa
      ? side === 0
        ? 'همکار اول'
        : 'همکار دوم'
      : side === 0
        ? 'First colleague'
        : 'Second colleague';
    return (
      <div className="flex min-w-0 flex-col items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3 text-center">
        {therapist ? (
          <>
            <Portrait name={therapist.nameFa} photoUrl={therapist.photoUrl} variant="profile" />
            <p className="font-display text-sm font-semibold text-slate-50">{therapist.nameFa}</p>
          </>
        ) : (
          <p className="text-xs text-slate-400">
            {fa ? 'همکاری انتخاب نشده است' : 'No colleague selected'}
          </p>
        )}
        <label htmlFor={`compare-${side}`} className="sr-only">
          {label}
        </label>
        <select
          id={`compare-${side}`}
          value={therapist?.id ?? ''}
          onChange={(event) => chooseCompare(side, event.target.value)}
          className="h-11 w-full min-w-0 rounded-xl border border-white/15 bg-slate-900/80 px-2 text-xs text-slate-100 focus:border-sky-300/60 focus:outline-none"
        >
          {base.map((item) => (
            <option key={item.id} value={item.id}>
              {item.nameFa}
            </option>
          ))}
        </select>
      </div>
    );
  };

  return (
    <section
      aria-labelledby="therapist-directory-title"
      className="space-y-5"
      data-testid="therapist-directory"
      data-print-root="directory"
    >
      <div className="space-y-3">
        <p className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-200/85">
          <Stethoscope aria-hidden="true" className="h-3.5 w-3.5" />
          {fa ? 'پشتیبانی تخصصی' : 'Specialized support'}
        </p>
        <h2 id="therapist-directory-title" className="font-display text-xl font-semibold text-slate-50 sm:text-2xl">
          {fa ? 'متخصص مناسب مسیر درمان خود را پیدا کنید' : 'Find the right specialist for your journey'}
        </h2>
        <p className="max-w-2xl text-xs leading-relaxed text-slate-400">
          {fa
            ? 'فهرست درمانگران مرکز مشاوره بینش نوین، همان‌گونه که در صفحهٔ رسمی این مرکز آمده است. اطلاعاتی که آن صفحه ذکر نکرده، در اینجا خالی است و باید از خود کلینیک تأیید شود.'
            : 'The therapists of the Binesh Novin centre, as listed on its official page. Anything that page does not state is left empty here and needs confirmation from the clinic.'}
        </p>
        <a
          href={SOURCE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="liquid-pill inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-medium text-sky-100 hover:bg-white/15"
        >
          <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
          {fa ? 'منبع رسمی اطلاعات' : 'Official source'}
        </a>
      </div>

      {!online && (
        <p
          role="status"
          data-testid="offline-notice"
          className="inline-flex items-start gap-2 rounded-2xl border border-amber-300/30 bg-amber-300/[0.08] p-3 text-xs leading-relaxed text-amber-100"
        >
          <CloudOff aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            {fa
              ? 'آفلاین هستید: این فهرست از نسخهٔ ذخیره‌شده در همین مرورگر نمایش داده می‌شود و ممکن است به‌روز نباشد.'
              : 'You are offline: this list comes from the copy saved in this browser and may not be up to date.'}
          </span>
        </p>
      )}

      {/* Search and filters */}
      <div className="spatial-glass space-y-3 rounded-3xl p-4 sm:p-5">
        {/* The shortlist: saved colleague ids only, with a clear-all action. */}
        <div className="space-y-2 border-b border-white/10 pb-3" data-testid="shortlist-bar">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-100">
              <Bookmark aria-hidden="true" className="h-3.5 w-3.5 text-sky-200" />
              {fa ? 'کوتاه‌فهرست من' : 'My shortlist'}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => openCompare()}
                className="liquid-pill inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-slate-100 hover:bg-white/15"
              >
                <ArrowLeftRight aria-hidden="true" className="h-3.5 w-3.5" />
                {fa ? 'مقایسهٔ دو همکار' : 'Compare two colleagues'}
              </button>
              {shortlisted.length > 0 && (
                <button
                  type="button"
                  onClick={clearShortlist}
                  className="inline-flex min-h-[44px] items-center rounded-xl border border-white/15 px-3 text-xs font-medium text-slate-300 hover:bg-white/10"
                >
                  {fa ? 'پاک کردن همه' : 'Clear all'}
                </button>
              )}
            </div>
          </div>
          {shortlisted.length === 0 ? (
            <p className="text-xs leading-relaxed text-slate-400">
              {fa
                ? 'هنوز همکاری را ذخیره نکرده‌اید. با نشانک روی هر کارت یا پروفایل، او را در همین دستگاه نگه دارید.'
                : 'You have not saved a colleague yet. Use the bookmark on a card or profile to keep one on this device.'}
            </p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {shortlisted.map((therapist) => (
                <li
                  key={therapist.id}
                  className="flex items-center gap-1 rounded-2xl border border-white/12 bg-white/[0.04] p-1"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setOpenId(therapist.id);
                      resetFlow();
                    }}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-1.5 text-xs font-medium text-slate-100 hover:bg-white/10"
                  >
                    <Portrait name={therapist.nameFa} photoUrl={therapist.photoUrl} variant="chip" />
                    <span>{therapist.nameFa}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleSaved(therapist.id)}
                    aria-label={
                      fa
                        ? `حذف ${therapist.nameFa} از کوتاه‌فهرست`
                        : `Remove ${therapist.nameFa} from the shortlist`
                    }
                    className="inline-flex h-11 w-11 items-center justify-center rounded-full text-slate-300 hover:bg-white/10"
                  >
                    <X aria-hidden="true" className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="relative flex items-center">
          <Search aria-hidden="true" className="pointer-events-none absolute start-3.5 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={fa ? 'جست‌وجوی نام یا تخصص' : 'Search by name or speciality'}
            aria-label={fa ? 'جست‌وجوی متخصص' : 'Search a therapist'}
            className="h-11 w-full min-w-0 rounded-2xl border border-white/15 bg-white/5 ps-10 pe-3 text-sm text-slate-100 placeholder:text-slate-400 focus:border-sky-300/60 focus:outline-none"
          />
        </div>
        {/* The directory lists the therapists only; there is no group selector. */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            aria-pressed={specialty === 'all'}
            onClick={() => setSpecialty('all')}
            className={`min-h-[44px] rounded-xl px-3.5 text-xs font-medium ${specialty === 'all' ? 'bg-sky-200 text-slate-950' : 'liquid-pill text-slate-200'}`}
          >
            {fa ? 'همهٔ تخصص‌ها' : 'All specialities'}
          </button>
          {visibleSpecialties.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={specialty === item.id}
              onClick={() => setSpecialty(item.id)}
              className={`min-h-[44px] rounded-xl px-3.5 text-xs font-medium ${specialty === item.id ? 'bg-sky-200 text-slate-950' : 'liquid-pill text-slate-200'}`}
            >
              {fa ? item.labelFa : item.labelEn}
            </button>
          ))}
          {remainingSpecialties > 0 && (
            <button
              type="button"
              aria-expanded={allSpecialties}
              onClick={() => setAllSpecialties((prev) => !prev)}
              className="min-h-[44px] rounded-xl border border-sky-300/40 px-3.5 text-xs font-medium text-sky-200"
            >
              {fa
                ? `${remainingSpecialties} تخصص دیگر`
                : `${remainingSpecialties} more specialities`}
            </button>
          )}
          {allSpecialties && specialties.length > SPECIALTY_CHIP_LIMIT && (
            <button
              type="button"
              aria-expanded={allSpecialties}
              onClick={() => setAllSpecialties(false)}
              className="min-h-[44px] rounded-xl border border-white/15 px-3.5 text-xs font-medium text-slate-300"
            >
              {fa ? 'بستن فهرست تخصص‌ها' : 'Show fewer'}
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {modeOptions.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={mode === option}
              onClick={() => setMode(option)}
              className={`min-h-[44px] rounded-xl px-3.5 text-xs font-medium ${mode === option ? 'bg-emerald-200 text-slate-950' : 'liquid-pill text-slate-200'}`}
            >
              {option === 'all'
                ? fa ? 'همهٔ روش‌ها' : 'All methods'
                : option === 'in-person'
                  ? fa ? 'حضوری' : 'In person'
                  : fa ? 'آنلاین' : 'Online'}
            </button>
          ))}
        </div>
        <p className="text-xs leading-relaxed text-slate-400">
          {fa
            ? `${filtered.length} نفر از ${base.length} درمانگر.`
            : `${filtered.length} of ${base.length} therapists.`}
          {!offersOnline &&
            (fa
              ? ' منبع رسمی، مشاورهٔ آنلاین را برای مرکز ذکر کرده است، نه برای هر درمانگر؛ پس فیلتر «آنلاین» تا زمانی که کلینیک وضعیت هر فرد را اعلام کند نمایش داده نمی‌شود.'
              : ' The official page states online consultation for the centre, not for each therapist; the online filter appears once the clinic states it per person.')}
        </p>
      </div>

      {/* Cards */}
      {filtered.length === 0 && (
        <div role="status" className="spatial-glass space-y-3 rounded-3xl p-5 text-xs text-slate-300">
          <p className="text-sm font-semibold text-slate-100">
            {fa ? 'با این جست‌وجو درمانگری پیدا نشد' : 'No therapist matches this search'}
          </p>
          <p className="leading-relaxed">
            {fa
              ? 'همهٔ درمانگران مرکز در فهرست هستند؛ هیچ‌کدام با جست‌وجو و فیلترهای کنونی هم‌خوان نشد.'
              : 'Every therapist of the centre is in the list; none matches this search and these filters.'}
          </p>
          <button
            type="button"
            onClick={clearFilters}
            className="inline-flex min-h-[44px] items-center rounded-xl bg-sky-200 px-3 text-xs font-semibold text-slate-950"
          >
            {fa ? 'پاک کردن فیلترها' : 'Clear filters'}
          </button>
        </div>
      )}

      {filtered.length > 0 && (
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3" data-testid="therapist-list">
        {filtered.map((therapist) => {
          const pinned = isPinned(therapist);
          const areaIds = specialtiesFor(therapist);
          return (
          <li key={therapist.id} className={pinned ? 'sm:col-span-2 xl:col-span-3' : undefined}>
            {/*
              The colleague the clinic asked to lead the list has a featured
              card: wider on a tablet and a desktop, a larger portrait, her
              areas as a short readable summary, and the verification line the
              clinic gives. It is the same record, the same pinned order and
              the same card button as every other card — a promotion of the
              record, not a claim about her practice.
            */}
            {pinned ? (
              <article className="spatial-glass relative flex h-full flex-col gap-4 overflow-hidden rounded-3xl p-5 ring-1 ring-sky-300/40 shadow-[0_28px_70px_-32px_rgba(56,189,248,0.55)] sm:p-6">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-[radial-gradient(120%_90%_at_50%_0%,rgba(125,211,252,0.18),transparent_70%)]"
                />
                <div className="relative flex flex-col gap-4 sm:flex-row sm:items-start sm:gap-6">
                  <Portrait name={therapist.nameFa} photoUrl={therapist.photoUrl} variant="featured" />
                  <div className="min-w-0 flex-1">
                    <p className="inline-flex items-center gap-1.5 rounded-full bg-sky-200/95 px-2.5 py-1 text-xs font-semibold text-slate-950">
                      <Sparkles aria-hidden="true" className="h-3.5 w-3.5" />
                      {fa ? 'پیشنهاد ویژه' : 'Featured'}
                    </p>
                    <div className="mt-1.5 flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="font-display text-lg font-semibold text-slate-50 sm:text-2xl">
                          {therapist.nameFa}
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-sky-200/90">
                          {therapist.degrees.map((degree) => DEGREE_FA[degree]).join(' · ')}
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-pressed={isSaved(therapist.id)}
                        onClick={() => toggleSaved(therapist.id)}
                        aria-label={
                          fa
                            ? isSaved(therapist.id)
                              ? `حذف ${therapist.nameFa} از کوتاه‌فهرست`
                              : `ذخیرهٔ ${therapist.nameFa} در کوتاه‌فهرست`
                            : isSaved(therapist.id)
                              ? `Remove ${therapist.nameFa} from the shortlist`
                              : `Save ${therapist.nameFa} to the shortlist`
                        }
                        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/15 text-sky-100 hover:bg-white/10"
                      >
                        {isSaved(therapist.id) ? (
                          <BookmarkCheck aria-hidden="true" className="h-4 w-4" />
                        ) : (
                          <Bookmark aria-hidden="true" className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                    {therapist.credentials.length > 0 && (
                      <p className="mt-2 inline-flex items-start gap-1.5 rounded-2xl border border-emerald-300/25 bg-emerald-300/[0.07] p-2.5 text-xs leading-relaxed text-emerald-100">
                        <ShieldCheck aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>{therapist.credentials.map((code) => CREDENTIAL_FA[code]).join(' · ')}</span>
                      </p>
                    )}
                  </div>
                </div>

                {areaIds.length > 0 && (
                  <div className="relative space-y-1.5">
                    <p className="text-xs font-semibold text-slate-100">
                      {fa ? 'خلاصهٔ حوزه‌های تخصص' : 'Areas of expertise at a glance'}
                    </p>
                    <ul className="flex flex-wrap gap-1.5">
                      {areaIds.map((id) => (
                        <li
                          key={id}
                          className="rounded-lg border border-sky-300/30 bg-sky-300/[0.08] px-2.5 py-1 text-xs text-sky-50"
                        >
                          {specialtyLabel(id, fa)}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setOpenId(therapist.id);
                    resetFlow();
                  }}
                  className="relative mt-auto inline-flex min-h-[48px] w-full items-center justify-center rounded-xl bg-sky-200 px-4 text-sm font-semibold text-slate-950 hover:bg-sky-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-200 sm:w-auto sm:self-start"
                >
                  {fa ? 'مشاهدهٔ پروفایل و درخواست وقت' : 'View profile & request an appointment'}
                </button>
              </article>
            ) : (
            <article className="spatial-glass flex h-full flex-col gap-3 rounded-3xl p-4">
              {/*
                The portrait sits beside the name it belongs to, at a fixed size.
                The clinic's own photograph fills the frame here, served from
                public/portraits/ with the clinic's permission. No face is ever
                generated for a real person.
              */}
              <div className="flex items-start gap-3.5">
                <Portrait name={therapist.nameFa} photoUrl={therapist.photoUrl} variant="card" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-display text-sm font-semibold text-slate-50">
                        {therapist.nameFa}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-sky-200/90">
                        {therapist.degrees.map((degree) => DEGREE_FA[degree]).join(' · ')}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-pressed={isSaved(therapist.id)}
                      onClick={() => toggleSaved(therapist.id)}
                      aria-label={
                        fa
                          ? isSaved(therapist.id)
                            ? `حذف ${therapist.nameFa} از کوتاه‌فهرست`
                            : `ذخیرهٔ ${therapist.nameFa} در کوتاه‌فهرست`
                          : isSaved(therapist.id)
                            ? `Remove ${therapist.nameFa} from the shortlist`
                            : `Save ${therapist.nameFa} to the shortlist`
                      }
                      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/15 text-sky-100 hover:bg-white/10"
                    >
                      {isSaved(therapist.id) ? (
                        <BookmarkCheck aria-hidden="true" className="h-4 w-4" />
                      ) : (
                        <Bookmark aria-hidden="true" className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {therapist.credentials.length > 0 && (
                <p className="inline-flex items-start gap-1.5 rounded-2xl border border-emerald-300/25 bg-emerald-300/[0.07] p-2.5 text-xs leading-relaxed text-emerald-100">
                  <ShieldCheck aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{therapist.credentials.map((code) => CREDENTIAL_FA[code]).join(' · ')}</span>
                </p>
              )}

              {therapist.specialtiesFa.length > 0 ? (
                <ul className="flex flex-wrap gap-1.5">
                  {therapist.specialtiesFa.map((item) => (
                    <li
                      key={item}
                      className="rounded-lg border border-white/15 bg-white/[0.05] px-2 py-1 text-xs text-slate-200"
                    >
                      {item}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-slate-400">
                  {fa ? 'تخصص در منبع ذکر نشده است.' : 'No speciality stated in the source.'}
                </p>
              )}

              <button
                type="button"
                onClick={() => {
                  setOpenId(therapist.id);
                  resetFlow();
                }}
                className="mt-auto inline-flex min-h-[44px] items-center justify-center rounded-xl bg-sky-200 px-3 text-xs font-semibold text-slate-950 hover:bg-sky-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-200"
              >
                {fa ? 'مشاهدهٔ پروفایل و درخواست وقت' : 'View profile & request an appointment'}
              </button>
            </article>
            )}
          </li>
          );
        })}
      </ul>
      )}

      {/* Requests already made in this browser */}
      {requests.length > 0 && (
        <div className="spatial-glass space-y-3 rounded-3xl p-4 sm:p-5">
          <h3 className="font-display text-sm font-semibold text-slate-50">
            {fa ? 'درخواست‌های من' : 'My requests'}
          </h3>
          <p className="rounded-xl border border-amber-300/30 bg-amber-300/[0.08] p-3 text-xs leading-relaxed text-amber-100">
            {fa
              ? 'این فهرست در همین مرورگر نگه داشته می‌شود. درخواستی که «ارسال‌شده به کلینیک» نشان داده شده به سرویس کلینیک رسیده و تا تأیید آن «در انتظار تأیید» است؛ درخواست «فقط در همین مرورگر» به کلینیک نرسیده است.'
              : 'This list is kept in this browser. A request marked “sent to clinic” reached the clinic service and awaits its confirmation; one marked “stored here only” has not reached the clinic.'}
          </p>
          <ul className="space-y-2">
            {requests.map((request) => (
              <li
                key={request.reference}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3 text-xs"
              >
                <span className="font-mono text-xs text-sky-200">{request.reference}</span>
                <span className="text-slate-200">{request.therapistNameFa}</span>
                <span className="text-slate-400">
                  {request.date} · {windowLabel(request.window, fa)}
                </span>
                <span
                  className={
                    request.status === 'cancelled'
                      ? 'text-rose-200'
                      : request.status === 'confirmed'
                        ? 'text-emerald-200'
                        : 'text-amber-200'
                  }
                >
                  {request.status === 'cancelled'
                    ? fa ? 'لغو شده' : 'Cancelled'
                    : request.status === 'confirmed'
                      ? fa ? 'تأییدشده توسط کلینیک' : 'Confirmed by the clinic'
                      : request.delivery === 'sent-to-clinic'
                        ? fa ? 'ارسال‌شده؛ در انتظار تأیید کلینیک' : 'Sent; awaiting clinic confirmation'
                        : fa ? 'فقط در همین مرورگر؛ به کلینیک نرسیده' : 'Stored here only; not sent to clinic'}
                </span>
                {request.status === 'pending-confirmation' && request.delivery !== 'sent-to-clinic' && (
                  <button
                    type="button"
                    onClick={() => cancel(request.reference)}
                    className="inline-flex min-h-[44px] items-center rounded-lg border border-rose-300/40 px-3 text-xs text-rose-100"
                  >
                    {fa ? 'لغو' : 'Cancel'}
                  </button>
                )}
                {request.status === 'pending-confirmation' && request.delivery === 'sent-to-clinic' && (
                  <span className="text-[11px] leading-relaxed text-slate-400">
                    {fa
                      ? 'برای لغو این درخواست با کلینیک هماهنگ کنید؛ این فهرست فقط نسخهٔ همین مرورگر است.'
                      : 'To cancel this request, contact the clinic; this list is only the copy in this browser.'}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/*
        The profile is rendered into the body, not here.

        This section sits inside <main>, which carries z-index 10, so a z-50
        dialog inside it still painted under the site's z-40 header and its z-40
        phone navigation: on a phone the bottom bar covered the card's own
        buttons, and a tap on one of them landed on the navigation instead.
      */}
      {open &&
        createPortal(
        <div
          data-print-root="profile"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-md sm:items-center sm:p-4"
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="therapist-profile-title"
            tabIndex={-1}
            data-print-sheet="profile"
            className="spatial-glass max-h-[92vh] max-h-[92dvh] w-full max-w-2xl touch-pan-y overflow-y-auto overscroll-contain rounded-t-3xl p-5 [-webkit-overflow-scrolling:touch] focus:outline-none sm:max-h-[88vh] sm:rounded-3xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                {/* The large portrait belongs to the profile step only: the
                    booking steps need the calendar on screen without scrolling. */}
                {step === 0 && (
                  <Portrait name={open.nameFa} photoUrl={open.photoUrl} variant="profile" />
                )}
                <div className="min-w-0">
                  {isPinned(open) && (
                    <p className="mb-1 inline-flex items-center gap-1.5 rounded-full bg-sky-200/95 px-2.5 py-1 text-xs font-semibold text-slate-950">
                      <Sparkles aria-hidden="true" className="h-3.5 w-3.5" />
                      {fa ? 'پروفایل ویژهٔ مرکز' : 'Featured profile'}
                    </p>
                  )}
                  <h3 id="therapist-profile-title" className="font-display text-lg font-semibold text-slate-50">
                    {open.nameFa}
                  </h3>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                    {open.degrees.map((degree) => DEGREE_FA[degree]).join(' · ')}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  aria-pressed={isSaved(open.id)}
                  onClick={() => toggleSaved(open.id)}
                  aria-label={
                    fa
                      ? isSaved(open.id)
                        ? `حذف ${open.nameFa} از کوتاه‌فهرست`
                        : `ذخیرهٔ ${open.nameFa} در کوتاه‌فهرست`
                      : isSaved(open.id)
                        ? `Remove ${open.nameFa} from the shortlist`
                        : `Save ${open.nameFa} to the shortlist`
                  }
                  className="inline-flex h-11 w-11 items-center justify-center rounded-full text-sky-100 hover:bg-white/10"
                >
                  {isSaved(open.id) ? (
                    <BookmarkCheck aria-hidden="true" className="h-4 w-4" />
                  ) : (
                    <Bookmark aria-hidden="true" className="h-4 w-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenId(null);
                    resetFlow();
                  }}
                  aria-label={fa ? 'بستن پروفایل' : 'Close profile'}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-white/10"
                >
                  <X aria-hidden="true" className="h-4 w-4 text-slate-200" />
                </button>
              </div>
            </div>

            {/*
              The long profile details appear at the profile step only.

              On a phone they pushed the calendar down to y 679 in an 852 pt
              screen, so the month was below the fold and the panel's own scroll
              container is the glass surface — which iOS Safari does not scroll
              when it carries a backdrop-filter. The booking steps show a compact
              summary instead, so the month, its days and its month buttons are
              on screen without any scrolling at all.
            */}
            {step === 0 && (
              <div className="mt-4 space-y-3 text-xs leading-relaxed text-slate-300">
                {open.rolesFa.length > 0 && (
                  <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
                    <p className="font-semibold text-slate-100">{fa ? 'نقش‌های حرفه‌ای' : 'Professional roles'}</p>
                    <ul className="mt-1.5 list-disc space-y-1 ps-5">
                      {open.rolesFa.map((role) => (
                        <li key={role}>{role}</li>
                      ))}
                    </ul>
                  </section>
                )}
                <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
                  <p className="font-semibold text-slate-100">{fa ? 'حوزهٔ تخصص' : 'Areas of expertise'}</p>
                  {open.specialtiesFa.length > 0 ? (
                    <ul className="mt-1.5 flex flex-wrap gap-1.5">
                      {open.specialtiesFa.map((item) => (
                        <li
                          key={item}
                          className="rounded-lg border border-white/15 bg-white/[0.05] px-2 py-1 text-xs text-slate-200"
                        >
                          {item}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1.5">
                      {fa ? 'تخصص در منبع ذکر نشده است.' : 'No speciality stated in the source.'}
                    </p>
                  )}
                </section>
                <section className="rounded-2xl border border-emerald-300/25 bg-emerald-300/[0.07] p-3.5 text-emerald-50/90">
                  <p className="inline-flex items-center gap-1.5 font-semibold text-emerald-100">
                    <ShieldCheck aria-hidden="true" className="h-4 w-4" />
                    {fa ? 'مجوزهای ذکرشده در منبع' : 'Credentials stated in the source'}
                  </p>
                  <p className="mt-1.5">
                    {open.credentials.length > 0
                      ? open.credentials.map((code) => CREDENTIAL_FA[code]).join(' · ')
                      : fa ? 'در منبع ذکر نشده است.' : 'Not stated in the source.'}
                  </p>
                </section>
                {/* The photograph itself: recorded, and shown once the centre allows it. */}
                <p className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5">
                  {portraitNoteText(open.id, fa)}
                </p>
                <div className="rounded-2xl border border-amber-300/30 bg-amber-300/[0.08] p-3.5 text-amber-100">
                  <p className="font-semibold">{fa ? 'نیازمند تأیید از کلینیک' : 'Needs confirmation from the clinic'}</p>
                  <p className="mt-1">{MISSING_FIELDS_FA.join(' · ')}</p>
                </div>
                <a
                  href={open.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="liquid-pill inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-medium text-sky-100 hover:bg-white/15"
                >
                  <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
                  {fa ? 'صفحهٔ رسمی این همکار در منبع' : 'This colleague’s official source'}
                </a>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => void shareProfile(open)}
                    className="liquid-pill inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-medium text-slate-100 hover:bg-white/15"
                  >
                    <Share2 aria-hidden="true" className="h-3.5 w-3.5" />
                    {fa ? 'اشتراک‌گذاری' : 'Share'}
                  </button>
                  <button
                    type="button"
                    onClick={printProfile}
                    className="liquid-pill inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-medium text-slate-100 hover:bg-white/15"
                  >
                    <Printer aria-hidden="true" className="h-3.5 w-3.5" />
                    {fa ? 'چاپ پروفایل' : 'Print profile'}
                  </button>
                  <button
                    type="button"
                    onClick={() => openCompare(open.id)}
                    className="liquid-pill inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-medium text-slate-100 hover:bg-white/15"
                  >
                    <ArrowLeftRight aria-hidden="true" className="h-3.5 w-3.5" />
                    {fa ? 'مقایسه' : 'Compare'}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => openRoomForProfile(open)}
                  data-testid="profile-open-room"
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-sky-200/15 px-3 text-xs font-semibold text-sky-100 hover:bg-sky-200/25"
                >
                  <MessageCircleHeart aria-hidden="true" className="h-3.5 w-3.5" />
                  {roomForTherapist(open)
                    ? fa
                      ? 'گفت‌وگو در اتاق مرتبط کلینیک'
                      : 'Talk in the matching clinic room'
                    : fa
                      ? 'گفت‌وگو با همراه عمومی'
                      : 'Talk with the general companion'}
                </button>
                <p className="text-[11px] leading-relaxed text-slate-400">
                  {fa
                    ? 'پروفایل بسته می‌شود و گفت‌وگوی همان اتاق باز می‌شود؛ پیام‌های قبلی همان اتاق می‌مانند و چیزی از این پروفایل به پیام فرستاده نمی‌شود.'
                    : 'The profile closes and that room’s conversation opens; earlier messages in the room stay, and nothing from this profile is sent as a message.'}
                </p>
                {shareStatus !== 'idle' && (
                  <p role="status" className="text-xs leading-relaxed text-slate-300">
                    {shareStatus === 'copied'
                      ? fa
                        ? 'خلاصهٔ پروفایل در حافظه کپی شد.'
                        : 'The profile summary was copied.'
                      : fa
                        ? 'اشتراک‌گذاری ممکن نشد؛ می‌توانید صفحهٔ رسمی این همکار را باز کنید.'
                        : 'Sharing did not work; you can open this colleague’s official source.'}
                  </p>
                )}
              </div>
            )}

            {step === 0 && open.category === 'clinical' && (
              <button
                type="button"
                onClick={() => setStep(1)}
                className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-sky-200 text-sm font-semibold text-slate-950 hover:bg-sky-100"
              >
                <CalendarDays aria-hidden="true" className="h-4 w-4" />
                {fa ? 'درخواست وقت مشاوره' : 'Request an appointment'}
              </button>
            )}

            {step === 1 && (
              <div className="mt-4 space-y-3 border-t border-white/10 pt-4">
                <p className="text-xs font-semibold text-slate-100">{fa ? '۱. نوع مشاوره' : '1. Consultation type'}</p>
                <div className="flex flex-wrap gap-2">
                  {(['in-person', 'online'] as const).map((option) => (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={bookingMode === option}
                      onClick={() => setBookingMode(option)}
                      className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-medium ${bookingMode === option ? 'bg-emerald-200 text-slate-950' : 'liquid-pill text-slate-200'}`}
                    >
                      {option === 'in-person' ? (
                        <MapPin aria-hidden="true" className="h-3.5 w-3.5" />
                      ) : (
                        <Video aria-hidden="true" className="h-3.5 w-3.5" />
                      )}
                      {option === 'in-person' ? (fa ? 'حضوری' : 'In person') : fa ? 'آنلاین' : 'Online'}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-slate-400">
                  {fa
                    ? 'مرکز در صفحهٔ رسمی خود مشاورهٔ حضوری، تلفنی و آنلاین را اعلام کرده است. پذیرش نهایی نوع مشاوره با کلینیک است.'
                    : 'The centre states in-person, telephone and online consultation on its official page. The final mode is confirmed by the clinic.'}
                </p>
                <p className="text-xs font-semibold text-slate-100">{fa ? '۲. تاریخ (شمسی)' : '2. Date (Jalali)'}</p>
                <JalaliCalendar value={date} onSelect={setDate} fa={fa} />
                <p className="text-xs font-semibold text-slate-100">{fa ? '۳. بازهٔ زمانی دلخواه' : '3. Preferred time window'}</p>
                <div className="flex flex-wrap gap-2">
                  {WINDOWS.map((option) => (
                    <button
                      key={option.fa}
                      type="button"
                      aria-pressed={windowSlot === option.fa}
                      onClick={() => setWindowSlot(option.fa)}
                      className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs ${windowSlot === option.fa ? 'bg-sky-200 text-slate-950' : 'liquid-pill text-slate-200'}`}
                    >
                      <Clock aria-hidden="true" className="h-3.5 w-3.5" />
                      {windowLabel(option.fa, fa)}
                    </button>
                  ))}
                </div>
                <p className="rounded-xl border border-amber-300/30 bg-amber-300/[0.08] p-3 text-xs leading-relaxed text-amber-100">
                  {fa
                    ? 'این بازه‌ها «زمان آزاد تأییدشده» نیستند؛ فقط بازهٔ دلخواه شما را ثبت می‌کنند تا کلینیک آن را تأیید کند.'
                    : 'These windows are not confirmed free slots. They record the window you prefer, for the clinic to confirm.'}
                </p>
                <button
                  type="button"
                  disabled={!date}
                  onClick={() => setStep(2)}
                  className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-sky-200 text-sm font-semibold text-slate-950 disabled:opacity-45"
                >
                  {fa ? 'ادامه' : 'Continue'}
                </button>
              </div>
            )}

            {step === 2 && (
              <div className="mt-4 space-y-3 border-t border-white/10 pt-4">
                <p className="text-xs font-semibold text-slate-100">{fa ? '۴. نام و شمارهٔ همراه' : '4. Your name and mobile'}</p>
                <label htmlFor="booking-name" className="sr-only">
                  {fa ? 'نام و نام خانوادگی' : 'Full name'}
                </label>
                <input
                  id="booking-name"
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  placeholder={fa ? 'نام و نام خانوادگی' : 'Full name'}
                  className="h-11 w-full min-w-0 rounded-2xl border border-white/15 bg-white/5 px-3 text-sm text-slate-100 placeholder:text-slate-400 focus:border-sky-300/60 focus:outline-none"
                />
                <label htmlFor="booking-mobile" className="sr-only">
                  {fa ? 'شمارهٔ همراه' : 'Mobile number'}
                </label>
                <input
                  id="booking-mobile"
                  inputMode="tel"
                  value={mobile}
                  onChange={(event) => setMobile(event.target.value)}
                  placeholder={fa ? '۰۹xxxxxxxxx' : '09xxxxxxxxx'}
                  className="h-11 w-full min-w-0 rounded-2xl border border-white/15 bg-white/5 px-3 text-sm text-slate-100 placeholder:text-slate-400 focus:border-sky-300/60 focus:outline-none"
                />
                <p className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs text-slate-300">
                  {open.nameFa} · {bookingMode === 'in-person' ? (fa ? 'حضوری' : 'In person') : fa ? 'آنلاین' : 'Online'}
                  {' · '}
                  {date} · {windowLabel(windowSlot, fa)}
                </p>
                <p className="text-xs leading-relaxed text-slate-400">
                  {fa
                    ? 'فقط همین چند مورد پرسیده می‌شود: هیچ اطلاعات سلامت روان در این فرم ذخیره نمی‌شود.'
                    : 'Only these fields are asked: no mental-health information is stored in this form.'}
                </p>
                {problem && (
                  <p role="alert" className="text-xs text-amber-200">
                    {problem}
                  </p>
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/15 text-xs text-slate-200"
                  >
                    <ChevronLeft aria-hidden="true" className="h-4 w-4" />
                    {fa ? 'بازگشت' : 'Back'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void submit()}
                    className="inline-flex min-h-[44px] flex-[2] items-center justify-center rounded-xl bg-emerald-200 text-sm font-semibold text-slate-950"
                  >
                    {fa ? 'ثبت درخواست' : 'Submit request'}
                  </button>
                </div>
              </div>
            )}

            {step === 3 && receipt && (
              <div className="mt-4 space-y-3 border-t border-white/10 pt-4" role="status">
                <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-200">
                  <CheckCircle2 aria-hidden="true" className="h-4 w-4" />
                  {fa ? 'درخواست شما ثبت شد' : 'Your request was recorded'}
                </p>
                <p className="font-mono text-sm text-sky-100">{receipt.reference}</p>
                <p
                  data-testid="booking-receipt-status"
                  className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-medium ${
                    receipt.status === 'confirmed'
                      ? 'bg-emerald-300/20 text-emerald-100'
                      : receipt.status === 'cancelled'
                        ? 'bg-rose-300/20 text-rose-100'
                        : 'bg-amber-300/15 text-amber-100'
                  }`}
                >
                  {receipt.status === 'confirmed'
                    ? fa
                      ? 'تأییدشده'
                      : 'Confirmed'
                    : receipt.status === 'cancelled'
                      ? fa
                        ? 'لغوشده'
                        : 'Cancelled'
                      : fa
                        ? 'در انتظار تأیید'
                        : 'Awaiting confirmation'}
                </p>
                <p className="rounded-xl border border-amber-300/30 bg-amber-300/[0.08] p-3 text-xs leading-relaxed text-amber-100">
                  {receipt.delivery === 'sent-to-clinic'
                    ? fa
                      ? 'این یک «درخواست» است، نه وقت تأییدشده. درخواست به سرویس کلینیک رسید و تا تأیید کلینیک در انتظار است.'
                      : 'This is a request, not a confirmed appointment. The clinic service received it and it awaits the clinic’s confirmation.'
                    : fa
                      ? 'این یک «درخواست» است، نه وقت تأییدشده. سرویس کلینیک در دسترس نبود؛ این درخواست فقط در همین مرورگر ذخیره شده و به کلینیک نرسیده است.'
                      : 'This is a request, not a confirmed appointment. The clinic service was not available, so this request is stored only in this browser and has not reached the clinic.'}
                </p>
                {receipt.delivery === 'sent-to-clinic' && (
                  <button
                    type="button"
                    onClick={refreshReceiptStatus}
                    disabled={statusBusy}
                    data-testid="booking-check-status"
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-sky-200/15 text-xs font-semibold text-sky-100 hover:bg-sky-200/25 disabled:opacity-40"
                  >
                    {statusBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
                    <span>{fa ? 'بررسی وضعیت با کلینیک' : 'Check status with the clinic'}</span>
                  </button>
                )}
                {statusNote && (
                  <p role="status" data-testid="booking-status-note" className="text-xs text-amber-200">
                    {statusNote}
                  </p>
                )}
                {receipt.status !== 'cancelled' && (
                  <button
                    type="button"
                    onClick={addReceiptToCalendar}
                    data-testid="booking-add-calendar"
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-300/20 text-xs font-semibold text-emerald-100 hover:bg-emerald-300/30"
                  >
                    <CalendarDays aria-hidden="true" className="h-3.5 w-3.5" />
                    <span>
                      {receipt.status === 'confirmed'
                        ? fa
                          ? 'افزودن نوبت به تقویم'
                          : 'Add appointment to calendar'
                        : fa
                          ? 'افزودن به تقویم (در انتظار تأیید)'
                          : 'Add to calendar (awaiting confirmation)'}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setOpenId(null);
                    resetFlow();
                  }}
                  className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-sky-200 text-sm font-semibold text-slate-950"
                >
                  {fa ? 'بستن' : 'Close'}
                </button>
              </div>
            )}
          </div>
        </div>,
        document.body,
      )}

      {compareOpen &&
        createPortal(
          <div className="fixed inset-0 z-50 overflow-y-auto bg-[#070b14]/95 p-4 backdrop-blur-xl sm:p-6">
            <div
              ref={compareRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="compare-title"
              tabIndex={-1}
              data-testid="compare-panel"
              className="relative mx-auto max-w-4xl space-y-5 rounded-3xl border border-white/12 bg-[#0b1220]/90 p-4 shadow-2xl focus:outline-none sm:p-6"
            >
              <button
                type="button"
                onClick={() => setCompareOpen(false)}
                aria-label={fa ? 'بستن مقایسه' : 'Close comparison'}
                className="absolute start-3 top-3 inline-flex h-11 w-11 items-center justify-center rounded-full text-slate-200 hover:bg-white/10 sm:start-5 sm:top-5"
              >
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
              <h2
                id="compare-title"
                className="px-12 text-center font-display text-lg font-semibold text-slate-50 sm:text-2xl"
              >
                {fa ? 'مقایسهٔ دو همکار' : 'Compare two colleagues'}
              </h2>
              <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-2 sm:gap-4">
                {renderCompareColumn(0)}
                <button
                  type="button"
                  onClick={swapCompare}
                  aria-label={fa ? 'جابه‌جایی دو همکار' : 'Swap the two colleagues'}
                  className="liquid-pill mt-16 inline-flex h-11 w-11 items-center justify-center rounded-full text-sky-100 hover:bg-white/15"
                >
                  <ArrowLeftRight aria-hidden="true" className="h-4 w-4" />
                </button>
                {renderCompareColumn(1)}
              </div>
              {compareRows.length > 0 && (
                <div className="space-y-2">
                  {compareRows.map((row, index) => (
                    <div
                      key={row.id}
                      data-testid={`compare-row-${row.id}`}
                      className={`grid grid-cols-1 gap-2 rounded-2xl border border-white/10 p-3 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)_minmax(0,1fr)] sm:items-start ${
                        index % 2 === 0 ? 'bg-white/[0.04]' : 'bg-white/[0.02]'
                      }`}
                    >
                      <p className="text-xs font-semibold text-slate-400">{row.label}</p>
                      {[row.a, row.b].map((value, side) => (
                        <div key={side} className="min-w-0 text-xs leading-relaxed text-slate-200">
                          {value ? (
                            <span>{value}</span>
                          ) : (
                            <span className="inline-flex rounded-lg border border-amber-300/30 bg-amber-300/[0.08] px-2.5 py-1 text-amber-100">
                              {missingFactLabel(fa)}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              )}
              <button
                type="button"
                onClick={() => setCompareOpen(false)}
                className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-sky-200 text-sm font-semibold text-slate-950 hover:bg-sky-100"
              >
                {fa ? 'بازگشت به فهرست' : 'Back to the directory'}
              </button>
            </div>
          </div>,
          document.body,
        )}
    </section>
  );
}

/** A few of the next days, as Jalali labels, for the calendar's quick picks. */
export const NEXT_DAYS_FA = nextDays(7).map((date) => formatJalali(date));
