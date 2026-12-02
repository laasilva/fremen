# Fremen

A local hub for people who run several Claude Code agent sessions at once. It is one page, served
from your own computer, that shows every agent session at work: who is open, who is busy or idle,
what each is on, the pull requests they opened, and what is waiting for you.

It reads what Claude Code and GitHub already record. It runs on your machine, listens only on your
machine, and sends nothing anywhere.

**Status:** it shows the open sessions as a tree on a canvas you can pan and zoom: the planner, the
projects and their agents, each busy, idle or closed, and for how long. From each agent hang its open
pull requests, with where each stands and when its checks ran. See the issues for the first version.

- First version: Linux, including Windows through WSL, started by hand. macOS and plain Linux
  follow.
- Read-only: it shows, it doesn't steer.
- It never shows the text of your prompts or what a tool returned.

## Run it

You need Node 22.18 or later, and the `claude` and `gh` commands on your `PATH`, with `gh` signed in.

1. Install the packages, once: `npm install`
2. Copy `fremen.config.example.json` to `fremen.config.json` and change its values. Git ignores your
   copy.
3. Start it: `npm start`. It prints the address to open, and Ctrl+C stops it. With
   the hub in WSL and the browser on Windows, the address can need a second to answer.

The hub refuses other web pages. It can't refuse other programs on the same computer: any of them
can read what the page shows.

| In `fremen.config.json` | What it is |
| --- | --- |
| `port` | The port on 127.0.0.1, from 1024 to 65535 |
| `workspaceFolders` | The folders whose sessions the hub may show, starting with `/` or `~/` |
| `repositories` | The GitHub repositories it watches: each an object with its `name`, as `owner/name`, and its `project`, as in the roster. A pull request that names no agent of the roster hangs under that project. Plain `owner/name` text works too, and has no project |
| `githubEverySeconds` | How often it asks GitHub, 60 or more. 120 when left out. Everyone on one GitHub account shares its hourly limit |
| `roster` | Each agent's `name`, `role` and `project`, and `"plans": true` for exactly one of them, the one who plans. A session is matched to an agent by its name |

`npm test` runs the tests and `npm run typecheck` checks the types.

`CLAUDE.md` is the guide for the agents who build it.
