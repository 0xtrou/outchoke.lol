-- outchoke on Cloudflare D1 (SQLite). One schema file replaces the
-- supabase/migrations history; it is the final state of what the app uses.
--
-- Conventions
--   * Every timestamp is INTEGER epoch milliseconds (now_ms below).
--   * `receipts` is the append-only ledger. Every counter is derived from it:
--     the AFTER INSERT triggers at the bottom fold each new row into
--     project_stats / chart_buckets / donors and append the live `events`
--     row in the SAME statement as the insert, so projections can never
--     drift from the ledger and there is no background aggregator.
--   * POWER amounts are in stored scale (display POWER x 10).
--
-- now_ms = CAST(ROUND((julianday('now') - 2440587.5) * 86400000) AS INTEGER)

-- ── board registry ────────────────────────────────────────────────────────
CREATE TABLE projects (
  id         TEXT PRIMARY KEY,              -- registrable root domain
  name       TEXT NOT NULL,
  domain     TEXT NOT NULL,
  tagline    TEXT NOT NULL DEFAULT '',
  emoji      TEXT NOT NULL DEFAULT 'package', -- icon KEY (legacy column name)
  house      INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT (CAST(ROUND((julianday('now') - 2440587.5) * 86400000) AS INTEGER))
);
CREATE INDEX idx_projects_created ON projects (created_at);

-- ── ledger ────────────────────────────────────────────────────────────────
-- kind: vote (POWER spend = pump), grant (daily claim), choke, submit
-- (listing), view/link/pump/search (interaction metrics), visit (attribution)
CREATE TABLE receipts (
  seq        INTEGER PRIMARY KEY AUTOINCREMENT, -- public receipt id (rid); gappy
  kind       TEXT NOT NULL CHECK (kind IN ('vote','grant','choke','submit','view','link','pump','search','visit')),
  project_id TEXT NOT NULL DEFAULT '',
  ip_hash    TEXT NOT NULL DEFAULT '',
  ts         INTEGER NOT NULL DEFAULT (CAST(ROUND((julianday('now') - 2440587.5) * 86400000) AS INTEGER)),
  sub        TEXT,              -- account: spender (vote), owner (grant), author (choke/submit)
  dedupe     TEXT,              -- vote nonce | choke proof | view/search/visit window key | grant id daily:<day>
  amount     INTEGER NOT NULL DEFAULT 0, -- stored POWER: debit for vote, credit for grant
  n          INTEGER NOT NULL DEFAULT 1,
  tier       TEXT,              -- spend band key
  msg        TEXT,
  name       TEXT,              -- vote: opted-in @handle; submit: project name
  uid        TEXT,              -- anon#xxxxxx when the action is anonymous
  rating     INTEGER,
  show       INTEGER NOT NULL DEFAULT 0, -- choke: identity opted in
  tw_handle  TEXT,              -- choke: account handle (public only when show=1)
  ref        TEXT,              -- vote: referring project domain
  client     TEXT,              -- browser client id (forClient on events)
  meta       TEXT               -- visit: JSON {path, rh, us, um, uc, ut}
);
-- idempotency: one receipt per nonce / proof / dedupe window
CREATE UNIQUE INDEX uniq_receipts_dedupe ON receipts (kind, dedupe)
  WHERE dedupe IS NOT NULL AND kind <> 'grant';
-- daily claim: one grant per (account, grant id) — the whole once-a-day gate
CREATE UNIQUE INDEX uniq_receipts_grant ON receipts (sub, dedupe) WHERE kind = 'grant';
CREATE INDEX idx_receipts_project ON receipts (project_id, kind, seq);
CREATE INDEX idx_receipts_sub ON receipts (sub, kind, seq) WHERE sub IS NOT NULL;
CREATE INDEX idx_receipts_kind_ts ON receipts (kind, ts);
CREATE INDEX idx_receipts_uid ON receipts (uid, kind) WHERE uid IS NOT NULL;
CREATE INDEX idx_receipts_name ON receipts (name, kind) WHERE kind = 'vote' AND name IS NOT NULL;

-- ── projections (written only by the receipts triggers) ───────────────────
CREATE TABLE project_stats (
  project_id  TEXT PRIMARY KEY,
  usd_cents   INTEGER NOT NULL DEFAULT 0, -- stored POWER pumped (legacy name)
  votes       INTEGER NOT NULL DEFAULT 0,
  chokes      INTEGER NOT NULL DEFAULT 0,
  views       INTEGER NOT NULL DEFAULT 0,
  link_clicks INTEGER NOT NULL DEFAULT 0,
  pump_opens  INTEGER NOT NULL DEFAULT 0,
  searches    INTEGER NOT NULL DEFAULT 0,
  ref_cents   INTEGER NOT NULL DEFAULT 0,
  updated_at  INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE chart_buckets (
  tf         INTEGER NOT NULL,          -- seconds: 60 | 900 | 3600 | 86400
  series     TEXT NOT NULL,             -- 'usd' (pumped POWER, display units) | 'taps' (chokes)
  project_id TEXT NOT NULL,
  bucket     INTEGER NOT NULL,          -- epoch seconds floored to tf
  s          INTEGER NOT NULL DEFAULT 0,
  n          INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (tf, series, project_id, bucket)
);
CREATE INDEX idx_chart_buckets_system ON chart_buckets (tf, series, bucket);

-- pumper ranks: key = anon#xxxxxx (anonymous pumps) or @handle (opted in)
CREATE TABLE donors (
  donor_key   TEXT PRIMARY KEY,
  display     TEXT NOT NULL DEFAULT '',
  total_cents INTEGER NOT NULL DEFAULT 0,
  votes       INTEGER NOT NULL DEFAULT 0,
  last_tier   TEXT NOT NULL DEFAULT '',
  last_ts     INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_donors_rank ON donors (total_cents DESC, last_ts ASC);

-- ── live feed (SSE polls id > cursor; janitor prunes > 24h) ──────────────
CREATE TABLE events (
  id         INTEGER PRIMARY KEY AUTOINCREMENT, -- never reused: cursors stay monotonic
  type       TEXT NOT NULL,
  project_id TEXT,
  payload    TEXT NOT NULL DEFAULT '{}',
  ts         INTEGER NOT NULL DEFAULT (CAST(ROUND((julianday('now') - 2440587.5) * 86400000) AS INTEGER))
);
CREATE INDEX idx_events_ts ON events (ts);

-- ── transient state with TTLs (janitor purges) ───────────────────────────
CREATE TABLE viewers (
  client_id TEXT PRIMARY KEY,
  last_seen INTEGER NOT NULL
);
CREATE INDEX idx_viewers_seen ON viewers (last_seen);

CREATE TABLE rate_limits (
  bucket_key TEXT PRIMARY KEY,
  count      INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER NOT NULL
);
CREATE INDEX idx_rate_limits_expires ON rate_limits (expires_at);

CREATE TABLE choke_challenges (
  id         TEXT PRIMARY KEY,
  answer     INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE TABLE choke_proofs (
  proof      TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL
);

CREATE TABLE choke_cooldowns (
  ip_hash TEXT PRIMARY KEY,
  until   INTEGER NOT NULL
);

-- ── reference data + evidence ────────────────────────────────────────────
CREATE TABLE prompt_messages (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  kind       TEXT NOT NULL CHECK (kind IN ('pump','choke')),
  text       TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL DEFAULT (CAST(ROUND((julianday('now') - 2440587.5) * 86400000) AS INTEGER))
);
CREATE INDEX idx_prompt_messages_kind ON prompt_messages (kind);

CREATE TABLE consent_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  k          TEXT NOT NULL,
  v          TEXT NOT NULL,
  declined   INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL DEFAULT (CAST(ROUND((julianday('now') - 2440587.5) * 86400000) AS INTEGER))
);
CREATE INDEX idx_consent_log_created ON consent_log (created_at);

-- ── email sign-in (docs/schema-auth-claims.md) ───────────────────────────
CREATE TABLE auth_otp_codes (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  email       TEXT NOT NULL,              -- normalized
  code_hash   TEXT NOT NULL,              -- HMAC, never the code
  expires_at  INTEGER NOT NULL,
  attempts    INTEGER NOT NULL DEFAULT 0, -- incremented BEFORE each compare
  consumed_at INTEGER,
  ip_hash     TEXT NOT NULL DEFAULT '',
  created_at  INTEGER NOT NULL DEFAULT (CAST(ROUND((julianday('now') - 2440587.5) * 86400000) AS INTEGER))
);
CREATE INDEX idx_otp_email ON auth_otp_codes (email, consumed_at, id DESC);
CREATE INDEX idx_otp_expires ON auth_otp_codes (expires_at);

CREATE TABLE accounts (
  sub           TEXT PRIMARY KEY,         -- u_ + 24 hex
  email         TEXT NOT NULL UNIQUE,     -- normalized, never public
  handle        TEXT NOT NULL UNIQUE,     -- pumper_xxxxxx
  created_at    INTEGER NOT NULL DEFAULT (CAST(ROUND((julianday('now') - 2440587.5) * 86400000) AS INTEGER)),
  last_login_at INTEGER
);

-- ── board ranking (one definition used by reads and the overtake trigger) ─
-- rank = pumped POWER desc, then engagement score desc, then oldest first.
CREATE VIEW board_view AS
SELECT
  p.id, p.name, p.domain, p.tagline, p.emoji, p.house, p.created_at,
  COALESCE(s.usd_cents, 0)   AS usd_cents,
  COALESCE(s.votes, 0)       AS votes,
  COALESCE(s.chokes, 0)      AS chokes,
  COALESCE(s.views, 0)       AS views,
  COALESCE(s.link_clicks, 0) AS link_clicks,
  COALESCE(s.pump_opens, 0)  AS pump_opens,
  COALESCE(s.searches, 0)    AS searches,
  COALESCE(s.ref_cents, 0)   AS ref_cents,
  (COALESCE(s.usd_cents, 0) / 10 + COALESCE(s.chokes, 0) * 3 + COALESCE(s.views, 0)
    + COALESCE(s.link_clicks, 0) + COALESCE(s.pump_opens, 0)) AS engagement_score,
  ROW_NUMBER() OVER (
    ORDER BY COALESCE(s.usd_cents, 0) DESC,
      (COALESCE(s.usd_cents, 0) / 10 + COALESCE(s.chokes, 0) * 3 + COALESCE(s.views, 0)
        + COALESCE(s.link_clicks, 0) + COALESCE(s.pump_opens, 0)) DESC,
      p.created_at ASC
  ) AS rank
FROM projects p
LEFT JOIN project_stats s ON s.project_id = p.id;

-- scratch row for the vote trigger: the project's rank before the fold
CREATE TABLE rank_snap (
  project_id TEXT PRIMARY KEY,
  rk         INTEGER NOT NULL
);

-- ── folds: one trigger per receipt family ────────────────────────────────
CREATE TRIGGER trg_receipts_vote AFTER INSERT ON receipts
WHEN NEW.kind = 'vote'
BEGIN
  DELETE FROM rank_snap;
  INSERT INTO rank_snap (project_id, rk)
    SELECT id, rank FROM board_view WHERE id = NEW.project_id;

  INSERT INTO project_stats (project_id, usd_cents, votes, updated_at)
    VALUES (NEW.project_id, NEW.amount, NEW.n, NEW.ts)
    ON CONFLICT (project_id) DO UPDATE SET
      usd_cents = usd_cents + excluded.usd_cents,
      votes = votes + excluded.votes,
      updated_at = excluded.updated_at;

  INSERT INTO project_stats (project_id, ref_cents, updated_at)
    SELECT NEW.ref, NEW.amount, NEW.ts
    WHERE COALESCE(NEW.ref, '') <> '' AND NEW.ref <> NEW.project_id
    ON CONFLICT (project_id) DO UPDATE SET
      ref_cents = ref_cents + excluded.ref_cents,
      updated_at = excluded.updated_at;

  INSERT INTO chart_buckets (tf, series, project_id, bucket, s, n)
    SELECT t.column1, 'usd', NEW.project_id, (NEW.ts / 1000 / t.column1) * t.column1, NEW.amount / 10, 1
    FROM (VALUES (60), (900), (3600), (86400)) AS t
    WHERE 1
    ON CONFLICT (tf, series, project_id, bucket) DO UPDATE SET
      s = s + excluded.s, n = n + excluded.n;

  INSERT INTO donors (donor_key, display, total_cents, votes, last_tier, last_ts)
    SELECT k, CASE WHEN LOWER(COALESCE(NEW.name, '')) NOT IN ('', 'anon') THEN NEW.name ELSE '' END,
      NEW.amount, NEW.n, COALESCE(NEW.tier, ''), NEW.ts
    FROM (SELECT COALESCE(NULLIF(NEW.uid, ''),
                          CASE WHEN NEW.name GLOB '@?*' THEN NEW.name END) AS k)
    WHERE k IS NOT NULL
    ON CONFLICT (donor_key) DO UPDATE SET
      total_cents = total_cents + excluded.total_cents,
      votes = votes + excluded.votes,
      display = COALESCE(NULLIF(excluded.display, ''), display),
      last_tier = excluded.last_tier,
      last_ts = excluded.last_ts;

  INSERT INTO events (type, project_id, payload, ts) VALUES ('vote', NEW.project_id,
    json_patch(
      json_object('type', 'vote', 'projectId', NEW.project_id, 'tier', NEW.tier,
        'amountCents', NEW.amount, 'name', COALESCE(NEW.name, ''), 'forClient', COALESCE(NEW.client, ''),
        'ref', NEW.dedupe, 'msg', NEW.msg, 'rating', COALESCE(NEW.rating, 0),
        'rid', NEW.seq, 'receiptKind', 'vote', 'ts', NEW.ts),
      CASE WHEN COALESCE(NEW.uid, '') <> '' THEN json_object('uid', NEW.uid) ELSE '{}' END),
    NEW.ts);

  INSERT INTO events (type, project_id, payload, ts)
    SELECT 'overtake', NEW.project_id,
      json_object('type', 'overtake', 'projectId', NEW.project_id, 'from', s.rk, 'to', b.rank, 'ts', NEW.ts),
      NEW.ts
    FROM board_view b JOIN rank_snap s ON s.project_id = b.id
    WHERE b.id = NEW.project_id AND b.rank < s.rk;

  DELETE FROM rank_snap;
END;

CREATE TRIGGER trg_receipts_choke AFTER INSERT ON receipts
WHEN NEW.kind = 'choke'
BEGIN
  INSERT INTO project_stats (project_id, chokes, updated_at)
    VALUES (NEW.project_id, NEW.n, NEW.ts)
    ON CONFLICT (project_id) DO UPDATE SET
      chokes = chokes + excluded.chokes, updated_at = excluded.updated_at;

  INSERT INTO chart_buckets (tf, series, project_id, bucket, s, n)
    SELECT t.column1, 'taps', NEW.project_id, (NEW.ts / 1000 / t.column1) * t.column1, NEW.n, 1
    FROM (VALUES (60), (900), (3600), (86400)) AS t
    WHERE 1
    ON CONFLICT (tf, series, project_id, bucket) DO UPDATE SET
      s = s + excluded.s, n = n + excluded.n;

  INSERT INTO events (type, project_id, payload, ts) VALUES ('clicks', NEW.project_id,
    json_patch(
      json_object('type', 'clicks', 'projectId', NEW.project_id, 'n', NEW.n,
        'forClient', COALESCE(NEW.client, ''), 'msg', NEW.msg, 'rating', COALESCE(NEW.rating, 0),
        'rid', NEW.seq, 'receiptKind', 'choke', 'ts', NEW.ts),
      CASE
        WHEN NEW.show = 1 AND COALESCE(NEW.tw_handle, '') <> '' THEN json_object('twHandle', NEW.tw_handle)
        WHEN NEW.show = 0 AND COALESCE(NEW.uid, '') <> '' THEN json_object('uid', NEW.uid)
        ELSE '{}' END),
    NEW.ts);
END;

CREATE TRIGGER trg_receipts_metric AFTER INSERT ON receipts
WHEN NEW.kind IN ('view', 'link', 'pump', 'search')
BEGIN
  INSERT INTO project_stats (project_id, views, link_clicks, pump_opens, searches, updated_at)
    VALUES (NEW.project_id,
      CASE WHEN NEW.kind = 'view' THEN NEW.n ELSE 0 END,
      CASE WHEN NEW.kind = 'link' THEN NEW.n ELSE 0 END,
      CASE WHEN NEW.kind = 'pump' THEN NEW.n ELSE 0 END,
      CASE WHEN NEW.kind = 'search' THEN NEW.n ELSE 0 END,
      NEW.ts)
    ON CONFLICT (project_id) DO UPDATE SET
      views = views + excluded.views,
      link_clicks = link_clicks + excluded.link_clicks,
      pump_opens = pump_opens + excluded.pump_opens,
      searches = searches + excluded.searches,
      updated_at = excluded.updated_at;

  INSERT INTO events (type, project_id, payload, ts) VALUES ('metric', NEW.project_id,
    json_object('type', 'metric', 'projectId', NEW.project_id, 'metricKind', NEW.kind,
      'n', NEW.n, 'ts', NEW.ts),
    NEW.ts);
END;

CREATE TRIGGER trg_receipts_submit AFTER INSERT ON receipts
WHEN NEW.kind = 'submit'
BEGIN
  INSERT INTO events (type, project_id, payload, ts) VALUES ('submit', NEW.project_id,
    json_patch(
      json_object('type', 'submit', 'projectId', NEW.project_id, 'rid', NEW.seq,
        'receiptKind', 'submit', 'ts', NEW.ts),
      CASE WHEN COALESCE(NEW.uid, '') <> '' THEN json_object('uid', NEW.uid) ELSE '{}' END),
    NEW.ts);
END;
