import type { Therapist } from '../data/therapists';
import { CREDENTIAL_FA, DEGREE_FA } from '../data/therapists';

/*
 * Small, pure helpers for the directory's local tools.
 *
 * The shortlist stores therapist ids only, so a saved colleague always reflects
 * the current record. The share text carries only what the clinic states, and
 * every link opens the directory with that colleague's profile in view.
 */
export const SHORTLIST_KEY = 'ravanplus.support.shortlist.v1';

export function missingFactLabel(fa: boolean): string {
  return fa ? 'نیازمند تأیید از کلینیک' : 'Needs confirmation from the clinic';
}

/** Parse a stored shortlist, keeping only known clinical colleague ids once. */
export function parseShortlist(raw: string | null, validIds: readonly string[]): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid = new Set(validIds);
    const seen = new Set<string>();
    const ids: string[] = [];
    for (const value of parsed) {
      if (typeof value !== 'string' || !valid.has(value) || seen.has(value)) continue;
      seen.add(value);
      ids.push(value);
    }
    return ids;
  } catch {
    return [];
  }
}

export function readShortlist(validIds: readonly string[]): string[] {
  try {
    return parseShortlist(window.localStorage.getItem(SHORTLIST_KEY), validIds);
  } catch {
    return [];
  }
}

export function writeShortlist(ids: readonly string[]): void {
  try {
    window.localStorage.setItem(SHORTLIST_KEY, JSON.stringify([...new Set(ids)]));
  } catch {
    // A blocked storage keeps the shortlist in memory for this visit only.
  }
}

export function toggleShortlist(ids: readonly string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id];
}

/** The colleague a shared `#/pathways/<id>` link opens, when the id is real. */
export function therapistIdFromHash(hash: string, validIds: readonly string[]): string | null {
  const match = /^#\/pathways\/([^/?#]+)\/?$/.exec(hash);
  if (!match) return null;
  let id = '';
  try {
    id = decodeURIComponent(match[1]);
  } catch {
    return null;
  }
  return validIds.includes(id) ? id : null;
}

/** A share link to the directory with that colleague's profile open. */
export function shareUrlFor(id: string, href: string): string {
  const url = new URL(href);
  url.search = '';
  url.hash = `#/pathways/${encodeURIComponent(id)}`;
  return url.toString();
}

/**
 * The honest share summary: the name, the roles and areas the clinic states,
 * and the link back to the profile. No contact details that are unconfirmed.
 */
export function shareTextFor(therapist: Therapist, fa: boolean, url: string): string {
  const lines = [fa ? 'پروفایل درمانگر در روان‌پلاس' : 'Therapist profile on RavanPlus', therapist.nameFa];
  if (therapist.rolesFa.length > 0) {
    lines.push(`${fa ? 'نقش‌ها' : 'Roles'}: ${therapist.rolesFa.join(' · ')}`);
  }
  if (therapist.specialtiesFa.length > 0) {
    lines.push(
      `${fa ? 'حوزه‌های تخصص' : 'Areas of expertise'}: ${therapist.specialtiesFa.join(' · ')}`,
    );
  }
  lines.push(url);
  return lines.join('\n');
}

export interface CompareRow {
  id: 'credentials' | 'degrees' | 'roles' | 'specialties' | 'in-person' | 'online';
  label: string;
  a: string | null;
  b: string | null;
}

const statedMode = (value: 'stated' | 'not-stated', fa: boolean, label: string): string | null =>
  value === 'stated' ? `${label}${fa ? ' — اعلام‌شده' : ' — stated'}` : null;

/** One row per stated fact; a fact the clinic leaves out stays null. */
export function compareRowsFor(a: Therapist, b: Therapist, fa: boolean): CompareRow[] {
  const credentials = (therapist: Therapist) =>
    therapist.credentials.length > 0
      ? therapist.credentials.map((code) => CREDENTIAL_FA[code]).join(' · ')
      : null;
  const degrees = (therapist: Therapist) =>
    therapist.degrees.length > 0
      ? therapist.degrees.map((degree) => DEGREE_FA[degree]).join(' · ')
      : null;
  const roles = (therapist: Therapist) =>
    therapist.rolesFa.length > 0 ? therapist.rolesFa.join(' · ') : null;
  const specialties = (therapist: Therapist) =>
    therapist.specialtiesFa.length > 0 ? therapist.specialtiesFa.join(' · ') : null;
  const inPerson = (therapist: Therapist) =>
    statedMode(therapist.inPerson, fa, fa ? 'حضوری' : 'In person');
  const online = (therapist: Therapist) =>
    statedMode(therapist.online, fa, fa ? 'آنلاین' : 'Online');
  const list: Array<{
    id: CompareRow['id'];
    label: string;
    read: (therapist: Therapist) => string | null;
  }> = [
    { id: 'credentials', label: fa ? 'مجوزهای ذکرشده' : 'Credential', read: credentials },
    { id: 'degrees', label: fa ? 'مدرک تحصیلی' : 'Degree', read: degrees },
    { id: 'roles', label: fa ? 'نقش‌های حرفه‌ای' : 'Roles', read: roles },
    { id: 'specialties', label: fa ? 'حوزه‌های تخصص' : 'Areas of expertise', read: specialties },
    { id: 'in-person', label: fa ? 'حضوری' : 'In person', read: inPerson },
    { id: 'online', label: fa ? 'آنلاین' : 'Online', read: online },
  ];
  return list.map((row) => ({ id: row.id, label: row.label, a: row.read(a), b: row.read(b) }));
}
