-- The issue opened in the project's repository for a failure
-- (src/github.ts), so that the same failure adds to its issue while that is
-- open, instead of opening another. The key is a hash of the alert's name.
CREATE TABLE tickets (
	key       TEXT PRIMARY KEY,
	issue     INTEGER NOT NULL,
	opened_at INTEGER NOT NULL
);
