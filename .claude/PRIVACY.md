# Privacy

What the Community Library plugin does with data. The plugin is a set of written steps that Claude
follows on your computer. Its author runs no service that the plugin talks to, and receives
nothing: no account, no usage numbers, no error reports.

## What the skills handle

- **Email addresses you give them:** the first admin of a new library, and anyone you give a role
  to. They are written to your own library's database and, for the owner, to the list of libraries
  (`libraries.json`) on your computer.
- **Your Cloudflare key:** you paste it into a file (`.env`) on your computer. The skills never ask
  for it in the chat and never print it. It goes only to Cloudflare, in the commands that need it.
- **Your library's data:** members' details stay in the library's database, on your Cloudflare
  account. The skills ask for counts, never rows. Before a restore, a copy of the database is
  saved on your computer (`~/cdl-backups`, readable by you alone): the skills never open or print
  it, and it stays until you delete it. A copy made to rehearse an update is removed when the
  rehearsal ends.

## Where data goes

| Service                                                 | What goes there                                       |
| ------------------------------------------------------- | ----------------------------------------------------- |
| Cloudflare, your own account                            | The library's code, its settings and its data         |
| OpenStreetMap Nominatim (`nominatim.openstreetmap.org`) | The neighbourhood's name, once, to find it on the map |
| GitHub and the npm registry                             | Nothing of yours: you download the code and its parts |
| GitHub, your own copy of the project                    | Your libraries' addresses, only if `gh` is signed in  |

With GitHub's `gh` tool signed in on your computer, your libraries' addresses are saved in your own
copy of the project on GitHub, which then visits each one every 15 minutes to see that it answers.
Without `gh`, nothing goes there.

## How long it is kept

The plugin keeps nothing. What you write on your computer (`libraries.json`, `.env`, `.keys/`)
stays until you delete it. What a library keeps about its members, and for how long, is in that
library's own privacy page.

## Claude

What you type to Claude, and what Claude reads while following these steps, is handled under the
terms of your Claude account, not by this plugin.

## Questions

Open an issue at <https://github.com/community-distributed-library/community-distributed-library/issues>.
