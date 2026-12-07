-- One row per browser-tab session (a page load and everything that follows it).
CREATE TABLE visits (
  sid             TEXT PRIMARY KEY,          -- random per-tab id from the browser
  first_seen      INTEGER NOT NULL,          -- unix ms
  last_seen       INTEGER NOT NULL,          -- unix ms
  ip              TEXT,
  country         TEXT,
  region          TEXT,
  city            TEXT,
  network         TEXT,                      -- ISP / company that owns the IP (ASN org)
  user_agent      TEXT,
  referrer        TEXT,
  screen          TEXT,
  is_returning    INTEGER NOT NULL DEFAULT 0, -- had already seen the intro before
  intro_shown     INTEGER NOT NULL DEFAULT 0,
  intro_exit      TEXT,                      -- proceed | skip | left_page
  intro_interacted INTEGER,                  -- steered the ship at least once
  intro_seconds   INTEGER,                   -- time the game was playable
  intro_score     INTEGER,                   -- best score across restarts
  intro_game_overs INTEGER,
  replays         INTEGER NOT NULL DEFAULT 0  -- clicked "Replay intro game"
);

CREATE INDEX visits_first_seen ON visits (first_seen DESC);
