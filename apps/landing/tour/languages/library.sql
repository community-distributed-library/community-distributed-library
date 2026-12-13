-- The made-up library the third tour's pictures are taken in
-- (languages/capture.mjs): six people in an English town who read in Hebrew,
-- one of them a local who is learning it. Nobody here is real, and neither is
-- any book. The library offers both languages and opens in Hebrew; each
-- member reads it in the one they chose. Avner has told the library no area,
-- as a member may: the town is made up, and a map under Avner's book would
-- show a real one.
INSERT INTO communities
	(id, slug, name, centre_lat, centre_lng, radius_m, join_policy, loan_days, languages_offered, language_default, created_at)
VALUES
	('01J0COMMUNITY0000000FINCH', 'our-street', 'The Suitcase Library',
	 51.6012, -0.1924, 3000, 'invite', 21, 'en,he', 'he', unixepoch());

UPDATE communities SET type = 'books', texts = json_object(
	'en', json_object(
		'shortName', 'Suitcase',
		'tagline', 'Books in Hebrew, on each other''s shelves. Every one came over in a suitcase.',
		'about', 'The Suitcase Library belongs to the people of one town who read in Hebrew.'
	),
	'he', json_object(
		'name', 'ספריית המזוודה',
		'shortName', 'המזוודה',
		'tagline', 'ספרים בעברית, על המדפים של כולנו. כל אחד מהם הגיע במזוודה.',
		'about', 'ספריית המזוודה שייכת לקוראי העברית של עיר אחת.'
	)
);

INSERT INTO members
	(id, email, display_name, area_lat, area_lng, area_label, locale, meeting_place, created_at)
VALUES
	('01J0MEMBER0000000000000001', 'tamar@example.com', 'Tamar', 51.5980, -0.1975, 'Mill Lane', 'he', NULL, unixepoch() - 2 * 86400),
	('01J0MEMBER0000000000000002', 'gwen@example.com', 'Gwen', 51.6021, -0.1890, 'Bridge Street', 'en', 'The bench outside the town library, the dry end', unixepoch() - 700 * 86400),
	('01J0MEMBER0000000000000003', 'avner@example.com', 'Avner', NULL, NULL, NULL, 'he', NULL, unixepoch() - 2000 * 86400),
	('01J0MEMBER0000000000000004', 'yael@example.com', 'Yael', 51.5995, -0.1905, 'Station Road', 'he', NULL, unixepoch() - 900 * 86400),
	('01J0MEMBER0000000000000005', 'dov@example.com', 'Dov', 51.6005, -0.1990, 'Mill Lane', 'he', NULL, unixepoch() - 400 * 86400),
	('01J0MEMBER0000000000000006', 'shira@example.com', 'Shira', 51.6050, -0.1880, 'Over the river', 'he', NULL, unixepoch() - 150 * 86400);

INSERT INTO memberships (member_id, community_id, role, status, joined_at)
SELECT id, '01J0COMMUNITY0000000FINCH', CASE id WHEN '01J0MEMBER0000000000000003' THEN 'admin' ELSE 'member' END, 'active', created_at
  FROM members;

INSERT OR IGNORE INTO tag_communities (tag_id, community_id, created_at)
SELECT t.id, '01J0COMMUNITY0000000FINCH', unixepoch() FROM tags t WHERE t.builtin = 0;
