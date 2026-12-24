# A Worker is failing

**From:** Workers Issues, emailed to the library's admins (shared Workers: every admin). It fires
the first time a new kind of failure happens on a Worker: an uncaught exception, a 5xx answer, or an
error the code logged.

Where the ops Worker has a GitHub App (`npm run ops`), the failure is also an issue labelled
`alert` in the project's repository. The repository is public, so the issue says only which part
failed, this runbook and the alert's id: ask the ops MCP (`explain_alert`) for the rest, and keep
the library's name and the failure's words out of the comments. A repair may start by itself, and
its lines appear on the issue ([repair.md](repair.md)). The same failure adds a line to its
issue while that is open. Close the issue when the fix has been released.

**Means:** depends on the event. The Issue's message is the event name, such as `request.failed`,
`email.send_failed` or `check.failed emails_stuck`. Events that have their own runbook name it in
their `runbook` field.

`markdown.failed <kind>`: an agent asked for Markdown and the library could not write the answer
(a reading page's text, a shared book's card, the front door's `llms.txt`); the agent got one
plain line and 500. People's pages are not affected. Usual cause: core did not answer, so look at
core's own Issues for the same minute first. The web Worker keeps about one request in four, so
one Issue may stand for several failures.

## First look

- Open the Issue from the email: the occurrences, the stack trace (source-mapped to `src/`), and
  the request or cron that failed.
- **Observability**, filter `event` = the Issue's event and the Worker: how often, since when, and
  the version (`$metadata.scriptVersion`) it started with.
- A failure that started with a deploy: compare with `git log` for that day.

## Safe now

- If one deploy broke it, roll that Worker back: **Workers & Pages → `<slug>-<worker>` →
  Deployments → Rollback**, then fix forward.
- Resolve the Issue once it is fixed and deployed; if it comes back, Issues says so.

## Fix prompt notes

Add after step 1: "Quote the Issue's stack trace and the first occurrence's time. Find the commit
that changed that code most recently."
