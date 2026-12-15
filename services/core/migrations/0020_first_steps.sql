-- The card above the shelves that suggests a first thing to list, a neighbour
-- to invite and turning notifications on. "Not now" closes it for good, on
-- every device: when the member closed it, or NULL while it may still show.
ALTER TABLE members ADD COLUMN first_steps_closed_at INTEGER;
