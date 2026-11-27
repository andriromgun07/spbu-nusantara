-- SPBU Nusantara: akun pemain, sesi, progres game, dan hasil harian untuk event
CREATE TABLE players (
  id BIGSERIAL PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  team TEXT NOT NULL DEFAULT '',
  pin_hash TEXT NOT NULL,
  pin_salt TEXT NOT NULL,
  failed_logins INT NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  player_id BIGINT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX sessions_player_idx ON sessions(player_id);

CREATE TABLE saves (
  player_id BIGINT PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
  data JSONB NOT NULL,
  level INT NOT NULL DEFAULT 1,
  xp INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE day_results (
  id BIGSERIAL PRIMARY KEY,
  player_id BIGINT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  day_no INT NOT NULL,
  served INT NOT NULL,
  goal INT NOT NULL,
  income BIGINT NOT NULL,
  xp INT NOT NULL,
  perfect INT NOT NULL,
  avg_stars NUMERIC(3,2) NOT NULL,
  level_after INT NOT NULL,
  difficulty TEXT NOT NULL,
  mudik BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX day_results_player_time_idx ON day_results(player_id, created_at);
CREATE INDEX day_results_time_idx ON day_results(created_at);
