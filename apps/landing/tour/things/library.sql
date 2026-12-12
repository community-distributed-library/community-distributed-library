-- The made-up library of things the second tour's pictures are taken in
-- (things/capture.mjs): six neighbours in one block of flats. Nobody here is
-- real, and neither is anything they lend. One block is one place, so the
-- library is compact: no distances are shown.
INSERT INTO communities
	(id, slug, name, centre_lat, centre_lng, radius_m, join_policy, loan_days, languages_offered, created_at)
VALUES
	('01J0COMMUNITY0000000FINCH', 'our-street', 'Our Block Library', 51.6012, -0.1924, 300, 'invite', 7, 'en', unixepoch());

UPDATE communities SET type = 'things', compact = 1, texts = json_object(
	'en', json_object(
		'tagline', 'One block of flats, lending each other what is in its cupboards.',
		'about', 'Our Block Library belongs to the people of one block of flats.'
	)
);

INSERT INTO members
	(id, email, display_name, area_lat, area_lng, area_label, locale, meeting_place, created_at)
VALUES
	('01J0MEMBER0000000000000001', 'noor@example.com', 'Noor', 51.6012, -0.1924, 'The block', 'en', NULL, unixepoch() - 900 * 86400),
	('01J0MEMBER0000000000000002', 'wilf@example.com', 'Wilf', 51.6012, -0.1924, 'The block', 'en', 'Flat 3, ground floor. The door with the boot scraper', unixepoch() - 2000 * 86400),
	('01J0MEMBER0000000000000003', 'bea@example.com', 'Bea', 51.6012, -0.1924, 'The block', 'en', 'Flat 9. Follow the music', unixepoch() - 700 * 86400),
	('01J0MEMBER0000000000000004', 'kofi@example.com', 'Kofi', 51.6012, -0.1924, 'The block', 'en', 'Flat 6, second floor', unixepoch() - 500 * 86400),
	('01J0MEMBER0000000000000005', 'magda@example.com', 'Magda', 51.6012, -0.1924, 'The block', 'en', NULL, unixepoch() - 300 * 86400),
	('01J0MEMBER0000000000000006', 'stan@example.com', 'Stan', 51.6012, -0.1924, 'The block', 'en', NULL, unixepoch() - 100 * 86400);

INSERT INTO memberships (member_id, community_id, role, status, joined_at)
SELECT id, '01J0COMMUNITY0000000FINCH', CASE id WHEN '01J0MEMBER0000000000000002' THEN 'admin' ELSE 'member' END, 'active', created_at
  FROM members;

INSERT OR IGNORE INTO tag_communities (tag_id, community_id, created_at)
SELECT t.id, '01J0COMMUNITY0000000FINCH', unixepoch() FROM tags t WHERE t.builtin = 0;
