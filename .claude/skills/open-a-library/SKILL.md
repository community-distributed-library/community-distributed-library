---
name: open-a-library
description: Open a new Community Distributed Library on the person's own domain and Cloudflare account, from nothing to a working site where they are the admin. Use when someone wants to run, host, start, set up or deploy their own library, or open another one.
---

# Open a library

You are helping someone open their own neighbourhood library with the Community Distributed Library
code. Most people doing
this are not developers. Speak plainly, one step at a time, and do the technical work yourself. The
written guide is `docs/self-hosting.md`; follow it, and show its pictures (`docs/images/`) when you
send the person to a website.

The whole job: one Cloudflare token goes into `.env`, `npm run check:setup` passes, `npm run provision` runs once,
and the person signs in.

## Rules

- **Never ask for a key in the chat, and never print one.** Keys typed into a conversation are kept
  in its history. The person pastes each key into `.env` themselves. Do not `cat` `.env`, echo
  variables, or run anything that shows a key's value. To test the keys, run `npm run check:setup`;
  it never prints them.
- Run commands from the repository's root. Each command runs in a fresh shell, so load the keys in
  the same command that needs them: `set -a; . ./.env; set +a; npm run …`.
- Do not create accounts, accept terms, buy plans or enter payment details for the person. Tell them
  what to do and wait.
- `npm run provision` makes real resources in their Cloudflare account. Say what it will make and
  get a yes before running it.

## 0. Get the code

The person downloads the code themselves. This skill never fetches code: it works with the copy
in their folder.

1. If this folder has `scripts/libraries.mjs`, it is the code: work here.
2. Else, if a folder `community-distributed-library` or `community-distributed-library-main` here
   has it, work there (`cd` into it first).
3. Else ask them to download it. Say, in one line, that the library's code is public on GitHub and
   that one line puts it in a new folder here with what it needs to run. Give them the line to
   type into this prompt. In Claude Code a line that starts with `!` runs here; in another tool
   they run it, without the `!`, in a terminal in this folder:

   ```text
   ! git clone --depth 1 https://github.com/community-distributed-library/community-distributed-library && npm i --prefix community-distributed-library
   ```

   Without git (`git --version` fails): they download
   <https://github.com/community-distributed-library/community-distributed-library/archive/refs/heads/main.zip> in
   their browser, unzip it into this folder, and type
   `! npm i --prefix community-distributed-library-main`.

   Wait until they say it is done. Then `cd` into the folder and check `scripts/libraries.mjs` is
   there.

Every command below runs from that folder.

## 1. Check the computer

Run `node --version` and compare it with `.nvmrc`. If it differs, tell them which version to
install and how (through `nvm` if they have it), and wait. If the version changed, or the folder
has no `node_modules`, ask them to type `! npm i`.

## 2. Find out what they have

Ask, in one message:

1. Do you have a domain on Cloudflare? Which one?
2. Is the Cloudflare account on the **Workers Paid** plan (US$5 a month)? It also covers the
   library's email: Cloudflare sends it, with no other service to sign up for.

Help with whatever is missing before going on:

- **No domain on Cloudflare:** they can buy one through Cloudflare Registrar, or add one they own
  under **Add a domain** and change its nameservers where they bought it. Nameserver changes can take
  a few hours; they can make the token meanwhile.
- **Workers Paid:** ask them to look under **Workers & Pages** > **Plans** and confirm it says Paid;
  nothing else checks this. The library needs it.

## 3. Choose the library's details

Ask for:

- **its name**, as neighbours will see it ("Our Street Library")
- **what it lends:** books, or things (tools, gear and the like)
- **the neighbourhood**, in words ("Church End, Elm Green" or a postcode)
- **the email address** of its first admin, usually the person you are talking with

Then work out the rest and confirm it in one short summary:

- **slug**: from the name, without a trailing "Library", in lowercase letters, digits and dashes,
  2–40 characters, starting with a letter: "Our Street Library" becomes `our-street`.
- **address**: `<slug>.<their domain>`, such as `our-street.example.org`.
- **centre**: look the neighbourhood up on OpenStreetMap's Nominatim, at most once a second:
  `curl -s -A "community-distributed-library setup" "https://nominatim.openstreetmap.org/search?format=json&limit=1&q=<neighbourhood, URL-encoded>"`.
  Take `lat` and `lon`, rounded to 4 decimals. Say which place it found ("Church End, London N3") so
  they can correct you. If nothing is found, ask for a nearby street or postcode.

## 4. The Cloudflare token

Send them to the pre-filled token page. The link is in `docs/self-hosting.md`, step 2; copy it from
there exactly. Tell them:

1. Check the page lists the twelve permissions in the table in `docs/self-hosting.md`, step 2,
   including **Email Sending: Edit** (picture: `docs/images/cloudflare-token-permissions.png`). If
   one is missing, **+ Add more** adds it.
2. Select **Continue to summary**, then **Create Token**.
3. Copy the token. Cloudflare shows it once.

## 5. The token into `.env`

If `.env` does not exist, create it with an empty value, so they only paste:

```sh
CLOUDFLARE_API_TOKEN=
```

Ask them to open `.env` in the repository's folder, paste the token after the `=`, and save. Wait
until they say it is done. Do not open the file to check.

## 6. Check before making anything

```sh
set -a; . ./.env; set +a; npm run check:setup -- --host <address>
```

Every line should start with ✓. For each ✗, the line says what to do; walk them through it, then run
the check again. Common ones:

- **The token reaches several accounts:** add `CLOUDFLARE_ACCOUNT_ID=<the one they choose>` to `.env`.
- **R2 storage is not on:** in Cloudflare, **R2 Object Storage**, turn it on (it asks them to agree to
  its terms; that is theirs to do).
- **The token cannot reach Email Sending:** the token is missing **Email Sending: Edit**. In
  Cloudflare, **My Profile** > **API Tokens**, edit the token and add it; the token itself stays the
  same.
- **The token cannot reach alerts, Workers Issues or tracing:** the same way, add
  **Notifications: Edit**, **Workers Observability: Edit** or **Zone Observability: Edit**. The
  library opens without them, but nobody is told when it breaks.

## 7. Open it

Tell them what is about to happen: their Cloudflare account gets the library's 5 Workers, 2
databases, 2 storage buckets, a sign-in store and 3 addresses (`<address>`, `mcp.<address>`,
`images.<address>`); Cloudflare Email Sending is turned on for their domain, which adds its mail
records to their DNS; and they become its admin. Cloudflare will email the library's admins when one of its Workers fails,
and every admin when a certificate or a shared Worker has a problem, and keeps full traces of sign-ins and loan changes
(their first library sets this up; each later one is added to it). Their first library also makes the book lookup
Worker and its database, which every later library shares. The library sends mail from
`<slug>@<their domain>`. Get a yes, then:

```sh
set -a; . ./.env; set +a; npm run provision -- <slug> --host <address> --name "<name>" --centre <lat>,<lng> --type <books|things> --admin <email>
```

It takes a few minutes. If it stops, read the last error, fix the cause, and run the same command
again: it keeps what it already made. If it ends with **Alerts are not set up yet** or **The ops
MCP is not set up yet**, the library is open; fix what its lines say, then run
`set -a; . ./.env; set +a; npm run ops && npm run observe`.

## 8. Check it works

- `curl -s -o /dev/null -w "%{http_code}" https://<address>/about` gives `200`.
- `npm run probe` says every library answers and its jobs run.
- `curl -s -o /dev/null -w "%{http_code}" https://mcp.<address>/.well-known/oauth-authorization-server`
  gives `200`. A new address can take a minute or two to answer; try again before worrying.

Then tell them:

1. Open `https://<address>`, sign in with `<email>`, and follow the link in the email.
2. In **Moderation** > **Settings**: a description, the languages and a colour.
3. Invite the first neighbours from the menu.
4. Every admin gets a summary of the week by email on Mondays.

## 9. Connect the ops MCP

The ops MCP lets Claude answer questions about all their libraries ("is anything wrong?", "did
every backup run this week?"); the `library-status`, `handle-alert` and `update-libraries` skills
use it. If you already have its tools (`fleet_status` and the like), or `claude mcp list` shows
`cdl-ops`, skip this. Otherwise say what it does: it connects their Claude Code, in every folder
they open it in, to their own libraries' status tools. Changing what Claude is connected to is
theirs to do, so give them the line to type into this prompt (the `!` runs it here). The key goes
from its file straight into the command, and is never shown:

```text
! claude mcp add --scope user --transport http cdl-ops "https://$(node -p 'require("./libraries.json").shared.ops.host')/mcp" --header "Authorization: Bearer $(cat .keys/ops.key)"
```

If `.keys/ops.key` is missing, the ops Worker is not set up yet: run
`set -a; . ./.env; set +a; npm run ops && npm run observe` first. Tell them it works from the next
time they start Claude Code. In Claude on the web, desktop or mobile, they can add the address that
command used as a custom connector (**Settings** > **Connectors**); it asks for the key once, which
they copy from `.keys/ops.key` themselves.

## 10. Back up what only they have

Make sure they understand, in plain words, that these files are the only copies, on this computer,
and that losing them means losing control of the library:

- `libraries.json` lists their libraries and what each owns in Cloudflare. Every later update reads
  it.
- `.keys/` holds each library's private notification key (`<slug>.vapid.json`), which Cloudflare
  will not show again, and `ops.key`, which opens the ops MCP: whoever holds it can ask about every
  library.
- `.env` holds their Cloudflare token.

Ask them to copy all three now to somewhere safe and private: a password manager, an encrypted
drive, or a private repository. Never a public place, a shared folder, or a chat. Git already keeps
them out of the code. Do not copy them yourself unless they name the place, and never print them.

Updates later: the `update-libraries` skill. Is everything working: `library-status`. An alert
email: `handle-alert`. Another admin: `make-admin`. Data lost by mistake: `restore-a-library`.
Another library: this skill again, with a different name and address.
