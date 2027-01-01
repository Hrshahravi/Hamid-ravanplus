import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';

/*
 * The production D1 schema and its migration safety.
 *
 * worker/schema.sql is the single idempotent migration applied by the Worker
 * deploy workflow before uploading. These tests run it against an in-memory
 * SQLite database twice to prove it creates the complete schema, keeps existing
 * rows, and enforces the ownership and status constraints the Worker relies on.
 */
const schema = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');

const EXPECTED_TABLES = [
  'account_merge_requests',
  'account_merges',
  'booking_requests',
  'case_shares',
  'case_summaries',
  'conversations',
  'messages',
  'profiles',
  'sessions',
  'share_access_log',
  'therapist_sessions',
  'therapists',
  'users',
];

const EXPECTED_INDEXES = [
  'booking_requests_created',
  'booking_requests_status',
  'case_shares_therapist',
  'case_shares_user',
  'case_summary_version',
  'conversations_user',
  'messages_conversation',
  'messages_user',
  'sessions_user',
];

test('worker/schema.sql creates every persistence table and index', () => {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(schema);
  const tables = (
    sqlite
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
      .all() as { name: string }[]
  ).map((row) => row.name);
  assert.deepEqual(tables, EXPECTED_TABLES);

  const indexes = (
    sqlite
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'index' AND name NOT LIKE 'sqlite_%' ORDER BY name",
      )
      .all() as { name: string }[]
  ).map((row) => row.name);
  assert.deepEqual(indexes, EXPECTED_INDEXES);

  const profileColumns = (
    sqlite.prepare('PRAGMA table_info(profiles)').all() as { name: string }[]
  ).map((column) => column.name);
  for (const column of [
    'user_id',
    'nickname',
    'age_range',
    'marital_status',
    'education',
    'occupation',
    'family',
    'reason',
    'goals',
    'previous_treatment',
    'medication',
    'communication',
    'updated_at',
  ]) {
    assert.ok(profileColumns.includes(column), `profiles.${column} exists`);
  }
});

test('the schema migration is idempotent and preserves stored rows', () => {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(schema);
  const now = 1_700_000_000_000;
  sqlite
    .prepare('INSERT INTO users (id, created_at) VALUES (?, ?)')
    .run('anon_existing', now);
  sqlite
    .prepare(
      'INSERT INTO sessions (token_hash, user_id, created_at, expires_at, last_seen_at) VALUES (?, ?, ?, ?, ?)',
    )
    .run('a'.repeat(64), 'anon_existing', now, now + 1000, now);
  sqlite
    .prepare('INSERT INTO profiles (user_id, nickname, updated_at) VALUES (?, ?, ?)')
    .run('anon_existing', 'مهتاب', now);
  sqlite
    .prepare(
      'INSERT INTO conversations (id, user_id, room, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
    )
    .run('conv_existing', 'anon_existing', 'anxiety-stress', now, now);

  // Reapplying the migration on every deploy must never drop data.
  sqlite.exec(schema);
  const user = sqlite.prepare('SELECT id FROM users WHERE id = ?').get('anon_existing') as
    | { id: string }
    | undefined;
  const profile = sqlite.prepare('SELECT nickname FROM profiles WHERE user_id = ?').get(
    'anon_existing',
  ) as { nickname: string } | undefined;
  const conversation = sqlite
    .prepare('SELECT room FROM conversations WHERE id = ?')
    .get('conv_existing') as { room: string } | undefined;
  assert.equal(user?.id, 'anon_existing');
  assert.equal(profile?.nickname, 'مهتاب');
  assert.equal(conversation?.room, 'anxiety-stress');
});

test('ownership, message, share and booking constraints are enforced by the schema', () => {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(schema);
  const now = 1_700_000_000_000;
  sqlite.prepare('INSERT INTO users (id, created_at) VALUES (?, ?)').run('anon_owner', now);
  sqlite
    .prepare(
      'INSERT INTO conversations (id, user_id, room, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
    )
    .run('conv_1', 'anon_owner', 'anxiety-stress', now, now);

  // A message sender is restricted to the two known roles.
  assert.throws(() =>
    sqlite
      .prepare(
        'INSERT INTO messages (id, conversation_id, user_id, sender, text, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .run('m_bad', 'conv_1', 'anon_owner', 'system', 'text', now),
  );
  sqlite
    .prepare(
      'INSERT INTO messages (id, conversation_id, user_id, sender, source, text, room, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    )
    .run('m_ok', 'conv_1', 'anon_owner', 'user', null, 'سلام', 'anxiety-stress', now);

  // Case records are private by user and version numbers are unique per user.
  const insertCase = sqlite.prepare(
    `INSERT INTO case_summaries
       (id, user_id, version, created_at, source_message_count, user_reported, ai_interpretation, generated_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  insertCase.run('case_1', 'anon_owner', 1, now, 1, '[]', '{}', 'petros-auto');
  assert.throws(() =>
    insertCase.run('case_2', 'anon_owner', 1, now, 1, '[]', '{}', 'petros-auto'),
  );

  // A booking's mode and status are restricted.
  assert.throws(() =>
    sqlite
      .prepare(
        `INSERT INTO booking_requests
           (reference, therapist_id, therapist_name_fa, mode, date, window, status, created_at, updated_at, contact)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run('RP-2026-1001', 'hatami', 'منیره حاتمی', 'phone', '1405/09/22', '۹ تا ۱۱', 'pending-confirmation', 'now', 'now', 'sealed'),
  );
  assert.throws(() =>
    sqlite
      .prepare(
        `INSERT INTO booking_requests
           (reference, therapist_id, therapist_name_fa, mode, date, window, status, created_at, updated_at, contact)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run('RP-2026-1002', 'hatami', 'منیره حاتمی', 'online', '1405/09/22', '۹ تا ۱۱', 'unknown', 'now', 'now', 'sealed'),
  );
  sqlite
    .prepare(
      `INSERT INTO booking_requests
         (reference, therapist_id, therapist_name_fa, mode, date, window, status, created_at, updated_at, contact)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run('RP-2026-1003', 'hatami', 'منیره حاتمی', 'online', '1405/09/22', '۹ تا ۱۱', 'pending-confirmation', 'now', 'now', 'sealed');
});
