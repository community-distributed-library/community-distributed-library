# Expectations

What each library is for, written as numbers that production is checked against. This file is the
record: the expectations in force, the values from runs made by hand, the open decisions and the
findings. Incident records are kept in `docs/incidents/`, which git ignores: they name hosts,
Workers and request ids.

Adopted 2026-11-24 (skill: production-expectations). The project already had the parts this asks
for in its own shape, so nothing was rebuilt:

| The skill asks for    | Here                                                                                                            |
| --------------------- | --------------------------------------------------------------------------------------------------------------- |
| An expectation        | A check in `services/core/src/checks.ts`: one count that should be 0, with `means`                              |
| A runner              | `runChecks`, every 15 minutes from core's every-minute cron, per library                                        |
| A run log             | `check_results` (value, previous value, `failing_since`) and `check` points in `cdl_events`                     |
| An alert route        | `check.failed <name>` at error → Workers Issues → ops relay → email (see AGENTS.md)                             |
| Missed runs           | `job_status` / `job_runs` and `job.missed <job>`; `scripts/probe.mjs` from outside, once a day                  |
| A new unhandled error | Workers Issues, first occurrence → ops relay → email                                                            |
| Bounds                | `docs/runbooks/README.md` (Bounds), and each runbook's "Safe now"                                               |
| Release ids           | The Worker version id (`$metadata.scriptVersion` in Workers Logs); times from **Workers & Pages → Deployments** |

## Expectations in force

Each starts from the day of adoption (`change: { release: "adopted 2026-11-24" }`). The owner is
`owner` in the manifest (`libraries.json`, not in git; `libraries.example.json` shows the field),
decided 2026-11-24. `npm run observe` and the ops Worker's `ALERTS_EMAIL` send them every failure
by email. Bounds and `can_wait` are proposals until the owner approves them (`approved_by: "none"`).

| Name                   | Means (what should happen)                                                                            | Expected | Every  | Alerts           | can_wait (proposed)        |
| ---------------------- | ----------------------------------------------------------------------------------------------------- | -------- | ------ | ---------------- | -------------------------- |
| `sign_in_mail_failing` | A member who asks to sign in should get the email.                                                    | 0        | 15 min | email (critical) | until the owner next looks |
| `held_notices_stuck`   | An owner should hear about a request for their item.                                                  | 0, twice | 15 min | email (critical) | until the owner next looks |
| `emails_stuck`         | A follow-up email should go to its member when it is due.                                             | 0, twice | 15 min | email (critical) | until the owner next looks |
| `threads_past_purge`   | A loan's conversation should be deleted within the 90 days members were promised.                     | 0        | 15 min | email (critical) | 1 day                      |
| `backup_missing`       | Last night's snapshot of the database should be in the backups bucket.                                | 0        | 15 min | email (critical) | 1 day                      |
| `gift_unfinished`      | A gift that was handed over should belong to its new owner, with the loan closed.                     | 0        | 15 min | email (critical) | 1 day                      |
| `copy_loan_mismatch`   | A copy should be marked on loan while it is lent, and only then.                                      | 0        | 15 min | weekly digest    | 1 week                     |
| `loan_no_handoff`      | A loan that was agreed should have a handover proposed within two weeks.                              | 0        | 15 min | weekly digest    | 1 week                     |
| `emails_given_up`      | An email to a member should go within its five tries.                                                 | 0        | 15 min | weekly digest    | 1 week                     |
| `webhooks_failing`     | An event should reach each webhook that asked for it.                                                 | 0        | 15 min | weekly digest    | 1 week                     |
| `tokens_abandoned`     | An assistant connection that nobody collected should be revoked.                                      | 0        | 15 min | weekly digest    | 1 week                     |
| `covers_external`      | An item's cover should be kept in the library's own store.                                            | 0        | 15 min | weekly digest    | 1 week                     |
| `gift_not_back`        | A given item should be back on the library shelf once its date has passed.                            | 0        | 15 min | weekly digest    | 1 week                     |
| `languages_not_built`  | Members should be offered every language their library chose, and it should open in one of them.      | 0        | 15 min | weekly digest    | 1 week                     |
| `invite_join_untold`   | A member whose one-person invite was used should be told that their neighbour joined.                 | 0        | 15 min | weekly digest    | 1 week                     |
| `tag_label_missing`    | Every tag and tag group should have a label that can be read, and a rename should reach every reader. | 0        | 15 min | weekly digest    | 1 week                     |
| `reports_unanswered`   | A member who writes to the moderators should have an answer within a week.                            | 0        | 15 min | weekly digest    | 1 week                     |
| `handoff_while_away`   | A handover should be set for a day when neither of the two had said they are away.                    | 0        | 15 min | weekly digest    | 1 week                     |
| `push_gone`            | A member's browser should keep its push subscription.                                                 | 0        | 15 min | weekly digest    | info only                  |

The first four are the promises the product exists to keep: a member can sign in, a loan request
reaches the owner, the emails that follow go, and conversations are gone after 90 days.

Since 2026-12-29 each `means` says what should happen, as a sentence with "should". Until then it
said who was hurt. No name changed, so each check's run log and its Issue carry on.

## First runs

**Not run.** This session was not allowed to read production databases. The scheduled runner keeps
the latest values; the owner can read them, counts only, with:

```sh
set -a; . ./.env; set +a
for slug in $(node -e 'import("./scripts/libraries.mjs").then(({ manifest }) => console.log(manifest().libraries.map((lib) => lib.slug).join(" ")))'); do
  npx --no-install wrangler d1 execute "$slug-core" --remote -c "$(node scripts/config.mjs "$slug" core)" \
    --command "SELECT name, value, failing_since FROM check_results ORDER BY name"
done
```

It reads the slugs from the manifest. Write the values here, with the time.

| Library | Checked at | Values |
| ------- | ---------- | ------ |
| —       | not run    | —      |

## Changes and their expectations

### 2026-11-24: unrouted addresses answered from memory (web)

`apps/web/lib/not-found-page.ts`. An address whose first segment is no route under `app/` gets the
app's 404 page, rendered once per isolate and language and kept in memory for 10 minutes, without
rendering the layout and without asking core. Prompted by an unhandled error on staging: a
scanner's request for a missing file failed while the 404 page and its layout rendered.

- **Behaviour change:** a signed-in member on an unrouted address sees the visitor's 404 page (no
  book suggestion, sign-in link in the footer). A 404 from inside a route (`/works/<missing id>`)
  is unchanged.
- **Expectation:** none new. The outcome is "an address with no route raises no error", which the
  new-unhandled-error alert (Workers Issues) already watches.
- **Worst thing it could newly do wrong:** answer a real page with 404, if a route is ever served
  from outside `app/`'s top-level directories. Nothing the product keeps can count that (core's
  `cdl_events` does not see web's own answers). Guarded by the route list being read from `app/` at
  build time and by the unit tests. Open decision below.
- **Switch:** none but the release. Roll `<slug>-web` back to the previous version.
- **Release:** commit `551e67c` on `main`. Released to staging first, on 2026-11-24 at 23:59 UTC,
  then to every library at 00:01 UTC.
- **First run:** on staging, straight after its release. `/.env`, `/backup.zip` and `/site/.env`
  answered 404 with `x-cdl-cache: memory`. `/`, `/about`, `/login`, `/robots.txt`, `/favicon.ico`,
  `/manifest.webmanifest`, `/llms.txt`, `/.well-known/ard.json`, `/sw.js`, `/icon.svg` and
  `/api/v1/health` answered 200 without it, as they did before the release. Every library answered
  the same after its own release, and `npm run probe` passed. Not checked: a signed-in member on an
  unrouted address, and whether the scanner's error has stopped (it needs a scanner to come back).

### 2026-12-10: gifts (keep it, free to a good home, back on the shelf, they didn't come)

`services/core/src/gifts.ts`, migration `0016_gifts.sql`. A loan can end with the item given to
the borrower (asked during a loan, or listed as free to a good home). The borrower's new copy is
paused for 30 days, then goes back on the library shelf, and the owner is told a week before. A
one-tap "they didn't come" files a report for missed handoffs.

- **Behaviour change:** a loan with `give = 1` closes as `outcome 'given'` when handed over, through
  `give()`. If that throws, the route logs `give.failed` and the daily reminders sweep retries every
  open gift. The daily pass `returnGivenToShelf` flips a copy back to lendable once `paused_until`
  passes, and sends the notices.
- **Expectations:** `gift_unfinished` (critical, 0): gifts still open two days after the handover.
  `gift_not_back` (warn, 0): given copies two days past their date and still paused. Both are
  index-backed (`loans_give_active`, `copies_paused_until`). Outcome events: `give.completed`
  (info: loan id, new copy id, whole or partial) and `give.failed` (error); `shelf_return.back`
  (info: copy id) and `shelf_return.failed` (error). Ids and counts only. Runbook:
  [gift-unfinished.md](runbooks/gift-unfinished.md).
- **Worst thing it could newly do wrong:** a gift that half happens (the loan stays open and the new
  owner has nothing, or has a copy while the loan is still open), and a copy that never comes back
  to the shelf, so neighbours waiting for it are never offered it. `gift_unfinished` counts the
  first and emails; `gift_not_back` counts the second in the weekly digest. "They didn't come" needs
  no new expectation: it files a report through the existing moderator path (the `reports` table),
  which moderators already see. Nothing counts a report left unanswered; see the open decisions.
- **Switch:** none but the release. Roll `<slug>-core` and `<slug>-web` back to the previous
  versions. The migration only adds columns, indexes and the `given` outcome, so rolling the code
  back is safe: nothing reads them, and open gifts stay as they were.
- **Release:** commit `d1ae01e` on `main` (code from `91f5b21`, checks and indexes in `d1ae01e`).
  Backups taken first on every library (`take_backup`, 2026-12-10). Migration 0016 rehearsed on a
  local copy of each library's production database before release: `loans`, `held_notices`,
  `handoffs`, `reports`, `loan_reads`, `ask_offers` and `copies` kept every row, a checksum over
  `loans` matched, and `PRAGMA foreign_key_check` was empty. Released to staging first, on
  2026-12-10, then to every library the same day; landing released with them.
- **First run:** before the release the checks cannot run (`loans.give` and `copies.paused_until`
  do not exist yet), so the before value is "not runnable". After the release, run with `run_check`
  on 2026-12-10: `gift_unfinished` 0 and `gift_not_back` 0 on staging and on the other two
  libraries. There has been no gift since the release, so 0 shows only that the
  runner works; the rehearsal above and the local end-to-end tests (gifts, en and he, phone and
  desktop, books and things) exercised the path. Not done: a gift end to end on staging.

### 2026-12-10: a backup on demand never replaces the nightly one (core, ops)

- **Change:** `take_backup` and `POST /v1/admin/backup` write `d1/<date>T<time>.sql` beside the
  nightly `d1/<date>.sql`, never over it. Before, a backup taken after a mistake could replace the
  last good copy.
- **Expectation:** the existing `backup_missing` (a snapshot of today, or of yesterday before 04:00
  UTC, is in the bucket). It now also counts a snapshot taken on demand that day, so the runbook's
  "take one now" clears it. No new check: nothing new to count.
- **Switch:** the release; roll core back.
- **First run:** before the release, 0 on every library. After it (2026-12-10, `fleet_status`), 0
  on every library. No on-demand backup has been taken since, so 0 shows only that the check runs;
  `backup.test.ts` and `checks.test.ts` exercise the new names.

### 2026-12-11: a library answers a request that prefers Markdown with Markdown (web, contracts, landing)

- **Change:** a request whose `Accept` names `text/markdown` and weighs it at least as much as
  HTML (an agent; never a browser) is answered with Markdown, in English, by each library as by
  the project's website (one rule, `@cdl/contracts/accept`). The front door and `/connect`: the
  library's `llms.txt`. `/about`, `/terms`, `/privacy`: that page's own text, also at `/about.md`
  and so on. A shared book or thing: its public card (title, authors, the library's name). A
  page for members: a signpost to the tools, 401 with no session and 406 with one. A page for a
  person to act on (sign in, join, the sign-in link itself): a signpost, 406. No page: 404.
  `llms.txt` now carries the library's tagline and its about text. Every answer that depends on
  `Accept` says `Vary: Accept`, and a public page's HTML names its Markdown in a `Link` header
  (`rel="alternate"`); otherwise a browser's page is as it was. On the website the shared rule
  also reads a weight written after a space (`text/markdown ;q=0.5`), which the old copy did not.
- **Worst thing it could newly do wrong:** hand an agent something of a member's. Tests hold
  what prevents it: the answer is chosen in the Worker before any page runs
  (`apps/web/lib/markdown.ts`), from the address read as the router reads it; a page is never
  rendered for an address that is a page; and the public texts are fetched with no cookie and
  no token. An address that is no page (the API, a file) goes to the app as it always did; if
  the app has nothing there and answers with its HTML not-found page, the agent gets the plain
  Markdown 404 in its place.
- **Outcome event:** `markdown.answered`, with the kind of answer (`front`, `reading`, `card`,
  `person`, `members`, `missing`) and its status. Not the address, which may name a book or
  carry a sign-in link, and nothing of who asked. It is a log line of the web Worker, kept at
  that Worker's head rate (0.25 unless the manifest says otherwise), so each kept line stands
  for 4 answers: good for volumes, not for exact counts.
- **Expectation:** no answer fails. `markdown.failed` (an error, keyed by kind) is logged when a
  public text could not be written, and the agent gets one plain line and the links, 500. That
  includes core not answering: a reading page's text and a card are not written without the
  library's name and type. An address nobody could read (a malformed book id) is a 404, not a
  failure. The error becomes a Workers Issue for the library's admins; runbook
  [new-failure.md](runbooks/new-failure.md). There is no check in `checks.ts`: nothing is
  stored that a count could be taken of.
- **What the head rate does to the alert:** `markdown.failed` is logged by the web Worker, so
  only about one failing request in four is kept, and the first failures may pass unseen. The
  stream behind it that is never sampled is core's: when core is the cause (the usual one), its
  own errors are logged in full and its 5xx answers are always kept. A fault in the web
  Worker's own Markdown code has no such stream.
- **Switch:** none but the release; roll the library's web Worker back.
- **Rulings made while building, for the owner to overturn:** a 401 carries no
  `WWW-Authenticate` (the page takes a cookie, and naming a scheme would promise a token that
  does not work there); the card leaves out how many copies there are and how many wait;
  negotiated answers are `no-store`. The owner let all three stand (2026-12-11).
- **Decided by the owner (2026-12-11):** the web Worker's logs rate stays at 0.25, with what
  that does to the alert, above; `robots.txt` lets the assistants that fetch for a person
  (`ChatGPT-User`, `Claude-User` and the like) read the front door, `/terms`, `/privacy`, a shared
  book's page and each one's Markdown, as it already let them read `/about`: what a visitor who
  is not signed in may read, such an assistant may read. Search and training crawlers
  stay shut out of everything.
- **Release:** `b69f248`, 2026-12-11: shared Workers 16:16 UTC, the trial library 16:17, every
  library by 16:21. No database change.
- **First run:** 2026-12-11, after the release, on each of the three libraries, asked by nobody
  with `Accept: text/markdown`: front door, about, terms, privacy and a shared item's card 200;
  a member's page 401; the sign-in page 406; an address with no page 404; all Markdown, in
  English with another language's cookie. The same pages as HTML: 200, with `Vary: Accept` and the `Link`
  to their Markdown. The website: Markdown and HTML as asked. Before the release these
  addresses answered HTML to every request, so there is no earlier value to compare. No
  `markdown.failed` and no new Issue; every library's checks as they were. Not yet tried: a
  signed-in member's page (406), by a person.

### 2026-12-11: a tag's labels in any language (contracts, core, web, packs)

- **Change:** a tag and a tag group had a label in each of two languages, two columns. They now have
  `labels`, one JSON object keyed by language code (migration 0018), filled from the two columns.
  A moderator writes a label in each language the library offers; the API and the assistant
  tools take at least one, and refuse a language that is not built. What is stored is what was
  written: a tag written in one language only stores no label in another. A reader sees the label in
  their own language, else the library's, else English, else any there is; the tags every
  library starts with are named by the language packs (`tags.ts`) where their row has no label
  in a language. The old columns stay, and every write fills them (its own language, else
  English, else any), for the release before.
- **While the old columns exist** the API's answer still carries a label in both languages
  for every tag: the one written, or the old column's copy. The web release before this one
  reads those two directly, so web can be rolled back alone and no tag goes blank. With two
  languages built a reader sees the same either way. When a later migration drops the old
  columns, the answer becomes exactly what was written.
- **The copy made of the old columns** has one exception: in a library of one language, a tag a
  moderator made with the same words in both columns keeps that one language only. The other
  was a copy the release before made, and as a label it would stay behind at the next rename.
- **Expectation:** `tag_label_missing` (warn, 0): a tag or a group whose `labels` is missing,
  unreadable, not an object or empty, or says something else than the old column for the same
  language. A page is given the old columns when `labels` cannot be read, so a tag is never
  blank. Runbook: [data-drift.md](runbooks/data-drift.md#tag_label_missing). No outcome event:
  tag edits are in the moderation log already, and the check reads the rows themselves.
- **Worst thing it could newly do wrong:** a tag shows no name, or the name it had before a
  rename. The first cannot happen while the old columns are there. The second is what a
  rollback of core would cause, so the migration adds four triggers: a tag or group written by
  the release before (old columns only) gets or updates its `labels` in the same statement. A
  write that brings its own `labels` is left alone.
- **Switch:** none but the release. Core or web can each be rolled back alone. After a rollback
  of core, a tag renamed in a library of one language holds the new words under both languages
  (the release before writes both columns); nothing is lost.
- **Rulings made while building, for the owner to overturn:** every offered language's field
  stays required on the moderators' page (the API asks for one); an edit lays labels over what
  is stored and never removes a language; a value typed in the tagging queue is labelled in the
  language its writer reads in; each field label names its language in that language; two
  hints that said "in both languages" now say "in the library's languages" (one of them, under
  "Missing a tag? Suggest one", is read by members).
- **Release:** commit `f07da98` on `main`, 2026-12-11. Backups first, then the migration rehearsed
  on a copy of every library (every table's row count unchanged, foreign keys whole). The shared
  Workers at 14:33 UTC, the trial library at 14:34, then every library by 14:38.
- **First run:** before the release the check could not run (it needs the new column). After it,
  run by hand on every library through the ops tools, 14:35 to 14:40 UTC: 0 on each. Counted in
  each database as well: no tag and no group without `labels`, four triggers. The trial library's
  front page names its tags. No request answered 5xx in the half hour around the release. No
  moderator has edited a tag since, so the page with one field per language has run in tests only.

### 2026-12-11: a library's languages come from the languages built (contracts, core, web)

- **Change:** which languages a library may offer was a fixed list of two, written into the
  contracts, two `CHECK`s in the database, the settings page, the language switch and the proxy. It
  is now whatever `packages/languages` builds. Two new columns (`languages_offered`,
  `language_default`, migration 0017) hold a library's choice; the old ones stay untouched for the
  release before. What is stored is settled against what is built on every read. An admin ticks
  languages instead of choosing one of three combinations.
- **Expectation:** `languages_not_built` (warn, 0): a library that stored a language this release
  does not build, or opens in one it does not offer. Nothing fails for members when it is 1: they
  are offered fewer languages than the admin chose. Runbook:
  [data-drift.md](runbooks/data-drift.md#languages_not_built). No outcome event: saving settings
  already writes the moderation log, and the check reads the stored choice itself.
- **Worst thing it could newly do wrong:** a library that offered a second language stops offering it, or
  opens in English, after the release. The migration copies each library's choice across, and the
  check counts a library whose choice is not built. Core's Worker must not run before its
  migration; `scripts/deploy.mjs` applies the migration first and stops the library if it fails.
- **Switch:** none but the release. Rolling back is safe: the old columns were never written by
  the new code, so the release before reads what it last stored. A change of languages made
  after the release is not seen by the release before. **The reverse holds too:** the new columns
  are filled once, by the migration. A change of languages saved while the release before is
  running (core rolled back, or core's deploy failed after its migration ran) goes to the old
  columns only, and the new code would then show the older choice. Before releasing core again
  after either, copy the choice across once more, per library:
  `UPDATE communities SET languages_offered = languages, language_default = default_locale`
  (a change to production data: ask the owner first). The check cannot see this case: both
  choices are built.
- **Release:** commit `9faf57a` on `main`. Backups first, then the migration rehearsed on a copy
  of every library (every table's row count unchanged), then shared, staging at 12:53 UTC on
  2026-12-11 and the other two libraries at 12:54–12:57 UTC.
- **First run:** before the release the check was not runnable (it needs migration 0017). After
  it, on 2026-12-11: `languages_not_built` 0 on staging and on the other two libraries. Each
  library's stored choice was read before and after the copy and is the same (one offers two
  languages and opens in the second; two offer English). The one with two still answers right to left
  with its link to English; an English-only one shows no language link. Not done: an admin
  ticking languages in production.

### 2026-12-11: whoever invited a neighbour hears when they join (contracts, notify, core, mcp)

- **Change:** a member who made a one-person invite was told nothing when it was used; they had to
  look at their settings. Core now tells them when the neighbour's membership is made: a
  notification on their phone, or an email, in their own language, with the neighbour's name as
  it stands (the part of their address before the @, until they choose one) and a link to their
  invites. It is kept as news, so an assistant can say so too; the notice keeps no name. A link
  made for many (an event, a sign on the street) tells nobody at each join.
- **Expectation:** `invite_join_untold` (warn, 0): a neighbour who joined from a one-person invite
  between a day and 15 minutes ago, whose inviter is still a member and has no `invite_joined`
  notice from that time. Telling keeps the notice before it sends, so the check says "core never
  tried"; whether the message then arrived is `emails_stuck` and `emails_given_up`. Runbook:
  [delivery-degraded.md](runbooks/delivery-degraded.md#invite_join_untold).
- **Outcome events:** `invite.join_told` (info: invite id), `invite.join_untold` (info: invite id,
  reason `for_many` or `inviter_gone`), `invite.join_tell_failed` (error: invite id). Ids only.
- **Worst thing it could newly do wrong:** stop a neighbour joining because the telling failed.
  The telling runs after the membership is made and its failure is caught and logged; the join
  answers the same either way.
- **Switch:** none but the release. Release order matters: notify first (it must know the new
  kind, or it refuses the message and the inviter hears nothing), then core; `scripts/deploy.mjs`
  releases them in that order. Rolling core back stops the messages; nothing stored changes shape.
- **Release:** commit `9faf57a` on `main`, with the languages change above: staging at 12:53 UTC
  on 2026-12-11, the other two libraries at 12:54–12:57 UTC.
- **First run:** before the release the check did not exist. After it, on 2026-12-11:
  `invite_join_untold` 0 on staging and on the other two libraries. There has been no join from a
  one-person invite since the release, so 0 shows only that the runner works. Core's tests
  exercise the join, the news and the check (`invite-joined.test.ts`); notify's the words in both
  languages. Not done: a join from a one-person invite on staging, end to end.

### 2026-12-11: the weekly email counts the week's joins, and those by a shared link (core, ops)

- **Change:** a join from an invite link that many people can use (an event, a sign on the street)
  tells nobody as it happens, so whoever made the link had no way to learn that it worked short of
  reading the member list. The Monday email to admins now says how many joined each library in
  the week and how many of them came by such a link ("12 members (3 joined this week, 2 of them by
  a shared link; 9 active)"). A week when nobody joined reads as it did before. Counts only.
- **Expectation:** none new. The two numbers (`joins_7d`, `joins_by_shared_link_7d`) are counted
  by the daily `snapshot` job with the rest of the line; a snapshot that does not run is already a
  late job (26 hours), and a digest that is not sent is `digest.not_sent`.
- **Outcome events:** none new; the numbers are `snapshot` points in `cdl_events`.
- **Worst thing it could newly do wrong:** make the snapshot job fail, and with it every number in
  the line. Each count is one read of tables the job already reads; core's test runs the job
  against a migrated database with joins of each kind.
- **Switch:** none but the release. Core first (it counts), then ops (it reads); in the other
  order the email leaves the joins out, as for a week with none.
- **Release:** commit `4dbee81` on `main`: the shared Workers and staging at 20:34–20:35 UTC on
  2026-12-11, the other two libraries by 20:39 UTC.
- **First run:** not yet. Before the release the numbers did not exist. They first appear after
  the 03:20 UTC snapshot on 2026-12-12, and in the email on Monday 2026-12-14. After the release
  every library answers, no job is late and no check changed.

### 2026-12-15: a member can write to the moderators without a loan (contracts, core, web, tools)

- **Change:** the moderators could be reached only by reporting a loan. Now the menu has "Need
  help?", and an item's page has "Something wrong with this item? Tell the moderators" (not shown
  to moderators). Both open `/help`: one box, sent to the moderators as a report of kind `other`
  with no loan and nobody it is about; an item is named as a whole (`reports.work_id`, migration
  0019), never as one neighbour's copy, and its owners are not told. The member reads the answers
  on the same page. A moderator's message goes to the other moderators; with none it is refused
  (409) and the page shows no form: a moderator is pointed to the library's admin, an admin alone
  to the project's site and to appointing a second moderator, which admin settings also suggests.
  Assistants get `ask_moderators` and `my_moderator_messages`.
- **Expectation:** `reports_unanswered` (warn, 0): reports still open after 7 days with no reply
  from a moderator, with or without a loan. Runbook:
  [reports-unanswered.md](runbooks/reports-unanswered.md).
- **Outcome events:** `reports.asked` (info: report id, `about` `item` or `none`). Ids only; never
  the text, the writer or the item.
- **Worst thing it could newly do wrong:** fill the moderators' inboxes. A member may send five a
  day (assistants are also held to the message limit), and each is at most 1,000 characters.
- **Switch:** none but the release. The migration adds a nullable column and an index, so the
  release before runs on the migrated database; apply it before core is released.
- **Release:** commit `b598b4e` on `main`, with the box above the shelves (migration 0020) and the
  loan rules on About: staging at 11:48 UTC on 2026-12-15, the other two libraries by 11:51 UTC.
  Migrations 0019 and 0020 were applied to each library's database before its core.
- **First run:** before the release the check did not exist. After it, at 12:00 UTC on 2026-12-15:
  `reports_unanswered` 0 on staging and on the other two libraries. No library had an open report,
  so 0 shows only that the runner works. Core's tests exercise sending, the limit, the refusal for
  a lone moderator, the moderator's page without a loan and the check (`help.test.ts`). Not done:
  a message sent from `/help` on staging and answered, end to end.

### 2026-12-15: away is a period, and it no longer stops a request (contracts, core, web, tools, notify)

- **Change:** a member was away until one day, from the moment they said so, and nobody could ask
  for their things until then. Now away is a period, from a day (today unless given) until a day,
  kept in its own table (`away_periods`, migration 0021; one period a member for now, the table
  takes more). It hides nothing and refuses no request. Its days are left out of the times to
  meet, for either person of a loan, and the two weeks offered run on past them; core refuses a
  handover put forward for such a day. An item's page says when its owner is away, also ahead of
  time. A request to an owner who is away tells them the pick-up waits for their return. Whoever
  is away today is still not offered a waiting copy, nor sent a neighbour's ask. On the help page,
  when every moderator is away the member is told when the first is back; an admin never counts
  as away there. Assistants get `set_away` and `clear_away`.
- **Expectation:** `handoff_while_away` (warn, 0): handovers put forward or agreed for a day one
  of the two had already said they are away. Runbook:
  [handoff-while-away.md](runbooks/handoff-while-away.md).
- **Outcome events:** `away.set` (info: `set` 0 or 1, `ahead` 0 or 1). No dates, nobody named.
- **Worst thing it could newly do wrong:** offer no day at all, so a loan cannot be handed over.
  The picker looks up to 120 days ahead for its fourteen; `loan_no_handoff` already counts an
  accepted loan with no time set.
- **Switch:** none but the release. The migration adds a table and copies running periods into
  it; `members.away_until` stays, unread, so the release before runs on the migrated database
  (it then sees nobody new as away, which only lets a request through). Apply it before core.
- **Release:** commit `68d87e1` on `main`: staging at 14:03 UTC on 2026-12-15, the other two
  libraries by 14:06 UTC. Migration 0021 was applied to each library's database before its core.
  No member was away at the time, so no period was carried over.
- **First run:** before the release the check did not exist. After it, at 14:15 UTC on 2026-12-15:
  `handoff_while_away` 0 on staging and on the other two libraries. No library had an away
  period, so 0 shows only that the runner works. Core's tests exercise the period, the picker,
  the refusal and the check (`away.test.ts`); the browser tests the settings line, the item's
  page and the picker's line. Not done: an away period set by a member on staging, and a time
  chosen around it, end to end.

### 2026-12-15: a listing says the day it was listed (contracts, core, tools)

- **Change:** every copy on the shelves and in a search now carries `listedOn`, the day it was
  listed (UTC). The hour is not told. The shelves already came newest first; with the day, a
  moderator's assistant can be asked for "the books added today". No page shows it yet.
- **Expectation:** none new: nothing to count. It is read from `copies.created_at`, which every
  row has, and a core test holds it on the shelves and in a search.
- **Worst thing it could newly do wrong:** a web Worker released before its core would refuse a
  listing without the day. A deploy takes core before web, so the order holds.
- **Switch:** the release; roll core back after web.
- **Release:** commit `170a833` on `main`: staging at 19:38 UTC on 2026-12-15, the other two
  libraries by 19:40 UTC, core before web in each. Afterwards every library's health answered,
  and one library's shelves, read through its MCP, gave a day on each of the 24 copies of the
  first page.

### 2026-12-15: the copy card links to how borrowing works, and says nothing of fines (web)

- **Change:** under the note field of a copy, the line "Late? A reminder, never a fine." is gone;
  one quiet link, "How borrowing works", is left, to the same place (`/about#late`). That part of
  the about page now has that title and tells a loan in short lines: the ask, the owner's answer,
  the handover code, the length, more time, the return, the reminders, and that there is never
  any payment. The about page as Markdown says the same.
- **Expectation:** none new: words only, nothing to count. The records of every string and long
  page hold the words, and browser tests hold the link and the lines.
- **Worst thing it could newly do wrong:** a line that says what the library does not do. Each was
  read against core: reminders three days before and one day after, moderators after 14 days, two
  extensions, either side marks the return.
- **Switch:** the release; roll web back.
- **Release:** commit `2613075` on `main`: web to staging, then to the other two libraries, by
  22:59 UTC on 2026-12-15. Afterwards each library's health answered and its about page carried
  the new lines and not the old title.

### 2026-12-24: a failure can start a private repair session (ops)

`services/ops/src/repair.ts`, `repairs.ts`, `routine.ts`, `evidence.ts`. When the ops Worker opens a
new `alert` issue and repairs are on, it starts a Claude Code routine, "the fixer", with one line:
the alert's id, the issue's number and the repair's id. The session reads a starved copy of the
alert through the ops MCP, and ends in a pull request, or a comment that there is nothing to fix or
that a person is needed. The ops Worker writes a fixed line on the issue at each step. This stage
ends at a pull request a person merges: nothing merges or releases by itself.
[runbooks/repair.md](runbooks/repair.md) says how to set it up and stop it.

- **Expectation:** no new count yet. A repair that cannot start is `repair.not_fired`, an error the
  ops Worker logs, so a Workers Issue and an email. The count of repairs that stalled comes with
  stage 4 of the design.
- **Worst thing it could newly do wrong:** write something private in public: held by the test
  that every line the Worker writes is a constant, and by the fixer's key, which reads an alert with
  its quoted words cut. Start sessions without end: held by one row for each failure (one failure is
  repaired once), by the Worker's own cap of 5 repairs in 24 hours (a stranger who varies a
  failure's words makes a new failure each time; the 6th says so on its issue, emails the
  operator, and starts nothing), and the routine's limit of 30 an hour.
- **Switch:** `set_repairs` on the ops MCP; with it off, failures become issues and nothing more.
  It starts sessions only: whether the rules may merge what a session proposes is `set_merges`.
- **Release:** 2026-12-24, with the routine's id and token set on the ops Worker by `npm run ops`.
- **First run:** 2026-12-25 at 00:01 UTC, started by hand (`repair_alert`) with repairs off, for an
  alert of the web Worker some days old. The ops Worker wrote "A repair has started" on the issue.
  Seven minutes later the session opened a pull request from a `claude/` branch: a cause it had
  reproduced in the real runtime, a fix of a few lines and two tests that fail without it. The
  second reading found nothing, CI passed, a person merged it, and it was released. One thing did
  not work: the ops Worker refused the session's `repair_outcome` because repairs were off, so the
  issue never got its line about the pull request. A repair started by hand now reports its ending
  whatever the switch says.
- **Turned on:** 2026-12-25 at 01:38 UTC (`set_repairs`), with merging by the rules off
  (`set_merges`): a new failure starts a session, and a person merges what it proposes.
  `repair_status` on the ops MCP says how both switches stand.
- **A session that never reports:** its repair is stopped after six hours, with a line on the
  issue and an email to the operator, so no repair stays started for ever. Seen on 2026-12-25 at
  07:00 UTC: the first run's repair, which had never been told how it ended, was stopped by the
  hourly pass, with its line and its email.
- **Without a GitHub credential:** since 2026-12-25 the routine has no repository, and the
  session proposes through the ops Worker (`propose_repair`). First run that day at 14:34 UTC,
  started by hand for the same alert: the session cloned the public repository, found that main
  already held the fix, and ended as "nothing to fix" 75 seconds later through `repair_outcome`.
  The ops Worker wrote its fixed line and then the session's account, marked as the session's.
  **Not seen yet:** a pull request opened by the ops App for a session. No failure since has
  needed a fix; the first one that does is that path's first run, and is recorded here.

### 2026-12-24: a repair's pull request may be merged by rules, to staging only (ops)

`services/ops/src/gate.ts` (`judge`), `hook.ts`, `repair.ts` (`consider`). GitHub tells the ops
Worker (`POST /github`, signed) when a repair's pull request or its checks change, and an hourly
pass catches what a lost message missed. When every rule holds (a small change to ordinary source,
with a test that checks something, no access code, no reach outwards, `check` and the second
reading's `review/verdict` green), the ops Worker merges it. A merge reaches the staging library
through the Deploy workflow; production waits for the owner. [runbooks/repair.md](runbooks/repair.md)
lists the rules and what each asks of a person.

- **Expectation:** no repair is merged that a rule refuses: held by the tests of `judge`. A failure
  of the hook or the hourly pass is `repair.hook_failed` or `repair.pass_failed`, an error of the ops
  Worker, so a Workers Issue and an email; a pass in which every repair failed is recorded as a
  failed run of the `repairs` job. A repair the gate has not decided for a day is counted in the
  Monday digest.
- **Worst thing it could newly do wrong:** merge a change that is wrong in a way a match over a diff
  cannot see (a changed constant, an early return). Held only by the other layers: CI, the second
  reading, and staging. The gate is crude on purpose and errs towards waiting. Merge by a session
  that goes round the gate: until the owner settles the four points in the runbook ("Before this
  is turned on, the owner decides"), the gate is advisory.
- **Switch:** `set_merges` off (no pull request is read or merged; apart from `set_repairs`, so
  repairs can run while every merge is a person's), the label `hold` on one issue, or roll
  the Worker back.
- **Release:** not yet. **First run:** by hand, recorded here when it happens.

### 2026-12-29: a privacy check that cannot ask convo is broken, not passing (core)

- **Change:** `threads_past_purge` asks convo how many conversations are past their purge. When
  convo did not answer, the check read 0 and passed. Now the run logs `check.broken`, an error, and
  keeps no new value for the check. A convo too old to have the call is broken the same way.
- **Expectation:** none new. A check that cannot run is `check.broken`, an error of core, so a
  Workers Issue and an email; runbook [new-failure.md](runbooks/new-failure.md).
- **What must stay true:** a library whose convo answers is checked as it was. Core's tests hold
  both (`checks.test.ts`).
- **Switch:** the release; roll core back.
- **Release:** not yet.
- **First run:** before the release, on 2026-12-29 (`fleet_status`): `threads_past_purge` failing
  on none of the three libraries. With the code before, a convo that does not answer reads the
  same, which is the fault. After the release: the same read, and no `check.broken`, recorded here.

## Open decisions

1. **On call.** Nobody is on call: alerts are email to the library's admins and the operator, read
   when they look. With narrow bounds, harm stands until then. Decide what an agent may do alone
   when a critical check keeps rising and nobody answers (proposed: roll back the Worker whose
   release the evidence names, and re-run a job). The design of the repair loop
   (kept outside git) widens this, and the decision closes at stage 3, by the owner's hand.
2. **can_wait** per expectation, as proposed in the table.
3. **Acknowledging an alert.** Issues emails on the first occurrence only, so a failing check does
   not repeat by email while its Issue stays open. Resolving the Issue re-arms it. There is no way to
   acknowledge in the ops alert store. Decide whether that is enough.
4. **A real page answered 404 from memory** cannot be counted from kept data (above). Decide whether
   web should report `x-cdl-cache: memory` answers to core as `cdl_events` points, sampled.
5. **Reports left unanswered.** "They didn't come" reports, like every report, are not counted for
   age. Decide whether a check should count reports open past a week.
6. **Expectations not yet written**, proposed for later: a member's location is only ever stored
   snapped (privacy promise); an erased member leaves no personal data behind.
