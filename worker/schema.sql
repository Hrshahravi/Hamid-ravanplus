-- RavanPlus anonymous-first accounts. Every statement is idempotent so the
-- deploy can apply it again without losing a row that already exists.
-- No table holds a name or a phone number of a visitor. An anonymous visitor
-- has only an opaque id; an e-mail exists only after the visitor links a
-- Google account.

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  google_sub TEXT UNIQUE,
  email TEXT,
  name TEXT,
  created_at INTEGER NOT NULL,
  linked_at INTEGER
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS therapist_sessions (
  token_hash TEXT PRIMARY KEY,
  therapist_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS profiles (
  user_id TEXT PRIMARY KEY,
  nickname TEXT,
  age_range TEXT,
  gender TEXT,
  marital_status TEXT,
  education TEXT,
  occupation TEXT,
  family TEXT,
  reason TEXT,
  goals TEXT,
  previous_treatment TEXT,
  medication TEXT,
  communication TEXT,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS conversations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  room TEXT,
  title TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS conversations_user ON conversations(user_id, updated_at);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  sender TEXT NOT NULL CHECK (sender IN ('user', 'companion')),
  source TEXT,
  text TEXT NOT NULL,
  room TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS messages_conversation ON messages(conversation_id, created_at);
CREATE INDEX IF NOT EXISTS messages_user ON messages(user_id, created_at);

CREATE TABLE IF NOT EXISTS case_summaries (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  version INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  source_message_count INTEGER NOT NULL,
  user_reported TEXT NOT NULL,
  ai_interpretation TEXT NOT NULL,
  generated_by TEXT NOT NULL,
  corrections TEXT,
  corrected_at INTEGER
);
CREATE UNIQUE INDEX IF NOT EXISTS case_summary_version ON case_summaries(user_id, version);

CREATE TABLE IF NOT EXISTS therapists (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  directory_id TEXT,
  access_code_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS case_shares (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  therapist_id TEXT NOT NULL,
  summary_id TEXT NOT NULL,
  include_messages INTEGER NOT NULL DEFAULT 0,
  granted_at INTEGER NOT NULL,
  expires_at INTEGER,
  revoked_at INTEGER
);
CREATE INDEX IF NOT EXISTS case_shares_user ON case_shares(user_id);
CREATE INDEX IF NOT EXISTS case_shares_therapist ON case_shares(therapist_id);

CREATE TABLE IF NOT EXISTS share_access_log (
  id TEXT PRIMARY KEY,
  share_id TEXT NOT NULL,
  therapist_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  action TEXT NOT NULL,
  accessed_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS account_merges (
  id TEXT PRIMARY KEY,
  anonymous_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  merged_at INTEGER NOT NULL
);

-- A pending "merge this anonymous browser history into that Google account?"
-- confirmation. The cookie carries only a random token; its hash is stored here
-- with the two ids and a short expiry, so a forged cookie cannot choose another
-- account id.
CREATE TABLE IF NOT EXISTS account_merge_requests (
  token_hash TEXT PRIMARY KEY,
  anonymous_id TEXT NOT NULL,
  target_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);

-- The clinic's booking requests. The visitor's name and mobile number are
-- sealed with AES-GCM under CLINIC_CONTACT_KEY and bound to the reference; the
-- clinic's list query never reads the contact column.
CREATE TABLE IF NOT EXISTS booking_requests (
  reference TEXT PRIMARY KEY,
  therapist_id TEXT NOT NULL,
  therapist_name_fa TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('online', 'in-person')),
  date TEXT NOT NULL,
  window TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending-confirmation'
    CHECK (status IN ('pending-confirmation', 'confirmed', 'cancelled')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  contact TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS booking_requests_created ON booking_requests(created_at);
CREATE INDEX IF NOT EXISTS booking_requests_status ON booking_requests(status, created_at);
