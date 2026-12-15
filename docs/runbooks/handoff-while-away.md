# A handover is set for a day someone is away

**From:** `handoff_while_away` (the weekly digest). Events to read: `away.set` (a member set or
cleared an away period: whether one is set, and whether it starts later; no dates, nobody named).

**Means:** a pick-up or a return is put forward or agreed for a day that one of the two had
already said they are away. Core refuses such a day (`409 Away`) and the picker leaves those days
out, so a row like this got past both. A member who goes away _after_ a time was set made their
own choice: that is not counted.

## First look

Counts only, read-only:

```sh
npx --no-install wrangler d1 execute <slug>-core --remote -c "$(node scripts/config.mjs <slug> core)" \
  --command "SELECT h.status, h.direction, COUNT(*) AS n FROM handoffs h JOIN loans l ON l.id = h.loan_id WHERE h.status IN ('proposed', 'agreed') AND h.day >= date('now') AND EXISTS (SELECT 1 FROM away_periods ap WHERE ap.member_id IN (l.borrower_id, l.lender_id) AND ap.created_at < h.created_at AND ap.from_day < CAST(strftime('%s', h.day) AS INTEGER) + 86400 AND ap.until_day > CAST(strftime('%s', h.day) AS INTEGER)) GROUP BY 1, 2"
npx --no-install wrangler d1 execute <slug>-core --remote -c "$(node scripts/config.mjs <slug> core)" \
  --command "SELECT COUNT(*) AS periods, SUM(from_day > unixepoch()) AS ahead FROM away_periods WHERE until_day > unixepoch()"
```

- All `back` on a relay: the one handing over on a relay is the previous borrower, whom the check
  does not look at; the row is about the owner. See the fix notes.
- Was the release that added away periods the one before? A handover written by the release
  before it knew nothing of periods.

## Safe now

- Nothing to change in the data. The two people can still meet, or put forward another time; the
  loan page shows both.
- Never cancel a handover or clear a member's away period yourself: both are theirs.

## Fix prompt notes

Add after step 1: "Find how a handover was written for an away day: every `INSERT INTO handoffs`
in services/core/src must come after the away test in `routes-handoffs.ts` (`awayOn`). Add a test
in `away.test.ts` that books through the path you found and expects `409 Away`."
