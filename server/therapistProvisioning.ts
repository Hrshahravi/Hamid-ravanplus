import { createHash } from 'node:crypto';
import { THERAPIST_LIST } from '../src/data/therapists';

/*
 * Secure therapist access-code provisioning.
 *
 * The clinic gives one colleague their access code; this module turns it into
 * the row the Worker's therapist login checks. The code is read from the
 * environment or stdin by the provisioning script, hashed with SHA-256 and
 * never written to a file, a log line or the repository. The inserted row holds
 * only the hash, exactly as `worker/index.ts` compares it.
 */
export interface TherapistProvisioningInput {
  id: string;
  displayName: string;
  directoryId: string;
}

export type ProvisioningValidation =
  | { ok: true; input: TherapistProvisioningInput }
  | { ok: false; problem: string };

const clean = (value: unknown, max: number): string | null => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= max ? trimmed : null;
};

/**
 * Only a colleague the public directory lists can be provisioned, and the name
 * stored is the clinic's own name from that directory. Nothing is invented.
 */
export function validateTherapistProvisioning(value: unknown): ProvisioningValidation {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { ok: false, problem: 'A therapist id is required.' };
  }
  const record = value as Record<string, unknown>;
  const id = clean(record.id, 64);
  if (!id) return { ok: false, problem: 'A therapist id of at most 64 characters is required.' };
  const therapist = THERAPIST_LIST.find((item) => item.id === id);
  if (!therapist) {
    return { ok: false, problem: 'That id is not a therapist in the public directory.' };
  }
  const directoryId = clean(record.directoryId ?? id, 64);
  if (!directoryId || directoryId !== id) {
    return { ok: false, problem: 'The directory id must be the same as the therapist id.' };
  }
  const displayName = clean(record.displayName ?? therapist.nameFa, 120);
  if (!displayName || displayName !== therapist.nameFa) {
    return { ok: false, problem: 'The display name must be the clinic’s own name for this colleague.' };
  }
  return { ok: true, input: { id, displayName, directoryId } };
}

/** The code must be strong enough to be a clinic access code; it is trimmed once. */
export function normalizeAccessCode(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const code = value.trim();
  if (code.length < 12 || code.length > 200) return null;
  if (/[\u0000-\u001f\u007f]/.test(code)) return null;
  return code;
}

export function hashAccessCode(code: string): string {
  return createHash('sha256').update(code, 'utf8').digest('hex');
}

/** One SQL literal, safe for an apostrophe or a backslash in a name or id. */
export function sqlLiteral(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

/**
 * Idempotent rows for every clinical colleague in the public directory.
 *
 * A row with an empty access-code hash lets a visitor share a summary with
 * that colleague right away, while therapist portal sign-in still needs the
 * colleague's provisioned code. The real provisioning upsert replaces this
 * row later with the same id and the real hash.
 */
export function buildTherapistDirectorySeedSql(
  therapists: { id: string; nameFa: string }[],
): string {
  return therapists
    .map((therapist) => {
      const id = sqlLiteral(therapist.id);
      const name = sqlLiteral(therapist.nameFa);
      return (
        `INSERT OR IGNORE INTO therapists (id, display_name, directory_id, access_code_hash, created_at) ` +
        `VALUES (${id}, ${name}, ${id}, '', CAST(strftime('%s','now') AS INTEGER) * 1000);`
      );
    })
    .join('\n');
}

/**
 * The idempotent upsert: provisioning the same colleague again replaces their
 * hash, so a lost code can be rotated without deleting their shares.
 */
export function buildTherapistProvisioningSql(
  input: TherapistProvisioningInput,
  accessCode: string,
): string {
  const code = normalizeAccessCode(accessCode);
  if (!code) throw new Error('The access code must be 12 to 200 printable characters.');
  const hash = hashAccessCode(code);
  return [
    'INSERT OR REPLACE INTO therapists (id, display_name, directory_id, access_code_hash, created_at)',
    `VALUES (${sqlLiteral(input.id)}, ${sqlLiteral(input.displayName)}, ${sqlLiteral(input.directoryId)}, ${sqlLiteral(hash)}, CAST(strftime('%s','now') AS INTEGER) * 1000);`,
  ].join(' ');
}
