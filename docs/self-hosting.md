# Run your own library

> **Using Claude Code?** Add the plugin, in Claude Code:
>
> ```text
> /plugin marketplace add community-distributed-library/community-distributed-library
> /plugin install community-library@community-distributed-library
> ```
>
> Then ask Claude to open a library. It gives you one line that downloads the code, walks you
> through every step below, checks your key without showing it, and opens the library for you.
> Later, the same plugin updates your libraries, tells you how they are doing, handles alerts and
> brings data back after a mistake.
>
> **Using another coding agent?** Give it
> [the steps Claude follows](../.claude/skills/open-a-library/SKILL.md): plain Markdown, for any
> agent that can run commands on your computer.

This guide opens a library on your own domain, in your own Cloudflare account. It takes about
twenty minutes. Everything runs on Cloudflare, email included: you need one key, a Cloudflare API
token, and one command does the rest.

A few words this guide uses:

| Word         | Meaning                                                                                                   |
| ------------ | --------------------------------------------------------------------------------------------------------- |
| **Library**  | One neighbourhood's library: its own members, catalogue, data and address. You can run more than one.     |
| **Member**   | Someone who belongs to a library. Its first member is its **admin**: you, when you open it.               |
| **Operator** | You: the person who runs one or more libraries from this folder.                                          |
| **Worker**   | A small program that runs on Cloudflare. A library is made of five of them.                               |
| **Manifest** | `libraries.json`: the list of your libraries and what each one owns in Cloudflare. Every deploy reads it. |

## What you need

- A domain whose DNS is on Cloudflare, for example `example.org`. Your library will live at a name
  under it, such as `our-street.example.org`.
- A Cloudflare account with the **Workers Paid** plan (US$5 a month). The free plan gives each
  request 10 ms of processing; drawing a page of the library often takes more, so on the free plan
  many pages would fail. Paid also allows the library's scheduled jobs, and includes 3,000 emails a
  month through Cloudflare Email Sending (then US$0.35 per 1,000). Sign-in links and reminders go
  out that way.
- [Node.js](https://nodejs.org) (the version in `.nvmrc`), and git if you have it.

## 1. Get the code

```sh
git clone https://github.com/community-distributed-library/community-distributed-library.git
cd community-distributed-library
npm i
```

Without git, download it instead:

```sh
mkdir community-distributed-library
curl -fL https://github.com/community-distributed-library/community-distributed-library/archive/refs/heads/main.tar.gz \
  | tar -xz --strip-components=1 -C community-distributed-library
cd community-distributed-library
npm i
```

## 2. Make a Cloudflare API token

The token is how the command in step 5 makes things in your Cloudflare account.

1. Sign in to Cloudflare, then open
   [this link](https://dash.cloudflare.com/profile/api-tokens?permissionGroupKeys=%5B%7B%22key%22%3A%22workers_scripts%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22workers_kv_storage%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22workers_r2%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22d1%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22account_settings%22%2C%22type%22%3A%22read%22%7D%2C%7B%22key%22%3A%22workers_routes%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22zone%22%2C%22type%22%3A%22read%22%7D%2C%7B%22key%22%3A%22dns%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22email_sending%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22notifications%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22workers_observability%22%2C%22type%22%3A%22edit%22%7D%2C%7B%22key%22%3A%22zone_observability%22%2C%22type%22%3A%22edit%22%7D%5D&accountId=*&zoneId=all&name=Community%20Distributed%20Library).
   It opens a new token with its permissions already filled in. Check that it lists these twelve:

   | Scope   | Permission            | Access |
   | ------- | --------------------- | ------ |
   | Account | Workers Scripts       | Edit   |
   | Account | Workers KV Storage    | Edit   |
   | Account | Workers R2 Storage    | Edit   |
   | Account | D1                    | Edit   |
   | Account | Account Settings      | Read   |
   | Account | Email Sending         | Edit   |
   | Account | Notifications         | Edit   |
   | Account | Workers Observability | Edit   |
   | Zone    | Workers Routes        | Edit   |
   | Zone    | Zone                  | Read   |
   | Zone    | DNS                   | Edit   |
   | Zone    | Zone Observability    | Edit   |

   If one is missing, select **+ Add more** and add it. Email Sending is the one that lets the
   library send its mail; Notifications, Workers Observability and Zone Observability let it email
   you when something goes wrong.

   ![The Create Token page with the permissions filled in](images/cloudflare-token-permissions.png)

2. Scroll down. Leave **All accounts** and **All zones** as they are, or pick your account and your
   domain to narrow the token. Select **Continue to summary**.

   ![Account and zone resources, then Continue to summary](images/cloudflare-token-resources.png)

3. Select **Create Token**.

   ![The token summary and the Create Token button](images/cloudflare-token-summary.png)

4. Cloudflare shows the token once. Copy it now.

## 3. Keep the token in `.env`

Make a file called `.env` in the repository's folder. Git ignores it, so it never leaves your
computer.

```sh
CLOUDFLARE_API_TOKEN=paste-the-cloudflare-token-here
```

If your Cloudflare token reaches more than one account, add `CLOUDFLARE_ACCOUNT_ID=` with the one to
use. The command in the next step tells you if it needs it.

## 4. Check your setup

```sh
set -a; . ./.env; set +a
npm run check:setup -- --host our-street.example.org
```

Every line should start with ✓. Each ✗ says what to fix. It never prints your keys.

## 5. Open the library

First, decide these:

| Choice            | Example                  | Notes                                                                                                                                                                                                             |
| ----------------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Slug**          | `our-street`             | A short name: lowercase letters, digits and dashes, starting with a letter, 2 to 40 characters. Cloudflare names everything of this library after it.                                                             |
| **Address**       | `our-street.example.org` | Where the library will live: a name under your domain.                                                                                                                                                            |
| **Name**          | `Our Street Library`     | As members will see it.                                                                                                                                                                                           |
| **Centre**        | `51.6012,-0.1924`        | The latitude and longitude of the middle of your neighbourhood. On [openstreetmap.org](https://www.openstreetmap.org), right-click the spot and choose **Show address**; the numbers are at the top of the panel. |
| **What it lends** | `books` or `things`      |                                                                                                                                                                                                                   |
| **Your email**    | `you@example.org`        | You become the library's first admin.                                                                                                                                                                             |

Then run:

```sh
npm run provision -- our-street \
  --host our-street.example.org \
  --name "Our Street Library" \
  --centre 51.6012,-0.1924 \
  --type books \
  --admin you@example.org
```

It makes the library's databases, storage and Workers, gives it its own push key and three addresses
(`our-street.example.org`, `mcp.our-street.example.org` and `images.our-street.example.org`), turns on
Cloudflare Email Sending for your domain (which adds its mail records to your DNS), and makes you its
admin. Your first library also makes the book lookup Worker and its database, which every later
library shares. If it stops halfway, fix what it says and run the same command again: it keeps what
it already made.

The command takes a few more flags, all optional:

| Flag                   | Does                                                                                      | Default                          |
| ---------------------- | ----------------------------------------------------------------------------------------- | -------------------------------- |
| `--radius <metres>`    | How far the neighbourhood reaches from its centre.                                        | `3000`                           |
| `--address <email>`    | The address the library's mail comes from. Its domain must be one you have on Cloudflare. | `<slug>@<your domain>`           |
| `--from-name "<name>"` | The sender name on the library's mail.                                                    | The library's name               |
| `--zone-id <id>`       | The Cloudflare zone of your domain, if the command cannot find it on its own.             | Found from the library's address |
| `--no-backups`         | Skip the nightly database snapshot and the bucket that keeps it (see Optional, below).    |                                  |
| `--dry-run`            | Print what the command would do, and make nothing.                                        |                                  |

When it finishes, open your library's address and sign in with your email. In **Moderation** >
**Settings** you can give it a description, its languages and a colour, and invite your first
neighbours.

## When something goes wrong

Opening a library also sets up how you hear about trouble, and how to ask about it:

- **Alerts by email.** Each library's admins get an email when one of its Workers
  fails in a new way, when a scheduled job stops running, or when a check finds the library quietly
  wrong (sign-in emails failing, loan requests not reaching owners, last night's backup missing,
  conversations kept past 90 days). Every admin hears about the shared Workers and certificates.
  Each alert has a page in [docs/runbooks](runbooks/README.md): what it means, where to look, and a
  prompt for Claude Code to find the cause. Once the ops Worker is set up, Cloudflare posts each
  failure to it and the ops Worker sends the email, from the library's address. It skips Cloudflare's
  "Potential vulnerability scan" Issues (bots probing for `wp-config.php` and the like), which the
  Monday email counts instead. Certificate alerts still come from Cloudflare.
- **An issue for a failure**, if you want the fix worked on in GitHub. Make a GitHub App that may
  read and write **Issues**, install it on one repository, put the private key
  GitHub gives you in `.keys/github-app.pem`, and run, once:

  ```sh
  npm run ops -- --github-repository <owner/name> --github-app <app id> --github-installation <installation id>
  ```

  Where repairs are used ([runbooks/repair.md](runbooks/repair.md)), the App is installed on this
  repository only, with **Contents: write**, **Pull requests: write**, **Actions: read**,
  **Issues: write**, **Metadata: read**, **Checks: read** and **Commit statuses: read**: no
  **Workflows** and no **Administration**. Without the two last ones GitHub does not offer the
  events Check suite, Check run and Status, in a public repository too. Read the runbook's
  [four decisions](runbooks/repair.md#before-this-is-turned-on-the-owner-decides) first: until
  they are settled, the merge gate is advisory. Its webhook (active) points at `https://ops.<your domain>/github`, content type
  JSON, with the secret in `.keys/github-webhook.key` (`npm run ops` makes it and sets it on the
  Worker; copy it without showing it with `pbcopy < .keys/github-webhook.key` on a Mac), for the
  events Pull request, Check suite, Check run and Status. A message that is not signed with that
  secret is refused.

  Each failure then also opens an issue there. It never says which library or what the failure
  said, so it is safe in a public repository; the ops MCP says the rest.

  To have a private Claude Code session look for the cause of each new failure and propose a fix,
  add `--routine <id>` and follow [runbooks/repair.md](runbooks/repair.md). A pull request that every rule of
  [the merge gate](runbooks/repair.md#the-merge-gate) passes is merged by the ops Worker; any other
  waits for a person. Production still waits for you. `--routine` changes your local `libraries.json` only: update the
  `CDL_MANIFEST` secret of both environments too ([below](#deploys-in-detail)), or the next release
  turns repairs off.

- **From outside.** A GitHub workflow asks every library once a day whether it works, and
  opens an issue when one does not (it needs the GitHub CLI signed in when you run
  `npm run observe`). `npm run probe` asks the same from your computer. Keep **Bot Fight Mode**
  off for your domain (**Security** > **Settings**): it challenges GitHub's runners, so the probe
  sees 403 from every library. It can't be skipped for one caller, and the WAF's managed rules
  still block the scanners.
- **Asking.** The ops MCP answers questions about all your libraries: "is anything wrong?", "did
  every backup run this week?", "which library is growing?". Connect it once. In Claude Code:

  ```sh
  claude mcp add --transport http cdl-ops https://ops.<your domain>/mcp \
    --header "Authorization: Bearer $(cat .keys/ops.key)"
  ```

  In Claude on the web, desktop or mobile, add `https://ops.<your domain>/mcp` as a custom
  connector (**Settings** > **Connectors**). It opens a sign-in page that asks for the key in
  `.keys/ops.key`, once.

- **Every Monday**, every admin gets a short email: what is failing, which alerts fired, and the
  week's numbers. A quiet week says so in one line.
- **Dashboards** to make by hand, once, are in [docs/dashboards.md](dashboards.md).
- **Data lost by mistake?** [runbooks/restore.md](runbooks/restore.md) brings a library's database
  back to an earlier moment (or ask Claude, with the plugin, to restore a library).

Run `npm run ops && npm run observe` again after adding a library or an admin.

## Keep these safe

| File                       | What it is                                                                                                                                                                                          |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `libraries.json`           | The manifest: the list of your libraries and what each one owns in Cloudflare. Every later deploy reads it. Keep it in your own private repository or back it up.                                   |
| `.keys/<slug>.vapid.json`  | The library's private push key. Cloudflare keeps a copy it will not show you again; without this file you cannot move the library elsewhere without asking every member's phone to subscribe again. |
| `.env`                     | Your Cloudflare token.                                                                                                                                                                              |
| `.keys/ops.key`            | Opens the ops MCP. Whoever holds it can ask about every library. `.keys/alerts.key` lets Cloudflare post alerts to it.                                                                              |
| `.keys/github-app.pem`     | Only if failures open issues: the GitHub App's private key. Whoever holds it can write issues in the repository the app is installed on.                                                            |
| `.keys/fixer.key`          | Opens the ops MCP's reading tools; for the repair routine alone. `npm run ops` makes it, and refuses one equal to `ops.key`.                                                                        |
| `.keys/github-webhook.key` | The secret GitHub signs its messages to the ops Worker with. `npm run ops` makes it and sets it; you paste the same value into the App's webhook settings.                                          |
| `.keys/routine.key`        | Starts the repair routine. You save it from Claude Code; `npm run ops -- --routine <id>` sets it on the Worker.                                                                                     |

Git ignores all of them.

## Update

With the plugin, ask Claude to update your libraries. It backs every library up, tries the
database changes on a copy of each library's data first, and releases to one library before the
rest.

By hand, the same order:

```sh
git pull && npm i                 # a downloaded copy: node scripts/update-code.mjs && npm i
set -a; . ./.env; set +a
npm run check:setup
npm run rehearse                  # tries waiting database changes on a copy of each library's data
npm run deploy -- shared          # the shared Workers first
npm run deploy -- <slug>          # one library: then npm run probe, and sign in to it
npm run deploy -- all             # the rest
npm run ops && npm run observe
npm run probe
```

- `git pull` and `scripts/update-code.mjs` leave `libraries.json`, `.keys/` and `.env` as they are.
- Note the time before you deploy: each database can be taken back to any minute of the last 30
  days ([runbooks/restore.md](runbooks/restore.md)).
- `npm run rehearse` only reads production. Do not deploy if it marks a table `DIFF`.
- If one library fails, the others still go; read the error, fix it, and deploy that one again
  with `npm run deploy -- <slug>`.

What a deploy does, and in what order, is under [Deploys in detail](#deploys-in-detail).

### Moving an older library's email to Cloudflare

Libraries opened before email moved to Cloudflare sent it through Resend. To move one over, add
**Email Sending: Edit** to your token, turn sending on for the domain your library mails from, and
deploy:

```sh
npx --no-install wrangler email sending enable example.org
npm run check:setup
npm run deploy -- all notify
```

Then remove `RESEND_API_KEY` from `.env`; the libraries no longer use it.

## Another library

Run `npm run provision` again with a different slug and address. Each library has its own members,
books and data, and none of them can see another's.

## Deploys in detail

The `wrangler.jsonc` files describe one library for local development, with Workers named `cdl-*`.
The libraries you run are listed in the manifest: `libraries.json` at the repository root, or the
file `CDL_LIBRARIES` names. It holds each library's slug, address, sender, push public key, D1
database IDs and OAuth KV namespace, plus the Cloudflare account and the shared Workers' database and
addresses. `libraries.example.json` shows every field. Libraries are listed in release order: the
first one gets every release first.

A deploy writes one full config per library and Worker next to its template
(`<dir>/wrangler.<slug>.json`, ignored by git) and deploys that file. Credentials come from `.env`.

```sh
set -a; . ./.env; set +a
npm run deploy -- shared           # the shared Workers: book lookup, reports, ops
npm run deploy -- all web          # one service, every library
npm run deploy -- all core web     # after changing contracts or core
npm run deploy -- our-street       # every service, one library
```

Deploy `shared` first: every library's core binds to the shared book lookup. The script checks the
manifest first. Then, for each library in turn, it takes the Workers in binding order, notify,
convo, core, mcp and web, and for each one applies its database changes and then deploys it, so no
Worker runs ahead of its database. A failure stops that library before any later Worker of it
deploys; the other libraries still go, and the run ends in failure.

`npm run check:libraries` refuses a manifest that gives two libraries one Worker, route, database,
bucket, KV namespace or push key, and any library config still carrying a local development value.

To run wrangler by hand against a library, write its config first:
`npx --no-install wrangler d1 execute our-street-core --remote -c "$(node scripts/config.mjs our-street core)" --command "SELECT 1"`.

### The Deploy workflow

`.github/workflows/deploy.yml` does the same release for you. It releases main once CI has passed
on it: to the staging library first, then to every library when the `production` environment lets it
through. Only main is released; a branch never is.

A release that fails once it has begun to deploy is undone: the workflow deploys the last release
that worked again, and opens an issue labelled `release-failed`, which GitHub emails to you. It
does not undo a release that changes a database; the issue says so, and
[the runbook](runbooks/release-failed.md) says what to do.

Each GitHub environment needs secrets:

| Environment             | Secret                 | What                                                       |
| ----------------------- | ---------------------- | ---------------------------------------------------------- |
| `staging`, `production` | `CLOUDFLARE_API_TOKEN` | The Cloudflare API token the release deploys with.         |
| `staging`, `production` | `CDL_MANIFEST`         | The whole of `libraries.json`.                             |
| `staging`               | `CDL_STAGING`          | The slug of the staging library, for example `our-street`. |

What is live is recorded after each release that deployed and answered: a GitHub deployment in the
environment `released-staging` or `released-production`, which the repository's front page lists
under **Deployments**. The newest one is what is live. (The tags `deployed/staging` and
`deployed/production` held the record before; nothing moves them now.)

Every answer from a library's web Worker names the release it runs in its `Server-Timing` header, for
example `Server-Timing: Worker; dur=247; desc="2026.12.14-eef5221"`. The name is made by
`scripts/release.mjs` and written into the header by `apps/web/lib/server-timing.ts`. To see which
release a library runs: `curl -sI https://library.example.org | grep -i server-timing`.

### Secrets and sending

`npm run provision` sets these for a new library. To set one by hand:

| Where                     | What                                                                                               | How                                                                                                                      |
| ------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `<slug>-notify`           | `VAPID_PRIVATE_JWK`, the library's private push key                                                | `npx --no-install wrangler secret put VAPID_PRIVATE_JWK -c "$(node scripts/config.mjs <slug> notify)"`                   |
| `<slug>-core` (optional)  | `INVITE_KEY`, any long random text: lets whoever made an invite link see it again while it is open | `openssl rand -base64 32 \| npx --no-install wrangler secret put INVITE_KEY -c "$(node scripts/config.mjs <slug> core)"` |
| the sender's domain       | Cloudflare Email Sending turned on; the `EMAIL` binding sends through it                           | `npx --no-install wrangler email sending enable <domain>`                                                                |
| `cdl-metadata` (optional) | `GOOGLE_BOOKS_KEY`, for more covers                                                                | `npx --no-install wrangler secret put GOOGLE_BOOKS_KEY -c "$(node scripts/config.mjs shared metadata)"`                  |

Only a hash of an invite link's token lets people in. With `INVITE_KEY` set, core also keeps a copy
sealed under that key (AES-GCM), so the member or moderator who made a link can show it again, copy
it or print its code while it is open. The database and its backups cannot open the copy; without the
key a link is shown once.

To rotate a library's push (VAPID) keys, set a new pair and clear `push_subscriptions`; every
browser subscribes again.

## Optional

- **No nightly backup.** Each library saves a snapshot of its database to a private R2 bucket every
  night. To skip that, add `--no-backups` to `npm run provision`, or set `"backups": false` on the
  library in `libraries.json` and run `npm run deploy -- <slug> core`.
- **Book covers from Google Books.** Lookups use Open Library, then Google Books. With a
  [Google Books API key](https://developers.google.com/books/docs/v1/using#APIKey) there are more
  covers:
  `npx --no-install wrangler secret put GOOGLE_BOOKS_KEY -c "$(node scripts/config.mjs shared metadata)"`.
- **Replies to the library's emails.** Mail is sent from `<slug>@<your domain>`. To receive replies
  and contact-form copies, add a rule for that address in Cloudflare **Email Routing**.
- **Error reports.** Add `"reports": { "host": "reports.example.org", "zone": "example.org" }` under
  `shared` in `libraries.json`, then `npm run deploy -- shared reports` and `npm run deploy -- all web`.
  Browsers then report blocked content and network errors there.
- **How much Cloudflare keeps of logs and traces.** Every Worker stores its logs, traces and errors
  in your Cloudflare account for 7 days. Query strings are left out. The Workers that carry errors
  and deliveries keep every request; the web app, covers lookup and reports keep a share
  (`SAMPLING` in `scripts/libraries.mjs`). To change a share, add
  `"sampling": { "web": { "logs": 0.5, "traces": 0.1 } }` to `libraries.json`, either at the top
  for every library or on one library, then deploy that Worker. Each value is a share from 0 to 1.
  Core also counts requests for the dashboards and the ops MCP; it keeps every error, write,
  sign-in and assistant call, and `"sampling": { "core": { "reads": 0.25 } }` keeps a share of the
  ordinary reads. To count every read for a while, set `"samplingBoostUntil": "<ISO time>"` on the
  library and deploy its core.
