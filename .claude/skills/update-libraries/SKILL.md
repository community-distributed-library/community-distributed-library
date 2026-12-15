---
name: update-libraries
description: Bring the person's own Community Distributed Libraries up to the latest code, safely - get the new code, back up, rehearse database changes on a copy, release the shared Workers, then a test library, then all. Use when someone asks to update, upgrade, redeploy or release a new version of their library or libraries.
---

# Update libraries

The libraries the person runs are listed in `libraries.json`. An update takes the latest code,
backs every library up, tries the database changes on a copy, and releases to one library before
the rest. Most people doing this are not developers: speak plainly, one step at a time, and do the
technical work yourself.

## Rules

- **Never print a key.** Do not `cat` `.env` or anything in `.keys/`, or echo variables. Load the
  keys in the same command that needs them: `set -a; . ./.env; set +a; …`.
- Get a yes before each release (steps 6, 7 and 8). Everything before them changes nothing members
  see.
- Never print member data. The checks below show counts only; keep it that way.

## 0. Find the libraries' folder

- If this folder has `scripts/libraries.mjs`, work here.
- Else, if a folder `community-distributed-library` or `community-distributed-library-main` here
  has it, work there (`cd` into it first).
- Else ask where they keep it. With no copy at all, ask them to download the code as the
  `open-a-library` skill says (its step 0), then to put back their saved `libraries.json`,
  `.keys/` and `.env`.

## 1. Their libraries

Check `libraries.json` exists. If not, they have no library yet: offer the `open-a-library` skill,
or ask them to restore their backup of the file.

## 2. Get the new code

The person fetches the new code themselves: this skill never downloads code. Give them the line to
type into this prompt (in Claude Code a line that starts with `!` runs here) and wait until they
say it is done. Both ways below leave `libraries.json`, `.keys/` and `.env` alone.

- **A git clone** (there is a `.git` folder): run `git status --short`. If they changed files
  themselves, say so before they pull over them. Then they type:

  ```text
  ! git pull && npm i
  ```

- **A downloaded copy** (no `.git`): they type the line below. It says how many files changed;
  with `--dry-run` after `update-code.mjs` it only says, and changes nothing.

  ```text
  ! node scripts/update-code.mjs && npm i
  ```

## 3. Check the setup

```sh
set -a; . ./.env; set +a; npm run check:setup
```

Email now goes through Cloudflare Email Sending. If the check says **Email Sending is off** for a
domain, run the command it gives (`npx --no-install wrangler email sending enable <domain>`) with the keys loaded.
If it says the token **cannot reach Email Sending**, ask them to add **Email Sending: Edit** to the
token in Cloudflare (**My Profile** > **API Tokens**, edit), then check again. Once it passes,
`RESEND_API_KEY` in `.env` is no longer used; they can remove it.

## 4. Back up every library

Each library already saves a snapshot every night, and Cloudflare keeps 30 days of each database
(D1 Time Travel). Take a fresh snapshot now, or mark the moment, so there is a way back to just
before the release.

- **With the ops MCP** (tools such as `fleet_status`, `take_backup`): say "I'll take a backup of
  every library now", and on their yes call `take_backup` with `confirm: true` for each slug in
  `libraries.json`. Each should come back with a key such as `d1/<today>T<time>.sql`.
- **Without it:** mark the moment instead of making a copy. Cloudflare keeps every minute of each
  database for 30 days, so a release that goes wrong is undone by going back to the minute before
  it. Nothing of the members' lands on this computer, and no library stops answering meanwhile.
  Ask each database for its bookmark, the name of this moment:

  ```sh
  set -a; . ./.env; set +a; for slug in $(node -p 'require("./libraries.json").libraries.map((l) => l.slug).join(" ")'); do printf '%s  ' "$slug"; npx --no-install wrangler d1 time-travel info "$slug-core" -c "$(node scripts/config.mjs "$slug" core)" --json | node -p 'JSON.parse(require("fs").readFileSync(0, "utf8")).bookmark' || break; done
  ```

  It prints one line per library: its name and a bookmark. Keep those lines until the release is
  checked (step 10); tell the person to keep them too. Going back to one is the
  `restore-a-library` skill, **With Time Travel**. If a line has no bookmark, stop: that library
  has no way back yet.

  An earlier version of this skill saved copies of the databases in `~/cdl-backups`. If that
  folder is there, its files hold members' details: never open or print them. Remove this
  skill's own copies older than 30 days. The name pattern matches only those
  (`<slug>-core-<time>Z.sql`), never a copy saved before a restore (`…-before-restore-…`), which
  stays until the person deletes it:

  ```sh
  [ -d ~/cdl-backups ] && find ~/cdl-backups -maxdepth 1 -type f -name '*-core-[0-9]*T[0-9]*Z.sql' -mtime +30 -print -delete
  ```

  The snapshots in the cloud need nothing: each library removes those older than 30 days itself.

If a backup fails, stop and find out why (the `handle-alert` skill's `backup-missing` runbook)
before releasing.

## 5. Rehearse the database changes

```sh
set -a; . ./.env; set +a; npm run rehearse
```

For each library with changes waiting it copies that database to this computer (reading it, so
members' pages keep working meanwhile), applies the waiting changes to the copy,
and compares the row count of every table, then removes the copies. Production is only read. It
says **no changes waiting**, or lists each table as `ok`, `new` or `DIFF`.

- All `ok` or `new`, and **✓** at the end: go on.
- Any `DIFF` or **✗**: do not release. Tell them plainly that a change would lose or alter data.
  Read the new migration files (`services/core/migrations/`, `services/convo/migrations/`): if one
  says it means to remove or change exactly those rows, explain that and ask; otherwise stop and
  report it as a problem with the update (an issue on GitHub, with the table names and counts only).

## 6. The shared Workers first

Every library's core calls the shared book lookup, and the other shared Workers (the reports
inbox, the ops MCP) serve every library, so they go before any library. Say so and
get a yes:

```sh
set -a; . ./.env; set +a; node scripts/deploy.mjs shared
```

It applies the shared databases' changes, then the Workers. If it fails, stop: no library has
changed yet. Read the error, fix it, and run it again.

## 7. One library first

Release to the library where a problem would hurt least first: one meant for trying things, such as
`staging`, if `libraries.json` has one; otherwise the first one it lists, or ask them which. Say
which, and get a yes:

```sh
set -a; . ./.env; set +a; node scripts/deploy.mjs <slug>
```

It applies the database changes, then the Workers. Then check it:

- `npm run probe`: every library answers and no job is late.
- With the ops MCP, `library_health` for that slug: every part works and no check fails.
- Ask them to open the library and sign in.

If anything is wrong, stop here: the other libraries are still on the old code. Use the
`handle-alert` skill's way of working to find out why.

## 8. Everyone else

Say how many libraries are left and get a yes, then:

```sh
set -a; . ./.env; set +a; node scripts/deploy.mjs all
```

`all` goes through `libraries.json` in order (the first library again too, which changes nothing).
If one library fails, the others still go; read the error, fix it, and deploy that one again with
`node scripts/deploy.mjs <slug>`.

## 9. Alerts and the ops MCP

Bring them up to date for every library (each changes only what it made, and is safe to run again):

```sh
set -a; . ./.env; set +a; npm run ops && npm run observe
```

If it says there is **nobody to tell**, ask who should hear (usually the person themselves) and run
it again with `-- --email <address>`. If it says the token needs a permission, ask them to add it in
Cloudflare (**My Profile** > **API Tokens**, edit), then run it again.

## 10. Check again

`npm run probe`, and with the ops MCP `fleet_status`: every library works, no check fails, no job
is late. Tell them it is done, one line per library.
