-- Campaign Durable Object (SQLite storage, one database per campaign).
-- Applied automatically by CampaignRoom.migrate() in src/campaign-room.js (see MIGRATIONS in src/state.js).
-- This file documents the schema; you never need to run it by hand.
CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL);           -- 'state' = authoritative game state JSON, 'schema' = migration version
CREATE TABLE IF NOT EXISTS log (                                               -- every narration, action, roll and event (the story)
  id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, kind TEXT NOT NULL, -- kind: dm | player | roll | system | combat | ooc | chat | recap
  actor TEXT, vis TEXT NOT NULL DEFAULT 'all', data TEXT NOT NULL);           -- vis: 'all' or a player id for private entries
CREATE INDEX IF NOT EXISTS log_kind ON log(kind);
CREATE TABLE IF NOT EXISTS memories (                                          -- long-term facts retrieved by relevance each turn
  id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, kind TEXT NOT NULL, text TEXT NOT NULL, tags TEXT NOT NULL DEFAULT '', importance INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS reference (                                         -- host-supplied campaign notes, chunked for retrieval
  id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, chunk INTEGER NOT NULL, text TEXT NOT NULL, keywords TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS usage (                                             -- AI token usage & estimated cost per UTC day
  day TEXT PRIMARY KEY, calls INTEGER NOT NULL DEFAULT 0, in_tok INTEGER NOT NULL DEFAULT 0, out_tok INTEGER NOT NULL DEFAULT 0,
  cache_read INTEGER NOT NULL DEFAULT 0, cache_write INTEGER NOT NULL DEFAULT 0, cost REAL NOT NULL DEFAULT 0);
