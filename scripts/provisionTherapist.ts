import { readFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import {
  buildTherapistProvisioningSql,
  normalizeAccessCode,
  validateTherapistProvisioning,
} from '../server/therapistProvisioning.ts';

/*
 * Provision one therapist's access code without putting the code in argv or a log.
 *
 * Usage:
 *   THERAPIST_ACCESS_CODE=... npx tsx scripts/provisionTherapist.ts --id hatami
 *   npx tsx scripts/provisionTherapist.ts --id hatami < /secure/code
 *   npx tsx scripts/provisionTherapist.ts --id hatami --out therapist.sql < code
 *
 * The script prints the SQL file path, never the code. The SQL holds only the
 * SHA-256 hash; the clinic runs it against the authenticated D1 database.
 */
const args = process.argv.slice(2);
const valueOf = (name: string): string | undefined => {
  const index = args.indexOf(`--${name}`);
  if (index === -1 || index + 1 >= args.length) return undefined;
  return args[index + 1];
};

const id = valueOf('id');
const out = valueOf('out') ?? '';
const checked = validateTherapistProvisioning({ id });
if (!checked.ok) {
  console.error(`therapist provisioning: ${checked.problem}`);
  process.exit(1);
}

let rawCode = process.env.THERAPIST_ACCESS_CODE;
if (!rawCode) {
  try {
    rawCode = readFileSync(0, 'utf8');
  } catch {
    rawCode = '';
  }
}
const accessCode = normalizeAccessCode(rawCode);
if (!accessCode) {
  console.error(
    'therapist provisioning: set THERAPIST_ACCESS_CODE or pipe the code on stdin (12 to 200 printable characters).',
  );
  process.exit(1);
}

const sql = buildTherapistProvisioningSql(checked.input, accessCode);
if (out) {
  writeFileSync(out, `${sql}\n`, { mode: 0o600 });
  console.log(`therapist provisioning: wrote ${out} for ${checked.input.id} (hash only; the code was not printed).`);
} else {
  console.log(sql);
}
