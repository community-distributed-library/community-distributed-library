---
name: library-status
description: Say how the person's own Community Distributed Libraries are doing - whether each one works, failing checks and what they mean for members, late jobs, this week's alerts and the last backup. Use when someone asks "how are my libraries?", "is anything wrong?", "is my library up?", "did the backups run?" or similar.
---

# How are my libraries doing?

The person runs one or more libraries and wants a plain answer: is everything working, and if not,
what does it mean for members. Most are not developers. Answer in words, not tables of fields, and
never print a key or a member's details.

## 0. Find the libraries' folder

Only needed without the ops MCP (step 1).

- If this folder has `scripts/libraries.mjs`, work here.
- Else, if a folder `community-distributed-library` or `community-distributed-library-main` here
  has it, work there (`cd` into it first).
- Else ask where they keep it. With no copy at all, ask them to download the code as the
  `open-a-library` skill says (its step 0), then to put back their saved `libraries.json`,
  `.keys/` and `.env`.

## 1. With the ops MCP

If you have its tools (`fleet_status`, `library_health`, `list_alerts`, `job_runs`):

1. `fleet_status`: every library at once: whether it works, failing parts, late jobs, failing
   checks, overdue emails and notices, and how many alerts this week.
2. For a library that is not all well, `library_health` with its slug.
3. If there were alerts this week, `list_alerts` with `days: 7` to say what they were.
4. Last backup: `job_runs` with the slug and `job: "backup"`; the newest run that went well.

If the ops MCP is not connected, offer to connect it after answering (the `open-a-library` skill,
"Connect the ops MCP").

## 2. Without it

From the libraries' folder:

```sh
npm run probe
npm run check:libraries
```

`probe` asks every library, from outside, whether its pages, health route and assistant sign-in
answer, and whether a job is late; it prints one line per problem. `check:libraries` checks that
`libraries.json` and each library's settings are sound. For failing checks and the last backup,
read the counts from each library (with their yes, since it uses the Cloudflare token):

```sh
set -a; . ./.env; set +a; for slug in $(node -p 'require("./libraries.json").libraries.map((l) => l.slug).join(" ")'); do echo "$slug"; npx --no-install wrangler d1 execute "$slug-core" --remote -c "$(node scripts/config.mjs "$slug" core)" --command "SELECT name, value, failing_since FROM check_results WHERE failing_since IS NOT NULL; SELECT job, last_ok_at FROM job_status WHERE job = 'backup'"; done
```

Times are Unix seconds; turn them into dates.

## 3. Tell them

One short paragraph per library, working ones in one line together ("Our Street and Green Square
are working; nothing failing, backups ran last night"). For anything wrong:

- **Not working, or a failing part:** say so first.
- **A failing check:** its name, what is not happening for members, and since when. The `means`
  column in `docs/expectations.md` says what should happen (`services/core/src/checks.ts` says the
  same): tell it as not happening.
- **A late job:** which one and what it does (backup, reminders, emails...).
- **Alerts this week:** how many and what about.
- **Last backup:** when.

If something is wrong, offer the `handle-alert` skill to look into it. Do not fix anything from
here.

End with one line, unless they have said they already did it: "Keep a private copy of
`libraries.json`, `.keys/` and `.env` somewhere safe; they are the only way to manage your
libraries."
