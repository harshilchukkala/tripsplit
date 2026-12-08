/**
 * Idempotent schema, applied on the first request of every server process (see db.ts).
 * Every statement must be safe to run again on an existing database.
 */
export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS trips (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  currency TEXT NOT NULL DEFAULT 'INR',
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  join_code TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'active',
  closed_at TIMESTAMPTZ,
  budget BIGINT,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  rev BIGINT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS members (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member',
  token TEXT UNIQUE, -- legacy plaintext column, always NULL now; kept so old databases migrate cleanly
  token_hash TEXT,
  claimed BOOLEAN NOT NULL DEFAULT FALSE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  left_at TIMESTAMPTZ,
  color TEXT NOT NULL,
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS members_trip ON members(trip_id);

-- Member tokens are stored only as SHA-256 hex. Migrate databases that still hold plaintext tokens.
ALTER TABLE members ADD COLUMN IF NOT EXISTS token_hash TEXT;
UPDATE members SET token_hash = COALESCE(token_hash, encode(sha256(convert_to(token, 'UTF8')), 'hex')), token = NULL
 WHERE token IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS members_token_hash ON members(token_hash);

CREATE TABLE IF NOT EXISTS stops (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  position DOUBLE PRECISION NOT NULL,
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  arrive_at TIMESTAMPTZ,
  depart_at TIMESTAMPTZ,
  stay_minutes INT,
  notes TEXT NOT NULL DEFAULT '',
  suggestions JSONB,
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS stops_trip ON stops(trip_id, position);

CREATE TABLE IF NOT EXISTS legs (
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  from_stop_id TEXT NOT NULL REFERENCES stops(id) ON DELETE CASCADE,
  to_stop_id TEXT NOT NULL REFERENCES stops(id) ON DELETE CASCADE,
  mode TEXT NOT NULL DEFAULT 'car',
  notes TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (from_stop_id, to_stop_id)
);
CREATE INDEX IF NOT EXISTS legs_trip ON legs(trip_id);
CREATE INDEX IF NOT EXISTS legs_to_stop ON legs(to_stop_id);

CREATE TABLE IF NOT EXISTS expenses (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  amount BIGINT NOT NULL,
  currency TEXT NOT NULL,
  fx_rate NUMERIC NOT NULL DEFAULT 1,
  base_amount BIGINT NOT NULL,
  category TEXT NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL,
  paid_by TEXT NOT NULL REFERENCES members(id),
  split_type TEXT NOT NULL,
  is_fixed BOOLEAN NOT NULL DEFAULT FALSE,
  stop_id TEXT REFERENCES stops(id) ON DELETE SET NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT REFERENCES members(id),
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS expenses_trip ON expenses(trip_id);
CREATE INDEX IF NOT EXISTS expenses_paid_by ON expenses(paid_by);
CREATE INDEX IF NOT EXISTS expenses_stop ON expenses(stop_id);

CREATE TABLE IF NOT EXISTS expense_splits (
  expense_id TEXT NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
  member_id TEXT NOT NULL REFERENCES members(id),
  weight NUMERIC NOT NULL,
  share BIGINT NOT NULL,
  PRIMARY KEY (expense_id, member_id)
);
CREATE INDEX IF NOT EXISTS expense_splits_member ON expense_splits(member_id);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  from_id TEXT NOT NULL REFERENCES members(id),
  to_id TEXT NOT NULL REFERENCES members(id),
  amount BIGINT NOT NULL,
  paid_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS payments_trip ON payments(trip_id);
CREATE INDEX IF NOT EXISTS payments_from ON payments(from_id);
CREATE INDEX IF NOT EXISTS payments_to ON payments(to_id);

CREATE TABLE IF NOT EXISTS activity (
  id BIGSERIAL PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  member_id TEXT REFERENCES members(id) ON DELETE SET NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS activity_trip ON activity(trip_id, id DESC);
CREATE INDEX IF NOT EXISTS activity_member ON activity(member_id);

CREATE TABLE IF NOT EXISTS schema_meta (
  id INT PRIMARY KEY,
  version INT NOT NULL
);
`;
