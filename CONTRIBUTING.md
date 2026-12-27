# Contributing

Thank you for wanting to help. This project lets neighbours lend each other what they already own,
and every library runs the same code, so a fix here reaches every street that runs one. This page
takes you from an idea to a merged change.

Everything in this repository is in the public domain under [the Unlicense](LICENSE). By sending a
change, you agree that it is released the same way.

## Before you start

- **Small fixes** (a typo, a wrong word, a clear bug): send a pull request straight away.
- **Anything bigger** (a new feature, a change to how lending works, a new dependency): open an issue
  first and say what you have in mind. A library is a small community's shared space, and some ideas
  are left out on purpose: there are no ratings, no reviews and no stars, for items or for people.
- **A security problem:** please do not open a public issue.
  [Report it privately](https://github.com/community-distributed-library/community-distributed-library/security/advisories/new)
  instead; [SECURITY.md](SECURITY.md) says what helps.

> ### Rules that matter
>
> 1. **Prettier is the style.** Run `npm run format` before you push. CI runs `npm run lint` and
>    fails on any difference.
> 2. **A change to what a library does ships with an expectation**: a check in
>    `services/core/src/checks.ts`, recorded in [docs/expectations.md](docs/expectations.md).
> 3. **Nothing about a real library goes in git.** No library slugs or hosts, Worker names,
>    production ids (Issue, version, trace, ray) or member data. The repository is public.
> 4. **Every word a member reads is in every language**, and in the wording of both books and
>    things libraries. The words live in one folder per language under
>    `packages/languages/src/`: `web.ts`, `things.ts` for what a library of things says differently, and `emails.ts`
>    for the messages the library sends.
> 5. **CSS uses logical properties only** (`margin-inline-start`, not `margin-left`), so one layout
>    serves both directions.

## 1. Set up

You need the Node version in `.nvmrc`. Then:

```sh
npm i
npm run types      # once: the binding types the type check needs
npm run dev        # applies migrations, then API :8787, MCP :8788, web :3000
npm run db:seed    # in a second terminal, once: one library and two members
```

Open <http://localhost:3000/login> and sign in as `dana@example.com` (admin, English) or
`sam@example.com` (member, reading right to left). Locally the API runs with `DEV_AUTH`, so the form goes straight
to the sign-in link instead of emailing it. Scripts can also send `X-Member-Id: <member id>`.

| Command                                                 | Does                                                                                                          |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `npm run db:seed:things`                                | Switches the local library to things and lists a few                                                          |
| `npm run library:books` / `npm run library:things`      | Switches the local library type                                                                               |
| `npm run db:pull -- core --library <slug>`              | Replaces a local database with a production copy; tokens and sessions are removed (stop the dev server first) |
| `services/core/scripts/role.sh <email> moderator`       | Gives a role locally (`--remote <slug>` for a live library)                                                   |
| `npm run dev:api`, `npm run dev:mcp`, `npm run dev:web` | Runs one side alone                                                                                           |
| `npm run dev` in `apps/landing`                         | The front page on :3001                                                                                       |

The local databases are `cdl-core`, `cdl-convo` and `cdl-metadata`, whichever library you pull.
[README.md](README.md#layout) maps the repository.

## 2. Make the change

The code follows a few habits. Please keep to them; CI checks most of them.

| Habit                     | What it means                                                                                                                                                                                                                                                                                                          |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Types hold**            | Run `npm run typecheck`. Unused imports and locals are errors.                                                                                                                                                                                                                                                         |
| **Every language**        | Every word a member reads on a page is in `packages/languages/src/<language>/`, once for each language: `web.ts`, `things.ts` for what a library of things says differently, `pages.ts` for the long pages, `emails.ts` for emails and notifications. The type check fails when a language lacks a string English has. |
| **Direction-free CSS**    | Logical properties only (`margin-inline-start`, not `margin-left`), so both directions share one layout. See [frontend conventions](packages/design/frontend-conventions.md).                                                                                                                                          |
| **Works without scripts** | Filters are links and actions are forms. Scripts only make things quicker; nothing needs one.                                                                                                                                                                                                                          |
| **Core decides**          | `services/core` is the system of record and its `/v1` API the only way in. The web app and the MCP server call it; the shapes live in `packages/contracts`.                                                                                                                                                            |
| **The API is described**  | A new route in core gets its entry in `packages/contracts/src/openapi.ts`, which the OpenAPI document is generated from.                                                                                                                                                                                               |
| **Migrations only add**   | A database change is a new file in `services/core/migrations`. Never edit one that has shipped.                                                                                                                                                                                                                        |
| **Few dependencies**      | Add one only when it saves real work, and say why in the pull request.                                                                                                                                                                                                                                                 |
| **Comments say why**      | In plain words, for the next person. What the code does, the code already says.                                                                                                                                                                                                                                        |

The design principles, colours and words are in [packages/design/README.md](packages/design/README.md).
How the parts fit is drawn in [docs/architecture.md](docs/architecture.md), and the files a common
change touches (a word, a page, a route, a check, a message) are listed, in order, in
[docs/changing.md](docs/changing.md).

## 3. Test it

```sh
npm t                          # every suite: vitest everywhere, core in workerd against a migrated D1
npm t -w @cdl/core -- places   # one workspace, one file (vitest matches the name)
npm run test:e2e -w @cdl/web   # Playwright: phone, desktop and things, axe in both languages
npx playwright test e2e/loans.spec.ts --project=phone   # one browser test, in apps/web
npm run typecheck
```

`npm t` first runs `scripts/check-hosts.mjs`, which makes sure no Worker serves on `workers.dev` or a
preview URL, and `scripts/check-logs.mjs`, which refuses a bare `console.*` call. The browser tests
switch the local library to books, run the things project last, and leave it lending books;
`npm run library:things` puts it back if you were working on things.

A fix comes with a test that fails without it, in the existing test file for that module. A change
to what a page shows comes with a look at it in both languages, on a phone and on a wide screen.

CI (`.github/workflows/ci.yml`) runs once for every commit pushed, and on a pull request from a
fork (`ci-fork.yml` calls it), in two jobs: one runs types,
Prettier, typecheck, the builds, the library check and every test; the other runs the browser tests
against a local stack, as five parts side by side, each with a library of its own. CI does not deploy; once it passes on main, the Deploy workflow
(`.github/workflows/deploy.yml`) releases to the operator's staging library, then to every library.

A pull request from a branch of this repository is also read by a Claude session that did not write
it (`.github/workflows/review.yml`). It leaves one comment: what it would not merge, what it would
change, and what the owner should look at. What it looks for is in
[.github/review.md](.github/review.md). It is advice; CI and the person who merges decide.

## 4. Commit it

One change per commit. The message is one plain sentence that says what changed, as a member or an
operator would notice it, with no prefix:

```
Count down three seconds on Borrow before the request goes, so a second press takes it back
Refuse webhooks aimed at this machine, a private network or a reserved range
```

The log is the changelog, so a reader should understand each line without opening the code. A body
below the sentence is welcome when the reason is not obvious. Trailers (`Co-Authored-By:` and the
like) are for changes an agent made.

## 5. Send it

Run `npm run format` once more, then open a pull request against `main`. Say what it changes and
why, and add screenshots for anything on screen. CI must be green. Somebody will read it, and may
ask for changes, usually about words: they are the part members see.

## Add a language

A language is a folder of words. English is the reference. Whatever a language has not translated
yet is said in English, so a language can start with a handful of words and grow. An assistant
can follow these steps as well as a person can.

1. **Make the folder** `packages/languages/src/<code>/`, where `<code>` is the language's code
   (`fr`, `ar`, `ru`), with three files. A code with a region is small letters with a hyphen
   (`pt-br`): name the folder so, import it under a name with no hyphen
   (`import * as ptBr from "./pt-br/index.ts";`) and list it with the code in quotes
   (`partial: { "pt-br": ptBr }`).

   `meta.ts`: the language's name in itself, the way it reads, and its script (`"latin"`,
   `"hebrew"`, or `"other"`, which is shown in the reader's own fonts).

   ```ts
   import type { Meta } from "../en/meta.ts";

   export const meta: Meta = { name: "Français", dir: "ltr", script: "latin" };
   ```

   `web.ts`: the words of the pages. Start with a few; copy each entry from `en/web.ts` and
   translate it.

   ```ts
   import type { Loose } from "../define.ts";
   import type { Web } from "../en/web.ts";

   export const web: Loose<Web> = {
     about: "À propos",
     menu: "Menu",
   };
   ```

   `index.ts`: what the folder holds.

   ```ts
   export { meta } from "./meta.ts";
   export { web } from "./web.ts";
   ```

2. **List it.** In `packages/languages/src/index.ts`, import the folder
   (`import * as fr from "./fr/index.ts";`) and add it under `partial` (`partial: { fr }`). In
   `packages/languages/src/codes.ts`, add its code at the end of `codes`: the order is English,
   the complete languages, then the partial ones, as `index.ts` lists them. A test fails when the
   two differ.

3. **See what is left:** `npm run languages` prints, for every language, how much is translated
   and each string that is missing.

4. **Translate, in any order.** Each further file exports a constant named after the file, takes
   its type from the English file of the same name, and gets its own line in your `index.ts`:

   | File        | What it holds                                          | Exports  | Type                     |
   | ----------- | ------------------------------------------------------ | -------- | ------------------------ |
   | `web.ts`    | Every page's words                                     | `web`    | `Loose<Web>`             |
   | `things.ts` | What a library of things says differently              | `things` | `Loose<Things>`          |
   | `pages.ts`  | The long pages (about, terms, privacy): each one whole | `pages`  | `Partial<Pages>`         |
   | `emails.ts` | Emails and notifications: each message whole           | `emails` | `Partial<Emails>`        |
   | `tags.ts`   | The names of the tags every library starts with        | `tags`   | `Record<string, string>` |

   For example, `emails.ts` with one message, and its line in `index.ts`
   (`export { emails } from "./emails.ts";`):

   ```ts
   import type { Emails, Words } from "../en/emails.ts";

   export const emails: Partial<Emails> = {
     push_test: (): Words => ({
       subject: "Les notifications fonctionnent",
       lead: "Voici à quoi ressemble une notification de la bibliothèque.",
       tail: "",
     }),
   };
   ```

   - A sentence that takes a name or a number is a function: copy it whole and translate the
     words inside. Some use a small helper from the top of the English file (`plural` in
     `web.ts` and `things.ts`): copy the helper too, or write your own if the language counts
     differently.
   - Leave out what is not translated yet. An entry left blank is said in English too, but an
     entry that is not there is easier to see.
   - Keep sentences plain and short, and speak to everyone: where the language marks gender,
     choose the form that leaves nobody out.

5. **Check it.** `npm run format`, then `npm run types` once (it writes the Worker types the
   type check needs), `npm run typecheck`, and `npm t`. The first `npm t` writes the language's
   record files (`apps/web/lib/__records__/*.<code>.json` and
   `services/notify/src/__records__/emails.<code>.json`): commit them with the words. While
   the language is partial they hold only what it says itself, so a change to the English words
   never touches them. If none is written (a harness that sets `CI`), or after a later change of wording, record them:
   `npm t -w @cdl/web -- strings-record -u`, `npm t -w @cdl/web -- pages-record -u`,
   `npm t -w @cdl/notify -- emails-record -u`.

6. **Look at it.** `npm run dev`, sign in as `dana@example.com`, tick the language in the admin's
   settings, and switch to it from the menu. A right-to-left language needs nothing more than
   `dir: "rtl"`: the layout follows.

7. **When `npm run languages` says 100%,** move the language from `partial` to `complete` in
   `index.ts` and type its files as `Web`, `Things`, `Pages`, `Emails` and `Tags`, as `he/` does.
   From then on the type check fails when it lacks a string English has. (The type check names
   only the first few that are missing; `npm run languages` is the whole list.)

A library's admin chooses which of the built languages their library offers, so a new language
reaches nobody until an admin ticks it.

No time for the files? Open an issue with the translations and somebody will put them in.

## Run your own library

That is not contributing, but it is the point. In Claude Code, add the plugin
(`/plugin marketplace add community-distributed-library/community-distributed-library`, then
`/plugin install community-library@community-distributed-library`) and ask Claude to open a
library, or follow [docs/self-hosting.md](docs/self-hosting.md).

The plugin is the folder `.claude/`: its skills live in `.claude/skills/`, where working in a clone
loads them too, so one copy serves both.
