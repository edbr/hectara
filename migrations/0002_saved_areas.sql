CREATE TABLE IF NOT EXISTS saved_areas (
  account TEXT NOT NULL,
  id TEXT NOT NULL,
  name TEXT NOT NULL,
  rings TEXT NOT NULL,
  updated INTEGER NOT NULL,
  PRIMARY KEY (account, id)
);
CREATE INDEX IF NOT EXISTS saved_areas_recent ON saved_areas(account, updated DESC);
