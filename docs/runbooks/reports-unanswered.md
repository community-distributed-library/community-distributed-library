# A member's message to the moderators is unanswered

**From:** `reports_unanswered` (the weekly digest). Events to read: `reports.asked` (a message
written without a loan: report id only), `reports.reply_notify_failed`,
`reports.reporter_notify_failed`.

**Means:** a member wrote to the moderators, on a loan or from the help page, and a week later the
report is still open and no moderator has written back. The member asked a person for help and
heard nothing. The writer's own replies are not an answer; closing the report is, because the
member is told it was closed.

## First look

Counts only, read-only:

```sh
npx --no-install wrangler d1 execute <slug>-core --remote -c "$(node scripts/config.mjs <slug> core)" \
  --command "SELECT COUNT(*) AS waiting, MIN(r.created_at) AS oldest, SUM(r.loan_id IS NULL) AS without_loan FROM reports r WHERE r.status = 'open' AND r.created_at < unixepoch() - 604800 AND NOT EXISTS (SELECT 1 FROM report_replies rr WHERE rr.report_id = r.id AND rr.from_moderators = 1)"
npx --no-install wrangler d1 execute <slug>-core --remote -c "$(node scripts/config.mjs <slug> core)" \
  --command "SELECT COUNT(*) AS moderators FROM memberships WHERE role IN ('moderator', 'admin') AND status = 'active'"
```

- `moderators` of 1: one person reads every report, and may be away. That is the usual cause.
- Were the moderators told? `emails_stuck` and `emails_given_up` say whether mail is going; the
  message to moderators is kind `report` in `pending_emails` and in the notify Worker's logs.
- Never read a report's text or name its writer in a log, an issue or a commit.

## Safe now

- Nothing to change in the data. Tell the library's admin, through the operator, that reports are
  waiting: **Moderation** lists them, oldest first.
- If one person moderates, suggest a second: **Moderation → Members**. Admin settings says the
  same while there is only one.
- Never resolve or dismiss a report yourself, and never write a reply: both are a moderator's
  decision, and both are sent to the member.

## Fix prompt notes

Add after step 1: "This check is about people, not code, unless the moderators were never told.
Only when `report` messages are failing or missing: find why `tellModerators`
(services/core/src/report-filing.ts) did not send for these report ids, and add a test in
`help.test.ts` or `loans.test.ts` that files a report and expects one message per other moderator."
