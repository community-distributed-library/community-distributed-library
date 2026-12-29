# Changing things

The changes that touch more than one place, each with the files in the order to touch them and
what stops you if you miss one. For people and for coding agents alike. How the parts fit is in
[architecture.md](architecture.md); the house rules are in [AGENTS.md](../AGENTS.md) and
[CONTRIBUTING.md](../CONTRIBUTING.md).

Every change starts with a failing test and ends with `npm run format`, `npm run typecheck` and
`npm t`. "Caught by" below names what fails when a step is missed; **nothing** means only you
will notice, so do not skip it.

## A word a member reads

| Step | Where                                                                 | Caught by                   |
| ---- | --------------------------------------------------------------------- | --------------------------- |
| 1    | `packages/languages/src/en/web.ts`, then the same key in `he/web.ts`  | The type check              |
| 2    | `things.ts` beside each, if a library of things says it differently   | Nothing                     |
| 3    | Record the wording: `npm t -w @cdl/web -- strings-record -u`          | `strings-record` in `npm t` |
| 4    | A long page's prose goes in `pages.ts`; record with `pages-record -u` | `pages-record` in `npm t`   |

Never name a language in `apps/web`, and never bring words into a `"use client"` file: pass it
the strings it needs. Both are tested.

## A page

| Step | Where                                                                         | Caught by                       |
| ---- | ----------------------------------------------------------------------------- | ------------------------------- |
| 1    | A folder under `apps/web/app/` with `page.tsx` (a server component)           |                                 |
| 2    | Its kind in `PAGES`, `apps/web/lib/markdown.ts`: open reading, or for members | `apps/web/lib/markdown.test.ts` |
| 3    | Its words, as above                                                           | The type check                  |
| 4    | A browser test in `apps/web/e2e/`, in both languages                          | Nothing                         |

A page reads its language with `readerLocale()` and its data with `core()` (`apps/web/lib/`).

## A form (something a member does)

| Step | Where                                                                                  | Caught by                        |
| ---- | -------------------------------------------------------------------------------------- | -------------------------------- |
| 1    | The route in core, as [below](#an-api-route)                                           |                                  |
| 2    | `apps/web/app/api/<name>/route.ts`: call core, answer with `settled()` or `seeOther()` |                                  |
| 3    | A `<form method="post">` on the page; the page reads `?saved=1` or `?error=1`          | Nothing: try it with scripts off |

The flow is drawn in [apps/web/README.md](../apps/web/README.md#how-a-form-travels).

## An API route

| Step | Where                                                              | Caught by                              |
| ---- | ------------------------------------------------------------------ | -------------------------------------- |
| 1    | The request and response shapes in `packages/contracts/src/`       | The type check, where both ends use it |
| 2    | The route in `services/core/src/routes-*.ts`, with its scope guard | Its test in the same folder            |
| 3    | Its entry in `packages/contracts/src/openapi.ts`                   | `services/core/src/openapi.test.ts`    |
| 4    | If an assistant should do it too, [a tool](#an-assistant-tool)     | Nothing                                |

## An assistant tool

| Step | Where                                                                                                 | Caught by                          |
| ---- | ----------------------------------------------------------------------------------------------------- | ---------------------------------- |
| 1    | `tool(name, description, input, run)` in `packages/tools/src/member.ts`, `moderator.ts` or `admin.ts` |                                    |
| 2    | Its safety kind in `KINDS`, `packages/tools/src/kinds.ts`                                             | `packages/tools/src/tools.test.ts` |
| 3    | Its name in the list in `README.md`                                                                   | `scripts/test/agreements.test.mjs` |

MCP and the pages (WebMCP) both take the list from `packages/tools`; there is nothing else to
wire. No tool may confirm a handoff: a person has to be there.

## A database change

| Step | Where                                                                    | Caught by                          |
| ---- | ------------------------------------------------------------------------ | ---------------------------------- |
| 1    | A new file in `services/core/migrations/`, the next number. Only add     | Core's tests run on a migrated D1  |
| 2    | An index for every new query a check runs                                | Nothing                            |
| 3    | Never edit a migration that has shipped                                  | Nothing                            |
| 4    | Before the release: `npm run rehearse`, on a copy of each library's data | The update skill stops on a `DIFF` |

`npm run dev` applies migrations locally. The `job_runs` tables in core, convo and ops are one
migration in three places and must stay identical (tested).

## A check (an expectation)

Every change to what a library does for someone ships with one: a count that should be 0. Its
`means` says what should happen and for whom, as a sentence with "should", never what went wrong.

| Step | Where                                                                            | Caught by                          |
| ---- | -------------------------------------------------------------------------------- | ---------------------------------- |
| 1    | Its name and runbook in `CHECK_RUNBOOKS`, `packages/contracts/src/checks.ts`     | The type check                     |
| 2    | The check in `CHECKS`, `services/core/src/checks.ts`, with a test of its count   | `services/core/src/checks.test.ts` |
| 3    | Its runbook in `docs/runbooks/`, and a row in the table of that folder's README  | `scripts/check-logs.mjs`           |
| 4    | A row in "Expectations in force", `docs/expectations.md`, and the change's entry | `scripts/test/agreements.test.mjs` |
| 5    | After the release: run it against production and write both values in the record | Nothing                            |

A `critical` check emails the admins and the operator; the others go in the weekly digest.

## A scheduled job

| Step | Where                                                                              | Caught by                          |
| ---- | ---------------------------------------------------------------------------------- | ---------------------------------- |
| 1    | `job("name", …)` in `scheduled`, `services/core/src/index.ts`                      |                                    |
| 2    | How long it may go unrun, in `SCHEDULE`, `services/core/src/jobs.ts`               | `scripts/test/agreements.test.mjs` |
| 3    | A new time of day: `triggers.crons` in `services/core/wrangler.jsonc`              | same                               |
| 4    | The timetable in [architecture.md](architecture.md#scheduled-work)                 | same                               |
| 5    | The jobs named in the `job_runs` tool's description, `packages/tools/src/admin.ts` | same                               |

## A message to a member (email and push)

| Step | Where                                                                     | Caught by                         |
| ---- | ------------------------------------------------------------------------- | --------------------------------- |
| 1    | Its kind and fields in `Message`, `packages/contracts/src/notify.ts`      | The type check                    |
| 2    | Its words in `emails.ts`, in `en/` and `he/` of `packages/languages/src/` | The type check                    |
| 3    | Its `case` in `services/notify/src/templates.ts`                          | The type check                    |
| 4    | Record it: `npm t -w @cdl/notify -- emails-record -u`                     | `emails-record` in `npm t`        |
| 5    | Send it from core with `tell()` (`services/core/src/notify.ts`)           | A test of the route that sends it |

The order a member is told in is drawn in [architecture.md](architecture.md#telling-a-member).

## The tours on the website

The website tells four stories as strips, and [/tour](https://community-distributed-library.com/tour)
is the page that leads to them (`apps/landing/site/tour.html`, tested by `tour.test.js`): what a
library is for, the four stories, how to send in a real one and an offer of help. Its two
invitations are emails (`stories@` and `help@` the website's domain, which the domain's catch-all
forwards to the owner).
[/tour/books](https://community-distributed-library.com/tour/books) is one loan of a book on both
neighbours' phones;
[/tour/things](https://community-distributed-library.com/tour/things) is one ask in a library of
things, from "has anyone got chairs?" to the chairs being listed;
[/tour/languages](https://community-distributed-library.com/tour/languages) is one novel passing
from reader to reader in a library that reads Hebrew in an English town, on a phone in each
language; [/tour/allotments](https://community-distributed-library.com/tour/allotments) is one
fork lent between two allotment sites, chased when it is late, and then given. Their screens are
photographs of the real app in a made-up library, and their notifications are written by the email
Worker on every build, so a change to either shows there.

Each story has its own folder, laid out by the same code (`apps/landing/tour/strip.mjs`, with the
capture's helpers in `phones.mjs` and `stack.mjs`):

|                  | The book                          | The chairs                              | The novel                               | The fork                                    |
| ---------------- | --------------------------------- | --------------------------------------- | --------------------------------------- | ------------------------------------------- |
| Take its screens | `npm run tour:books`              | `npm run tour:things`                   | `npm run tour:languages`                | `npm run tour:allotments`                   |
| Folder           | `apps/landing/tour/books/`        | `apps/landing/tour/things/`             | `apps/landing/tour/languages/`          | `apps/landing/tour/allotments/`             |
| Page around it   | `apps/landing/tour-books.html`    | `apps/landing/tour-things.html`         | `apps/landing/tour-languages.html`      | `apps/landing/tour-allotments.html`         |
| Screens          | `site/images/tour/`               | `site/images/tour-things/`              | `site/images/tour-languages/`           | `site/images/tour-allotments/`              |
| Drawings         | `site/images/tour-<scene>-drawn`  | `site/images/tour-things-<scene>-drawn` | `site/images/tour-hebrew-<scene>-drawn` | `site/images/tour-allotments-<scene>-drawn` |
| Test             | `apps/landing/tour-books.test.js` | `apps/landing/tour-things.test.js`      | `apps/landing/tour-languages.test.js`   | `apps/landing/tour-allotments.test.js`      |

| Step | Where                                                                                    | Caught by                            |
| ---- | ---------------------------------------------------------------------------------------- | ------------------------------------ |
| 1    | A page in a story looks different: take its screens (stop `npm run dev` first), and look | Nothing: the old screens stay        |
| 2    | A message's fields change: take the screens again, so the story's `beats.json` has them  | The story's test                     |
| 3    | A message's words change: nothing to do, the next build of the website says them         |                                      |
| 4    | A new beat: the story's `story.mjs`, and the screen or message in its `capture.mjs`      | The story's test                     |
| 5    | A new drawing: `.jpg` and `.webp` under `site/images/`, its size in `story.mjs`          | The story's test, `pictures.test.js` |
| 6    | `npm run build -w @cdl/landing`, and read the page on a phone and on a wide screen       | Nothing                              |

A capture runs its own clean library in `.wrangler/tour`, on the ports of the local stack. Every
member, book, thing, cover and photo in it is invented (`library.sql` in each folder, with
`books.json` and `covers/`, or `things.json` and `photos/`). One number is written over in each:
the count on the front page (`BOOKS_SHOWN`, `THINGS_UNSEEN`), since a dozen is few for a street,
a block or a town.

The novel's story has a phone in each language. A phone is given its language in the capture
(`phone(who, language)` in `phones.mjs`), a message carries its reader's (`locale`), and the
strip marks a notification that is not in English with its language and direction and names the
library as that phone would (`libraries` in the story's `tale`). The captions say in English what
a Hebrew screen says. The covers' art has no letters on it: the Hebrew titles are set on it in the
app's own font, since a drawing tool cannot be trusted to spell.

A picture made again under its old name stays the old one for anyone who has seen it:
`site/_headers` keeps everything under `/images/` for a year. A drawing that is drawn again gets a
new scene name. The screens keep their names, so a reader who comes back may see an old screen.

Time cannot pass in a capture. In the book's story a handoff can only be agreed for tomorrow or
later, so no screen from the handover on may show a date. The chairs' story happens in one evening:
"come by now" is a meeting agreed for today, which the loan's page shows as a date. That page is
not kept: the code at the door is told in a drawing, and the story names no day. In the novel's
story seven weeks pass between the asking and the handover: what was asked and written is dated
seven weeks before the capture (the conversation is in convo's database, which `sql` in
`stack.mjs` reaches by name), and the story names no day and no month.

## A Worker

| Step | Where                                                                                                               | Caught by                          |
| ---- | ------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| 1    | Its folder and `wrangler.jsonc`, with `workers_dev` and `preview_urls` off                                          | `scripts/check-hosts.mjs`          |
| 2    | Its place in `SERVICES` or `SHARED_SERVICES`, `scripts/libraries.mjs`, in binding order                             | `scripts/test/agreements.test.mjs` |
| 3    | Logs through `log` from `@cdl/contracts`                                                                            | `scripts/check-logs.mjs`           |
| 4    | The Workers picture and "Who keeps what" in [architecture.md](architecture.md), and the layout table in `README.md` | Nothing                            |

## A language

[CONTRIBUTING.md](../CONTRIBUTING.md#add-a-language), step by step.

## A release

Never without the owner's go-ahead. With the plugin, the `update-libraries` skill; by hand,
[self-hosting.md](self-hosting.md#update). Both follow the same order: check the setup, back up,
rehearse, the shared Workers, one library, then the rest.
