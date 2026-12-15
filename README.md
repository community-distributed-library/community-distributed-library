# Community Distributed Library

Neighbours lend each other what they already own. Everything stays in its owner's home; the library
is the shared part: one catalogue, requests, a handoff time that suits both people, a record of who
holds what, and reminders.

[![A street of brick houses drawn in green and orange ink, with books, a drill and a ladder set out on a bench, under the words "Start one for your street"](apps/landing/site/video/open-a-library-street-drawn.jpg)](https://community-distributed-library.com/open-a-library)

[Watch the one-minute video](https://community-distributed-library.com/open-a-library) on what a
library is and how to open one for your street.

## Three ways in

### Run a library for your street

You need a domain on Cloudflare, the Workers Paid plan (US$5 a month, email included) and about
twenty minutes. No programming. In [Claude Code](https://claude.com/claude-code), add the plugin:

```text
/plugin marketplace add community-distributed-library/community-distributed-library
/plugin install community-library@community-distributed-library
```

Then ask Claude to open a library. It gives you one line that downloads the code, and does the
rest with you, one step at a time. Later, the same plugin updates your libraries, tells you how
they are doing, handles alerts and brings data back after a mistake. To do it by hand, follow
**[docs/self-hosting.md](docs/self-hosting.md)**.

### Bring your own AI, or build on a library

Every library works with the assistant its members already use, so whoever runs it pays no AI bill
and keeps no chatbot. Everything the web app does is open to members' own tools:

| What                | Where                               | For                                                                                                |
| ------------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------- |
| **MCP server**      | `https://mcp.<library host>/mcp`    | Claude, ChatGPT or any MCP client. OAuth 2.1 sign-in; the member chooses what it may do.           |
| **WebMCP**          | the library's pages                 | An assistant built into the browser, while the member is signed in. Nothing to connect.            |
| **REST API**        | `https://<library host>/api/v1/...` | Scripts, with a personal token made on `/connect`. OpenAPI 3.1 at `/api/v1/openapi.json`.          |
| **Signed webhooks** | subscribe on `/connect`             | `copy.*`, `loan.*` and `handoff.*` events, HMAC-signed, retried, replayable from `/api/v1/events`. |

Each library has its own; there is no central API. The full guide is at
**[community-distributed-library.com/developers](https://community-distributed-library.com/developers)**,
and the details below.

### Work on the code

Every library runs the same code, so a fix here reaches every street that runs one. Read
**[CONTRIBUTING.md](CONTRIBUTING.md)** to set up, test and send a change. Coding agents start at
**[AGENTS.md](AGENTS.md)**.

## How it works

- **One codebase, many libraries.** Each library is its own deployment on Cloudflare, with its own
  members, data and address. The person who runs one or more of them is its **operator**.
  Everything runs on Cloudflare, email included.
- **Private by design.** Libraries are invite-only and closed to search engines. A member's area is
  snapped to a ~300 m cell, and maps draw circles, never pins. Loan conversations are deleted 90
  days after a loan closes. Telemetry carries ids and counts, never names, emails, meeting places,
  message text or search terms.
- **Books or things.** A library lends either books or things (tools, games, camping gear), with
  its own words for each (`packages/contracts/src/library-types.ts`).
- **Any language.** English and Hebrew today, chosen per library; a language is a folder of
  words, and [adding one](CONTRIBUTING.md#add-a-language) needs no other change. One layout serves
  both directions.

<details>
<summary><strong>Under the hood</strong>: notifications, scheduled work, backups, images, places</summary>

- **Notifications and scheduled work.** Push first, then an email five minutes later only if the
  member has not opened the app; a new loan request waits five minutes, so the asker can take it
  back unheard. The order, and when each scheduled job runs, are drawn in
  [docs/architecture.md](docs/architecture.md#telling-a-member).
- **Backups.** A SQL snapshot of `<slug>-core` goes to the private `<slug>-backups` bucket nightly,
  kept 30 days; moderators can take one with `POST /v1/admin/backup`. D1 Time Travel covers the same 30
  days.
- **Images.** Covers and photos are re-encoded in the browser (no metadata), stored in
  `<slug>-images` and served at `images.<library host>`. External covers are copied in nightly.
- **Places.** The private meeting place a member writes is shown only to the borrower of an agreed
  handoff. Map tiles are OpenStreetMap through Leaflet.

</details>

<details>
<summary><strong>The API, MCP tools and webhooks in detail</strong></summary>

- **REST:** `Authorization: Bearer <token>`. The browser cookie never authorises an API call. The
  OpenAPI document is generated from `packages/contracts/src/openapi.ts`.
- **MCP:** the client registers itself, the member approves scopes in the web app, and tools call
  `/v1` with that token. Locally at `http://localhost:8788/mcp`. Scopes: `catalogue:read shelf:read
shelf:write loans:read loans:write messages:read messages:write profile:read admin`.
- **Webhooks:** signed `POST`s (`x-cdl-signature: t=…,v1=HMAC-SHA256(secret, t.body)`), retried
  with backoff, replayable from `/api/v1/events?since=<id>`.

Member tools: `my_profile`, `whats_new`, `search_catalogue`, `browse_shelves`, `get_work`,
`lookup_isbn`, `list_tags`, `list_my_shelf`, `add_copy`, `update_copy`, `upload_cover`,
`set_cover`, `set_item_tags`, `request_loan`, `respond_to_request`, `cancel_loan`, `extend_loan`,
`nudge`, `list_my_loans`, `get_loan_messages`, `post_loan_message`, `join_waitlist`,
`leave_waitlist`, `my_waitlist`, `ask_to_keep`, `answer_keep`, `withdraw_keep`, `set_give_away`,
`extend_pause`, `report_missed_handoff`, `propose_tag`, `my_tag_proposals`, `report_problem`,
`ask_moderators`, `my_moderator_messages`, `invite_neighbour`, `my_invites`, `set_lend_limit`, `set_away`, `clear_away`,
`set_loan_length`.

Moderators also get `edit_item`, `set_item_cover`, `upload_item_cover`, `remove_item_cover`,
`add_tag`, `edit_tag`, `remove_tag`, `rename_tag_group`. Admins also get `library_health`,
`job_runs`, `delivery_trace`, `library_numbers`, `run_checks`.

No tool can confirm a handoff or mark an item handed over or returned: a person has to be there.

Nothing wakes an assistant, so it hears news in passing. `whats_new` lists what the library told the
member since that connection last looked (`GET /v1/me/news`), and every other tool's answer ends with
a count of what is new, said once (`POST /v1/me/news/hint`): counts only, never what a notice says.
A member who wants to be told without asking gives their assistant a scheduled task that calls
`whats_new`.

</details>

## Layout

npm workspaces. Each service is its own Cloudflare Worker with its own storage; services talk over
service bindings. How they fit, in pictures (the Workers, who keeps what, a loan from start to
finish, how a member is told, alerts, sign-in): **[docs/architecture.md](docs/architecture.md)**.

| Path                 | What it is                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------------ |
| `apps/web/`          | The library web app: Next.js App Router on vinext, a PWA, one Worker per library           |
| `apps/landing/`      | The project's own front page (static); deployed only when the manifest gives it an address |
| `services/core/`     | System of record and the public `/v1` API (Hono, D1)                                       |
| `services/mcp/`      | OAuth 2.1 server and MCP tools for AI assistants, calling core's `/v1`                     |
| `services/notify/`   | Email through Cloudflare Email Sending, Web Push (RFC 8291/8292); no storage               |
| `services/convo/`    | Loan message threads, own D1, deleted 90 days after a loan closes                          |
| `services/metadata/` | ISBN lookup (Open Library, then Google Books) and its cache; shared                        |
| `services/reports/`  | Where browsers report CSP violations and network errors; shared                            |
| `services/ops/`      | The operator's MCP server, alert relay and weekly digest; shared, optional                 |
| `packages/contracts` | Zod schemas, the OpenAPI document, library types                                           |
| `packages/tools`     | What an assistant can do: one list of tools, for MCP and the pages (WebMCP)                |
| `packages/languages` | Every word a page or an email says, one folder per language; English is the fallback       |
| `packages/design`    | Design tokens, logo, principles, frontend conventions                                      |
| `scripts/`           | The list of libraries, provision, deploy, checks, local dev, pulling a database down       |
| `docs/`              | Self-hosting, architecture, how to change things, expectations, runbooks                   |
| `.claude/skills/`    | The operator skills, shipped as the `community-library` plugin (`.claude/`)                |

Naming: shared things say `cdl` (`@cdl/*`, `cdl-metadata`, `cdl-reports`, `cdl-landing`); a
library's own Workers and stores are `<slug>-<service>`, for example `our-street-core`.

## Status

**Built:**

- Invite-only sign-in: links to share or scan, and one-day event links with a printable sign
- Catalogue with tags and filters; books and things libraries, with sets
- Requests, handoffs with codes, relays, extensions and reminders
- Waitlists, wishlists and wanted books
- Asks in a library of things ("a saw, today": neighbours offer theirs, listed or not, and one offer
  becomes a loan)
- Keeping what you borrowed: asked or offered, the owner decides; "Free to a good home" items; a
  kept item returns to the shelf after about a month
- Reports and moderation
- Push and email
- API, MCP, WebMCP and webhooks

**Not built:** drop points, reputation, blocks.

Every change to what a library does ships with an expectation, a check production is held to: the
rules are in [AGENTS.md](AGENTS.md#expectations), the record in
[docs/expectations.md](docs/expectations.md).

## Yours to take

Open source and in the public domain: no permission and no credit needed. Translations, ideas and
fixes are welcome. Want something this project will not build? Take the code and build it.

- **A translation:** [add a language](CONTRIBUTING.md#add-a-language), a few words at a time, or
  [open an issue](https://github.com/community-distributed-library/community-distributed-library/issues/new?template=translation.md)
  with the words. `npm run languages` shows how far each language is.
- **An idea or a fix:** [open an issue](https://github.com/community-distributed-library/community-distributed-library/issues/new?template=suggestion.md),
  or send a pull request ([CONTRIBUTING.md](CONTRIBUTING.md)).
- **Something else entirely:** fork it, and make of it what you need.

## License

Released into the public domain under [the Unlicense](LICENSE). It covers this project's own
work. The fonts it uses (Heebo and Outfit, SIL Open Font License), the icons (Phosphor, MIT)
and its other dependencies keep their own licences.
