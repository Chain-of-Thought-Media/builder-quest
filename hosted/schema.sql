-- Builder Quest hosted game: documents, players, sessions, usage counters, verdicts.
CREATE TABLE IF NOT EXISTS docs (
  path TEXT PRIMARY KEY,
  parent TEXT NOT NULL,
  value TEXT NOT NULL,
  seq INTEGER NOT NULL,
  by TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS docs_parent ON docs(parent);
CREATE INDEX IF NOT EXISTS docs_by ON docs(by);
-- The latest write sequence number under each collection, so a watch reads one row per subscription.
CREATE TABLE IF NOT EXISTS versions (path TEXT PRIMARY KEY, seq INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v INTEGER NOT NULL);
-- Bytes stored across all documents, kept up to date by every write, for the global storage cap.
INSERT OR IGNORE INTO meta (k, v) VALUES ('bytes', 0);
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (provider, provider_id)
);
CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS usage (day TEXT NOT NULL, key TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, key));
CREATE INDEX IF NOT EXISTS usage_key ON usage(key);
-- Every verdict Ada gives on this site, kept on our side: the start of badges that can be trusted.
CREATE TABLE IF NOT EXISTS verdicts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  quest TEXT NOT NULL,
  verdict TEXT NOT NULL,
  checks TEXT NOT NULL,
  appeal INTEGER NOT NULL,
  -- SHA-256 of the link and work judged, so a second look can only follow this player's own first reading.
  work_hash TEXT NOT NULL,
  appealed INTEGER NOT NULL DEFAULT 0,
  model TEXT NOT NULL,
  input_tokens INTEGER NOT NULL,
  output_tokens INTEGER NOT NULL,
  at INTEGER NOT NULL,
  -- The player's browser offset from UTC in minutes, for secret badges that look at the local hour.
  tz INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS verdicts_lookup ON verdicts(user_id, quest, work_hash);
-- Sign-in prunes expired sessions; without this the prune would scan every live session.
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions (expires_at);
-- The inputs each player's public progress record (players/<id>) was worked out from, so an older record never
-- replaces a newer one (progress.js). Server-only: the suggestions revision counts private saves.
CREATE TABLE IF NOT EXISTS progress_inputs (user_id TEXT PRIMARY KEY, through INTEGER NOT NULL, sugg INTEGER NOT NULL);
-- A player's connector token, for their AI assistant to reach /mcp as them (connector.js). Only its SHA-256 is kept,
-- never the token. One per player: making a new one replaces the old.
CREATE TABLE IF NOT EXISTS connector_tokens (user_id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL);
-- Email sign-in links waiting to be used (email.js). Only the link's SHA-256 is kept, never the link itself. The
-- address is kept here and nowhere else: a row goes as soon as its link is used, and an unused one is removed by the
-- next sign-in or link request after it expires. addr_hash is the account's provider id (SHA-256 of the address), so
-- deleting an account can remove its pending links without knowing the address.
CREATE TABLE IF NOT EXISTS email_links (
  token_hash TEXT PRIMARY KEY,
  address TEXT NOT NULL,
  addr_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  used INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS email_links_addr ON email_links (addr_hash);
CREATE INDEX IF NOT EXISTS email_links_expiry ON email_links (expires_at);
-- Short leases the page takes before a read-then-write (db acquire), one per document path. They coordinate a
-- player's own tabs; they guard nothing. Deleted with the account, and swept once run out.
CREATE TABLE IF NOT EXISTS leases (path TEXT PRIMARY KEY, holder TEXT NOT NULL, user_id TEXT NOT NULL, expires_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS leases_user ON leases(user_id);
CREATE INDEX IF NOT EXISTS leases_expiry ON leases(expires_at);
-- Owner suspensions (suspend.js), keyed by sign-in identity like the daily counts, so deleting the account and signing
-- in again doesn't lift one. Kept when the account is deleted; removed only when the owner lifts it. reason is the
-- owner's short note, and is in the player's own download.
CREATE TABLE IF NOT EXISTS suspensions (provider TEXT NOT NULL, provider_id TEXT NOT NULL, reason TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (provider, provider_id));
