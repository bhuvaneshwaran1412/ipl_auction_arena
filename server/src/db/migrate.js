import { pool } from './pool.js';

export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS players (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  set_name TEXT NOT NULL,
  set_order INTEGER NOT NULL,
  player_order INTEGER NOT NULL,
  is_accelerated BOOLEAN NOT NULL DEFAULT FALSE,
  base_price INTEGER NOT NULL CHECK (base_price >= 30),
  nationality TEXT NOT NULL DEFAULT 'India',
  country_code TEXT NOT NULL DEFAULT 'IN',
  is_overseas BOOLEAN NOT NULL DEFAULT FALSE,
  role TEXT NOT NULL DEFAULT 'All-Rounder',
  batting_hand TEXT NOT NULL DEFAULT 'Right-Handed',
  bowling_style TEXT NOT NULL DEFAULT 'N/A',
  image_url TEXT,
  tier TEXT,
  score INTEGER,
  stats_id TEXT,
  UNIQUE (name, set_name)
);

ALTER TABLE players ADD COLUMN IF NOT EXISTS tier TEXT;
ALTER TABLE players ADD COLUMN IF NOT EXISTS score INTEGER;
ALTER TABLE players ADD COLUMN IF NOT EXISTS stats_id TEXT;

CREATE TABLE IF NOT EXISTS rooms (
  id SERIAL PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('public', 'private')),
  status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'countdown', 'live', 'paused', 'results')),
  host_session_id TEXT NOT NULL,
  co_host_session_id TEXT,
  temp_host_session_id TEXT,
  settings JSONB NOT NULL DEFAULT '{"bidTimerSec":10,"minSquad":18,"maxSquad":25,"lateJoin":true}'::jsonb,
  current_set TEXT,
  current_player_id INTEGER REFERENCES players(id) ON DELETE SET NULL,
  current_bid INTEGER NOT NULL DEFAULT 0,
  highest_bidder_team_code TEXT,
  auction_phase TEXT NOT NULL DEFAULT 'normal' CHECK (auction_phase IN ('normal', 'accelerated', 'unsold', 'min_squad_completion')),
  phase_ends_at TIMESTAMPTZ,
  cleanup_at TIMESTAMPTZ,
  set_order_list JSONB,
  paused_remaining_ms INTEGER,
  awards_data JSONB,
  awards_state JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE rooms ADD COLUMN IF NOT EXISTS set_order_list JSONB;
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS paused_remaining_ms INTEGER;
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS awards_data JSONB;
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS awards_state JSONB;
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS last_activity_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE TABLE IF NOT EXISTS participants (
  id SERIAL PRIMARY KEY,
  room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL,
  device_id TEXT,
  username TEXT NOT NULL,
  team_code TEXT,
  role TEXT NOT NULL DEFAULT 'spectator' CHECK (role IN ('host', 'co_host', 'owner', 'spectator')),
  is_online BOOLEAN NOT NULL DEFAULT TRUE,
  disconnected_at TIMESTAMPTZ,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (room_id, session_id)
);

ALTER TABLE participants ADD COLUMN IF NOT EXISTS device_id TEXT;

CREATE TABLE IF NOT EXISTS room_teams (
  id SERIAL PRIMARY KEY,
  room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  team_code TEXT NOT NULL,
  owner_session_id TEXT,
  remaining_purse INTEGER NOT NULL DEFAULT 12000,
  spent_purse INTEGER NOT NULL DEFAULT 0,
  UNIQUE (room_id, team_code)
);

CREATE TABLE IF NOT EXISTS room_players (
  id SERIAL PRIMARY KEY,
  room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'upcoming' CHECK (status IN ('upcoming', 'active', 'sold', 'unsold')),
  team_code TEXT,
  sold_price INTEGER,
  original_buyer_team_code TEXT,
  auction_order INTEGER,
  set_name TEXT,
  set_order INTEGER,
  player_order INTEGER,
  is_accelerated BOOLEAN,
  available_for_trade BOOLEAN NOT NULL DEFAULT FALSE,
  sold_at TIMESTAMPTZ,
  UNIQUE (room_id, player_id)
);

ALTER TABLE room_players ADD COLUMN IF NOT EXISTS original_buyer_team_code TEXT;
ALTER TABLE room_players ADD COLUMN IF NOT EXISTS auction_order INTEGER;
ALTER TABLE room_players ADD COLUMN IF NOT EXISTS set_name TEXT;
ALTER TABLE room_players ADD COLUMN IF NOT EXISTS set_order INTEGER;
ALTER TABLE room_players ADD COLUMN IF NOT EXISTS player_order INTEGER;
ALTER TABLE room_players ADD COLUMN IF NOT EXISTS is_accelerated BOOLEAN;

-- Preserve original set/order snapshot on existing rooms before players catalog updates
UPDATE room_players rp
SET set_name = p.set_name,
    set_order = p.set_order,
    player_order = p.player_order,
    is_accelerated = p.is_accelerated
FROM players p
WHERE rp.player_id = p.id
  AND rp.set_name IS NULL;

CREATE TABLE IF NOT EXISTS trades (
  id SERIAL PRIMARY KEY,
  room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  proposer_team TEXT NOT NULL,
  target_team TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'countered', 'accepted', 'rejected', 'cancelled')),
  offer_player_ids INTEGER[] NOT NULL DEFAULT '{}',
  offer_cash INTEGER NOT NULL DEFAULT 0,
  request_player_ids INTEGER[] NOT NULL DEFAULT '{}',
  request_cash INTEGER NOT NULL DEFAULT 0,
  parent_trade_id INTEGER REFERENCES trades(id) ON DELETE SET NULL,
  transaction_id TEXT UNIQUE,
  settled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

ALTER TABLE trades ADD COLUMN IF NOT EXISTS transaction_id TEXT UNIQUE;
ALTER TABLE trades ADD COLUMN IF NOT EXISTS settled_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS trade_transactions (
  id SERIAL PRIMARY KEY,
  room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  trade_id INTEGER UNIQUE NOT NULL REFERENCES trades(id) ON DELETE CASCADE,
  transaction_id TEXT UNIQUE NOT NULL,
  proposer_team TEXT NOT NULL,
  target_team TEXT NOT NULL,
  offer_players JSONB NOT NULL DEFAULT '[]'::jsonb,
  request_players JSONB NOT NULL DEFAULT '[]'::jsonb,
  offered_players_price INTEGER NOT NULL DEFAULT 0,
  requested_players_price INTEGER NOT NULL DEFAULT 0,
  offer_cash INTEGER NOT NULL DEFAULT 0,
  request_cash INTEGER NOT NULL DEFAULT 0,
  cash_direction TEXT NOT NULL DEFAULT 'none',
  proposer_net_delta INTEGER NOT NULL,
  target_net_delta INTEGER NOT NULL,
  proposer_purse_before INTEGER NOT NULL,
  proposer_purse_after INTEGER NOT NULL,
  target_purse_before INTEGER NOT NULL,
  target_purse_after INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE trade_transactions ADD COLUMN IF NOT EXISTS offer_players JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE trade_transactions ADD COLUMN IF NOT EXISTS request_players JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE trade_transactions ADD COLUMN IF NOT EXISTS cash_direction TEXT NOT NULL DEFAULT 'none';

CREATE TABLE IF NOT EXISTS chat_messages (
  id SERIAL PRIMARY KEY,
  room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  sender_session_id TEXT,
  sender_name TEXT NOT NULL,
  team_code TEXT,
  is_system BOOLEAN NOT NULL DEFAULT FALSE,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS bids (
  id SERIAL PRIMARY KEY,
  room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  team_code TEXT NOT NULL,
  amount INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bids_room_player ON bids (room_id, player_id);

CREATE TABLE IF NOT EXISTS watchlists (
  id SERIAL PRIMARY KEY,
  room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  team_code TEXT NOT NULL,
  player_id INTEGER NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (room_id, team_code, player_id)
);

CREATE TABLE IF NOT EXISTS backup_runs (
  id SERIAL PRIMARY KEY,
  trigger_type TEXT NOT NULL CHECK (trigger_type IN ('auto', 'manual', 'restore')),
  status TEXT NOT NULL CHECK (status IN ('running', 'success', 'failed', 'skipped')),
  filename TEXT,
  storage_target TEXT NOT NULL DEFAULT 'local_external',
  checksum_sha256 TEXT,
  size_bytes INTEGER,
  error_message TEXT,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_participants_room_session ON participants (room_id, session_id);
CREATE INDEX IF NOT EXISTS idx_room_players_room_status ON room_players (room_id, status);
CREATE INDEX IF NOT EXISTS idx_room_teams_room_code ON room_teams (room_id, team_code);
CREATE INDEX IF NOT EXISTS idx_trades_room_status ON trades (room_id, status);
CREATE INDEX IF NOT EXISTS idx_chat_messages_room_created ON chat_messages (room_id, created_at DESC);

CREATE TABLE IF NOT EXISTS room_kicks (
  id SERIAL PRIMARY KEY,
  room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  session_id TEXT,
  device_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS site_visitors (
  day_key DATE NOT NULL,
  device_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (day_key, device_id)
);

CREATE TABLE IF NOT EXISTS site_stats (
  id TEXT PRIMARY KEY,
  total_visitors INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO site_stats (id, total_visitors) VALUES ('global', 0)
ON CONFLICT (id) DO NOTHING;

CREATE INDEX IF NOT EXISTS idx_room_kicks_lookup ON room_kicks (room_id, session_id, device_id);

CREATE INDEX IF NOT EXISTS idx_rooms_code ON rooms(code);
CREATE INDEX IF NOT EXISTS idx_rooms_type_status ON rooms(type, status);
CREATE INDEX IF NOT EXISTS idx_participants_room_session ON participants(room_id, session_id);
CREATE INDEX IF NOT EXISTS idx_room_players_room_status ON room_players(room_id, status);
CREATE INDEX IF NOT EXISTS idx_trades_room ON trades(room_id);
CREATE INDEX IF NOT EXISTS idx_chat_room ON chat_messages(room_id, created_at);
`;

export async function runMigrations() {
  await pool.query(SCHEMA_SQL);
  console.log('Database schema verified/migrated successfully.');
}

if (process.argv[1] && process.argv[1].endsWith('migrate.js')) {
  runMigrations()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Migration failed:', err);
      process.exit(1);
    });
}
