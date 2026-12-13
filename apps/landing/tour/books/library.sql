-- The made-up library the tour's pictures are taken in (capture.mjs): five
-- neighbours on a few streets. Nobody here is real, and neither is any book.
INSERT INTO communities
	(id, slug, name, centre_lat, centre_lng, radius_m, join_policy, loan_days, languages_offered, created_at)
VALUES
	('01J0COMMUNITY0000000FINCH', 'our-street', 'Our Street Library',
	 51.6012, -0.1924, 3000, 'invite', 21, 'en', unixepoch());

UPDATE communities SET type = 'books', texts = json_object(
	'en', json_object(
		'tagline', 'Neighbours lending each other the books already on their shelves.',
		'about', 'Our Street Library belongs to the families on a few streets.'
	)
);

INSERT INTO members
	(id, email, display_name, area_lat, area_lng, area_label, locale, meeting_place, created_at)
VALUES
	('01J0MEMBER00000000000DANA', 'dana@example.com', 'Dana', 51.6021, -0.1890, 'Church End', 'en', 'My front gate, the green door', unixepoch() - 400 * 86400),
	('01J0MEMBER0000000000SAM00', 'sam@example.com', 'Sam', 51.5980, -0.1975, 'North Elm Green', 'en', NULL, unixepoch() - 30 * 86400),
	('01J0MEMBER00000000000PR1A', 'priya@example.com', 'Priya', 51.6040, -0.1950, 'Church End', 'en', NULL, unixepoch() - 300 * 86400),
	('01J0MEMBER00000000000T0MA', 'tomasz@example.com', 'Tomasz', 51.5995, -0.1905, 'Long Lane', 'en', NULL, unixepoch() - 200 * 86400),
	('01J0MEMBER00000000000NE11', 'nell@example.com', 'Nell', 51.6005, -0.1990, 'North Elm Green', 'en', NULL, unixepoch() - 100 * 86400);

INSERT INTO memberships (member_id, community_id, role, status, joined_at)
SELECT id, '01J0COMMUNITY0000000FINCH', CASE id WHEN '01J0MEMBER00000000000DANA' THEN 'admin' ELSE 'member' END, 'active', created_at
  FROM members;

INSERT OR IGNORE INTO tag_communities (tag_id, community_id, created_at)
SELECT t.id, '01J0COMMUNITY0000000FINCH', unixepoch() FROM tags t WHERE t.builtin = 0;
