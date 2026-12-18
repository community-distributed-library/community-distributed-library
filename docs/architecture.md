# Architecture

How the parts fit, in pictures. Each section names the files that decide what its picture shows:
when the two disagree, the code is right and the picture needs changing.

- [The Workers](#the-workers)
- [Who keeps what](#who-keeps-what)
- [The code](#the-code)
- [A loan, start to finish](#a-loan-start-to-finish)
- [Telling a member](#telling-a-member)
- [Scheduled work](#scheduled-work)
- [When something is wrong](#when-something-is-wrong)
- [Signing in](#signing-in)
- [Connecting an assistant](#connecting-an-assistant)
- [Links nothing checks](#links-nothing-checks)

## The Workers

A library is five Workers of its own, named `<slug>-<service>`. Every library also uses a few
shared ones, named `cdl-<service>`. Workers call each other over service bindings only: none but
web, mcp, ops, reports and landing has a public address. The landing Worker is this project's own
front page: it is deployed only when the manifest gives it an address (`shared.landing.host`), so
someone else's libraries run without it.

```mermaid
flowchart LR
  member([Member's browser])
  assistant([Member's assistant])
  operator([Operator's assistant])

  subgraph library [One library: slug-*]
    web[web<br/>pages and forms]
    mcp[mcp<br/>OAuth and tools]
    core[core<br/>/v1 API, the record]
    notify[notify<br/>email and push]
    convo[convo<br/>loan messages]
  end

  subgraph shared [Shared by every library: cdl-*]
    metadata[metadata<br/>book lookup]
    reports[reports<br/>browser reports]
    ops[ops<br/>operator tools, alerts]
    landing[landing<br/>the project's front page, optional]
  end

  member --> web
  member -. CSP and network reports .-> reports
  assistant --> mcp
  operator --> ops
  web -- CORE --> core
  web -- MCP --> mcp
  mcp -- CORE, CORE_INTERNAL --> core
  core -- NOTIFY --> notify
  core -- CONVO --> convo
  core -- METADATA --> metadata
  ops -- LIBRARY_SLUG --> core
```

| Arrow                     | What crosses it                                                         |
| ------------------------- | ----------------------------------------------------------------------- |
| web → core                | Every page and form, as `/v1` calls with the member's session token     |
| web → mcp                 | What an assistant asked for, to show on the consent page                |
| mcp → core                | `/v1` calls as the member; `CORE_INTERNAL` trades a consent for a token |
| core → notify             | `send` (email) and `push`                                               |
| core → convo              | A loan's thread: read, post, close, erase; convo's checks and jobs      |
| core → metadata           | `lookup` by ISBN                                                        |
| ops → each library's core | Counts, job runs, checks and backups (`Internal` in core's `index.ts`)  |

Decided by: `services/*/wrangler.jsonc`, `apps/*/wrangler.jsonc`, and `scripts/libraries.mjs`
(`SERVICES`, `SHARED_SERVICES`), which writes each library's own config from them and sets the
deploy order: notify, convo, core, mcp, web.

## Who keeps what

Each Worker owns its storage; no Worker reads another's.

| Worker   | Keeps                                                                      | In                                   |
| -------- | -------------------------------------------------------------------------- | ------------------------------------ |
| core     | Members, shelves, loans, handoffs, invites, notices, check and job results | D1 `<slug>-core`                     |
| core     | Covers and photos; nightly snapshots (30 days)                             | R2 `<slug>-images`, `<slug>-backups` |
| core     | Events as ids and counts                                                   | Analytics Engine `cdl_events`        |
| convo    | Loan messages, deleted 90 days after the loan closes                       | D1 `<slug>-convo`                    |
| mcp      | Assistants' registrations and grants                                       | KV                                   |
| notify   | Nothing                                                                    |                                      |
| web      | Nothing; the session is a cookie                                           |                                      |
| metadata | Book details by ISBN                                                       | D1 `cdl-metadata`                    |
| reports  | Browser reports as counts                                                  | Analytics Engine `CDL_REPORTS`       |
| ops      | Alerts received (90 days), its own job runs, operator sign-ins             | D1 `cdl-ops`, KV                     |

Logs and events carry ids and counts. They never carry a name, an email, a meeting place, message
text or a search term.

## The code

npm workspaces. An arrow means "imports".

```mermaid
flowchart BT
  languages[packages/languages<br/>every word, per language]
  contracts[packages/contracts<br/>schemas, OpenAPI, log, shared lists]
  tools[packages/tools<br/>what an assistant can do]
  design[packages/design<br/>tokens, conventions]

  contracts --> languages
  tools --> contracts
  core[services/core] --> contracts & languages
  notify[services/notify] --> contracts & languages
  small[services/convo, metadata, reports, ops] --> contracts
  mcp[services/mcp] --> contracts & tools
  web[apps/web] --> contracts & languages & tools & design
  landing[apps/landing] --> contracts
```

- No service imports another service. What two Workers must agree on lives in
  `packages/contracts`.
- contracts, core and `scripts/` take only the language codes (`@cdl/languages/codes`), never the
  words.
- The films are made in a separate repository. Only the finished files come here, in
  `apps/landing/site/video/`, each under a name it has never had.

## A loan, start to finish

```mermaid
stateDiagram-v2
  [*] --> requested: a member asks
  [*] --> accepted: an offer on an ask is taken
  requested --> accepted: owner says yes
  requested --> declined: owner says no
  requested --> cancelled: called off
  accepted --> cancelled: called off
  accepted --> active: handed over
  active --> completed: returned, passed on, or given
  active --> lost: reported lost
  declined --> [*]
  cancelled --> [*]
  completed --> [*]
  lost --> [*]
```

- A closed loan carries an outcome: `returned`, `relayed` (the next reader took it straight from
  this one), `given` (the borrower keeps it), `cancelled` or `lost`.
- "Called off" is the borrower or owner cancelling, the copy being lost or given away while others
  wait, or a moderator closing a loan with a suspended member.
- Handing over and returning each happen two ways: a tap (`/handed`, `/returned`) or a handoff
  code. A handoff is its own small record: proposed, agreed, then completed or cancelled.
- No assistant tool can hand over or return: a person has to be there.

Decided by: `LoanStatus` and `LoanOutcome` in `packages/contracts/src/loans.ts`; the changes are in
core's `routes-loans.ts` (request to return), `routes-loan-gifts.ts`, `routes-handoffs.ts`,
`routes-asks.ts`, `gifts.ts`, `sets.ts`, `routes-reports.ts` and `routes-admin.ts`.

## Telling a member

Push first. The email follows five minutes later, and only if the member has not opened the app.

```mermaid
sequenceDiagram
  participant R as core route
  participant T as core tell()
  participant N as notify
  participant Q as pending_emails

  Note over R,T: A new loan request waits 5 minutes first (held_notices),<br/>so the asker can take it back unheard
  R->>T: message
  T->>T: reader's language, library type, then keep as news
  alt not a member, or no push subscription
    T->>N: send (email now)
  else has push
    T->>N: push
    alt no push arrived
      T->>N: send (email now)
    else
      T->>Q: email, due in 5 minutes
      Note over Q: every minute: dropped if the member opened the app,<br/>else sent
    end
  end
  Note over T,Q: An email that fails is tried again later, up to 5 times
```

Decided by: `services/core/src/notify.ts` (the order), `services/notify/src/` (how a message
becomes an email or a push), `packages/languages/src/<code>/emails.ts` (its words).

## Scheduled work

All times UTC. Every run is recorded (`job_runs`), and a job that stops running is reported.

| When             | Worker | Jobs                                                                            |
| ---------------- | ------ | ------------------------------------------------------------------------------- |
| Every minute     | core   | `webhooks`, `held-notices`, `emails`                                            |
| Every 15 minutes | core   | `checks`, then a look for late jobs (core's and convo's)                        |
| 03:20            | core   | `backup`, `revoke-consents`, `rehost-covers`, `snapshot`                        |
| 04:15            | convo  | Purge threads of loans closed 90 days ago                                       |
| 08:00            | core   | `reminders`: due and overdue loans, unanswered requests, gifts, waitlist offers |
| Monday 08:00     | ops    | The weekly digest                                                               |

Decided by: `triggers.crons` in each `wrangler.jsonc`, `scheduled` in `services/core/src/index.ts`,
and `SCHEDULE` in `services/core/src/jobs.ts` (how long each may go without a good run).

## When something is wrong

Each check is one count that should be 0 (`services/core/src/checks.ts`). Nobody is on call: an
alert reaches a person's inbox, or an agent that works within the
[Bounds](runbooks/README.md#bounds).

```mermaid
flowchart TD
  checks[core: checks, every 15 minutes] -->|critical check fails| error[log an error:<br/>check.failed, with its runbook]
  checks -->|warn or info| digest
  crash[Any Worker throws, or a job fails] --> error
  error --> issue[Cloudflare Workers Issues]
  issue -->|ops is set up| ops[ops: keep the alert,<br/>drop scanner probes]
  issue -->|no ops| direct[Cloudflare emails<br/>the library's admins]
  ops --> mail[Email to the library's admins and the operator,<br/>naming the runbook]
  probe[GitHub: probe every library from outside,<br/>once a day] -->|a library does not answer| ghissue[GitHub issue]
  digest[ops: weekly digest] --> mail2[Email to every admin]
  mail --> runbook[docs/runbooks/, or the handle-alert skill]
```

Decided by: `packages/contracts/src/checks.ts` (each check's runbook), `scripts/observe.mjs` (the
alert policies), `services/ops/src/` (`relay.ts`, `digest.ts`), `.github/workflows/probe.yml`.
More in [observability.md](observability.md) and [runbooks/](runbooks/README.md).

## Signing in

Invite-only. A member gets an email with a link and a code; either one signs them in.

```mermaid
sequenceDiagram
  participant B as Browser
  participant W as web
  participant C as core
  participant N as notify

  B->>W: email address (and an invite, if new)
  W->>C: POST /v1/auth/magic-link
  C->>N: send: a link and a code
  W-->>B: "Check your email"
  alt the link
    B->>W: open /auth/callback, press the button
    W->>C: POST /v1/auth/exchange
  else the code
    B->>W: type the code
    W->>C: POST /v1/auth/code
  end
  C-->>W: session token
  W-->>B: session cookie, then the page they wanted
```

After that, web sends the session token to core with every call. The cookie never authorises the
REST API: that takes a personal token.

Decided by: `services/core/src/routes-auth.ts`, `apps/web/app/api/auth/`, `apps/web/lib/session.ts`.

## Connecting an assistant

OAuth 2.1. The member approves on the library's own pages, signed in, and chooses the scopes.

```mermaid
sequenceDiagram
  participant A as Assistant
  participant M as mcp
  participant W as web
  participant C as core

  A->>M: register, then /authorize
  M-->>A: go to the library's /oauth/consent
  W->>M: what was asked? (client, scopes)
  Note over W: the member ticks scopes and approves
  W->>C: POST /v1/oauth/approve
  C-->>W: one-time code
  W-->>A: back to mcp /oauth/complete
  M->>C: redeemConsent(code)
  C-->>M: the member's scoped token
  M-->>A: OAuth code, then tokens
  A->>M: tool call
  M->>C: /v1 as the member
```

The operator's Worker (ops) signs in apart from this, with the operator's key.

Decided by: `services/mcp/src/consent.ts`, `apps/web/app/oauth/consent/`,
`apps/web/app/api/oauth/approve/route.ts`, `redeemConsent` in core.

## Links nothing checks

Most things two parts must agree on are one import, so the type check fails when they part. Where
there is no import, a test holds the pair together:

| What must agree                                          | Held by                                   |
| -------------------------------------------------------- | ----------------------------------------- |
| Addresses of pages that core and mcp write as text       | `apps/web/lib/links-from-workers.test.ts` |
| The folders under `apps/web/app` and their Markdown kind | `apps/web/lib/markdown.test.ts`           |
| A check and its runbook                                  | `services/core/src/checks.test.ts`        |
| Every Worker folder and the deploy's list                | `scripts/test/agreements.test.mjs`        |
| core's cron times in config and in code                  | same                                      |
| The job tables in core, convo and ops                    | same                                      |
| Webhook headers and the pages that describe them         | same                                      |
| The checks and the record in `expectations.md`           | same                                      |
| The skills and the tables that list them                 | same                                      |
| The skills' step that finds the libraries' folder        | same                                      |
| The jobs core runs, their lateness limits, the timetable | same                                      |
| The assistant tools and the list in `README.md`          | same                                      |
| Every runbook an alert names exists                      | `scripts/check-logs.mjs`                  |

Which files a common change touches, in order, is in [changing.md](changing.md).

These three have neither. Each end carries a comment naming the other: change both together.

| What must agree                                 | One end                          | Other end                                |
| ----------------------------------------------- | -------------------------------- | ---------------------------------------- |
| Text of a Cloudflare alert, and a policy's name | `scripts/observe.mjs`            | `services/ops/src/index.ts`              |
| Column order of `cdl_events`                    | `services/core/src/telemetry.ts` | `services/ops/src/tools.ts`, `digest.ts` |
| What a push carries                             | `services/notify/src/index.ts`   | `apps/web/public/sw.js`                  |
