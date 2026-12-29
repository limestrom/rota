-- Agencies, personal accounts, sign-in sessions, single-use links and the edit log.
CREATE TABLE IF NOT EXISTS rota_agencies (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  owner_email TEXT NOT NULL,
  demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS rota_users (
  email TEXT PRIMARY KEY NOT NULL,
  agency_id TEXT NOT NULL REFERENCES rota_agencies(id),
  name TEXT NOT NULL,
  salt TEXT NOT NULL,
  key_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS rota_sessions (
  token_hash TEXT PRIMARY KEY NOT NULL,
  email TEXT NOT NULL,
  expires_at INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS rota_sessions_email ON rota_sessions(email);
CREATE TABLE IF NOT EXISTS rota_invites (
  token_hash TEXT PRIMARY KEY NOT NULL,
  agency_id TEXT NOT NULL REFERENCES rota_agencies(id),
  email TEXT NOT NULL,
  expires_at INTEGER NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS rota_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  agency_id TEXT NOT NULL,
  at TEXT NOT NULL,
  actor_email TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  area TEXT NOT NULL,
  target TEXT NOT NULL,
  action TEXT NOT NULL,
  changes TEXT NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS rota_audit_agency ON rota_audit(agency_id, id);
