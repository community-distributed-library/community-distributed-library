-- A member can write to the moderators without a loan: a question, or
-- something wrong with an item. Such a report has no loan and nobody it is
-- about (both columns were nullable from the start); when it is about an
-- item it names the work, as a whole and nobody's copy.
ALTER TABLE reports ADD COLUMN work_id TEXT REFERENCES works(id);

-- The check reports_unanswered reads open reports by age, 96 times a day.
CREATE INDEX reports_status ON reports(status, created_at);
