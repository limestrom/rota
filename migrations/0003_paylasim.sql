-- Links of the customer programme page. Only the hash of a link's key is kept; one open link per group.
CREATE TABLE IF NOT EXISTS rota_shares (
  token_hash TEXT PRIMARY KEY NOT NULL,
  agency_id TEXT NOT NULL REFERENCES rota_agencies(id),
  group_id INTEGER NOT NULL,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at INTEGER NOT NULL
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS rota_shares_group ON rota_shares(agency_id, group_id);
