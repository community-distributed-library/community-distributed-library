-- The repair of a failure (src/repairs.ts): one row for each ticket key, so
-- that a failure is repaired once. The state says where it stands: fired,
-- proposed, waiting, merged, released, closed or stopped. The id is what the
-- fixer quotes; the session, pull and merged_sha are filled as they happen.
CREATE TABLE repairs (
	key        TEXT PRIMARY KEY,
	id         TEXT NOT NULL UNIQUE,
	issue      INTEGER NOT NULL,
	alert      TEXT NOT NULL,
	state      TEXT NOT NULL,
	reason     TEXT,
	session    TEXT,
	pull       INTEGER,
	merged_sha TEXT,
	fired_at   INTEGER NOT NULL,
	changed_at INTEGER NOT NULL
);

-- A pull request is one repair's: a second repair that names it is refused
-- by the table, not by a read that two sessions could pass together.
CREATE UNIQUE INDEX repairs_pull ON repairs (pull) WHERE pull IS NOT NULL;

-- Switches the operator sets by name. The repair loop's is "repair": "on".
-- No row means off.
CREATE TABLE settings (
	name  TEXT PRIMARY KEY,
	value TEXT NOT NULL
);
