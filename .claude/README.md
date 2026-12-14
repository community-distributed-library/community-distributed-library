# Community Library

Open and run your own Community Distributed Libraries from Claude Code: neighbourhood lending
libraries where neighbours lend each other what they already own, each on your own domain and your
own Cloudflare account. No programming.

## Install

In Claude Code:

```text
/plugin install community-library --marketplace community-distributed-library/community-distributed-library
```

On a Claude Code older than 2.1.275, in two steps:

```text
/plugin marketplace add community-distributed-library/community-distributed-library
/plugin install community-library@community-distributed-library
```

Then ask Claude to open a library.

## What you need

- A domain on Cloudflare and the Workers Paid plan (US$5 a month, email included).
- About twenty minutes for the first library.

## What it does

Ask in plain words; the plugin picks the skill.

| Ask                                        | Skill               |
| ------------------------------------------ | ------------------- |
| "Open a library for my street"             | `open-a-library`    |
| "Update my libraries"                      | `update-libraries`  |
| "How are my libraries?"                    | `library-status`    |
| An alert email, pasted in                  | `handle-alert`      |
| "Make this person an admin", or a lock-out | `make-admin`        |
| "We deleted something by mistake"          | `restore-a-library` |

The plugin holds no code of the library and downloads none. To open a library, Claude gives you one
line that downloads the library's code from GitHub into a folder you choose; you run it. Claude
then releases that code to your Cloudflare account, one step at a time. The other skills work in
the same folder.

## What it runs

Commands from your copy of the library's code, on your computer:

- its own scripts: `npm run check:setup`, `provision`, `deploy`, `probe`, `rehearse` and the like;
- Cloudflare's `wrangler`, as that code has it installed (`npx --no-install wrangler`);
- `git status`, `node --version`, and `curl` to see that your library answers and to find your
  neighbourhood on the map;
- GitHub's `gh`, only if you have it signed in: it saves your libraries' addresses in your own
  copy of the project on GitHub, which then visits them every 15 minutes to see that they answer.

You run two kinds of line yourself, when Claude gives them to you: the ones that bring code onto
your computer (`git clone`, `git pull`, `npm i`), and the one that connects Claude Code to your own
libraries' status tools (`claude mcp add`, for an address on your own domain).

## What it asks before doing

- Your Cloudflare key goes from a file on your computer straight into the command. It is never
  typed into the chat.
- Nothing is created, released or changed on your account before you say yes to that step.
- Members' details stay in your library's database. The skills show counts, never rows.

## Your data

Nothing goes to the plugin's author, who runs no service that the plugin talks to. The skills take
the email addresses you give them and write them to your own library. Commands reach Cloudflare
(your own account), once OpenStreetMap's place search with your neighbourhood's name, and, if you
have GitHub's `gh` signed in, your own copy of the project there with your libraries' addresses.

The whole of it: [PRIVACY.md](https://github.com/community-distributed-library/community-distributed-library/blob/main/.claude/PRIVACY.md).

## More

- The project: <https://community-distributed-library.com>
- Doing it by hand: [docs/self-hosting.md](https://github.com/community-distributed-library/community-distributed-library/blob/main/docs/self-hosting.md)
- The code: <https://github.com/community-distributed-library/community-distributed-library>
