-- Away is a period: from a day until a day, set today or ahead of time. A
-- table of its own, one row per period, so a member can one day have more
-- than one without the schema changing; the site sets one at a time.
CREATE TABLE away_periods (
	id         TEXT PRIMARY KEY,
	member_id  TEXT NOT NULL REFERENCES members(id),
	from_day   INTEGER NOT NULL,   -- unix seconds: away from this moment
	until_day  INTEGER NOT NULL,   -- unix seconds: back at this moment
	created_at INTEGER NOT NULL,
	CHECK (until_day > from_day)
);
-- Every reader asks "is this member away on that day": by member, by its end.
CREATE INDEX away_periods_member ON away_periods(member_id, until_day);

-- Whoever is away now is away from when this ran until the day they gave.
-- members.away_until stays, unread, for the release still running; a later
-- migration drops it.
INSERT INTO away_periods (id, member_id, from_day, until_day, created_at)
SELECT 'AWAY' || substr(m.id, 5), m.id, unixepoch(), m.away_until, unixepoch()
  FROM members m
 WHERE m.away_until IS NOT NULL AND m.away_until > unixepoch();
