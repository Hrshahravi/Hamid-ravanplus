import { THERAPIST_LIST } from '../src/data/therapists.ts';
import { buildTherapistDirectorySeedSql } from '../server/therapistProvisioning.ts';

/*
 * Prints idempotent therapist directory rows for D1.
 *
 * These rows have an empty access-code hash so any listed colleague can be
 * chosen for a consented case-summary share. Portal sign-in still requires the
 * colleague's real access code to be provisioned with scripts/provisionTherapist.ts.
 * INSERT OR IGNORE never overwrites a provisioned hash.
 */
process.stdout.write(`${buildTherapistDirectorySeedSql(THERAPIST_LIST)}\n`);
