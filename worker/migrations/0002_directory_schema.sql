-- Directory Durable Object (single global instance): room codes and global daily usage caps.
-- Applied automatically in src/directory.js.
CREATE TABLE IF NOT EXISTS rooms (code TEXT PRIMARY KEY, campaign_id TEXT NOT NULL, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS usage (day TEXT PRIMARY KEY, calls INTEGER NOT NULL DEFAULT 0, cost REAL NOT NULL DEFAULT 0, created INTEGER NOT NULL DEFAULT 0);
