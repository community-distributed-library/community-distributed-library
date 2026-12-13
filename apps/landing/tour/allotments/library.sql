-- The made-up library of things the fourth tour's pictures are taken in
-- (allotments/capture.mjs): six plot holders on two allotment sites, one
-- each side of a railway. Nobody here is real, and neither is anything they
-- lend. Two sites are two places, so the shelves say how far a thing is.
INSERT INTO communities
	(id, slug, name, centre_lat, centre_lng, radius_m, join_policy, loan_days, languages_offered, created_at)
VALUES
	('01J0COMMUNITY0000000FINCH', 'our-street', 'The Two Sites Library', 51.6012, -0.1924, 1500, 'invite', 7, 'en', unixepoch());

UPDATE communities SET type = 'things', texts = json_object(
	'en', json_object(
		'shortName', 'Two Sites',
		'tagline', 'Two allotment sites, one each side of the railway, lending each other what is in their sheds.',
		'about', 'The Two Sites Library belongs to the plot holders of Cemetery Road and Gasworks Lane allotments.'
	)
);

INSERT INTO members
	(id, email, display_name, area_lat, area_lng, area_label, locale, meeting_place, created_at)
VALUES
	('01J0MEMBER0000000000000001', 'jamal@example.com', 'Jamal', 51.5964, -0.1962, 'Gasworks Lane', 'en', NULL, unixepoch() - 30 * 86400),
	('01J0MEMBER0000000000000002', 'edie@example.com', 'Edie', 51.6060, -0.1886, 'Cemetery Road', 'en', 'The Cemetery Road gate, by the honesty box', unixepoch() - 400 * 86400),
	('01J0MEMBER0000000000000003', 'ken@example.com', 'Ken', 51.5964, -0.1962, 'Gasworks Lane', 'en', 'Gasworks Lane, the shed with the flag', unixepoch() - 400 * 86400),
	('01J0MEMBER0000000000000004', 'maureen@example.com', 'Maureen', 51.6060, -0.1886, 'Cemetery Road', 'en', NULL, unixepoch() - 390 * 86400),
	('01J0MEMBER0000000000000005', 'winston@example.com', 'Winston', 51.5964, -0.1962, 'Gasworks Lane', 'en', NULL, unixepoch() - 380 * 86400),
	('01J0MEMBER0000000000000006', 'ola@example.com', 'Ola', 51.6060, -0.1886, 'Cemetery Road', 'en', NULL, unixepoch() - 5 * 86400);

INSERT INTO memberships (member_id, community_id, role, status, joined_at)
SELECT id, '01J0COMMUNITY0000000FINCH', CASE id WHEN '01J0MEMBER0000000000000003' THEN 'admin' ELSE 'member' END, 'active', created_at
  FROM members;

INSERT OR IGNORE INTO tag_communities (tag_id, community_id, created_at)
SELECT t.id, '01J0COMMUNITY0000000FINCH', unixepoch() FROM tags t WHERE t.builtin = 0;
