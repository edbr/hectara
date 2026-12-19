CREATE TABLE purchases (
  checkout TEXT PRIMARY KEY,
  account TEXT NOT NULL,
  customer TEXT NOT NULL,
  subscription TEXT NOT NULL UNIQUE,
  cycle TEXT NOT NULL,
  sent INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX purchases_account ON purchases(account);
CREATE TABLE credentials (
  digest TEXT PRIMARY KEY,
  account TEXT NOT NULL,
  kind TEXT NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX credentials_expiry ON credentials(expires);
CREATE TABLE requests (
  bucket TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  expires INTEGER NOT NULL
);
