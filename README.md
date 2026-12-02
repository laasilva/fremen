# Fremen

A local hub for people who run several Claude Code agent sessions at once. It is one page, served
from your own computer, that shows every agent session at work: who is open, who is busy or idle,
what each is on, the pull requests they opened, and what is waiting for you.

It reads what Claude Code and GitHub already record. It runs on your machine, listens only on your
machine, and sends nothing anywhere.

**Status:** it shows your agents on a canvas you can pan and zoom: the planner, its groups and their
agents, each busy, idle or closed. An agent's colour sums up its pull requests, and a click opens a
panel with them. See the issues for the first version.

- First version: Linux, including Windows through WSL, started by hand. macOS and plain Linux
  follow.
- Read-only: it shows, it doesn't steer.
- It never shows the text of your prompts or what a tool returned.

## Run it

```bash
./fremen.sh
```

It finds Node 22.18 or later, installs the packages, creates `fremen.config.json` from the example
when there is none, builds the page, starts the hub and opens the page in your browser. Ctrl+C stops
it. Whatever stops it from starting, it says in one sentence, and it never stops another program.

- `./fremen.sh --no-open` doesn't open the page.
- `./fremen.sh stop`, from another terminal, stops the hub this script started, and only that one.

On Windows, run it in a WSL terminal, with a Node installed in WSL. `which node` must not start with
`/mnt/`: that one is the Windows Node, which can't run the hub from a WSL folder. The script looks in
the usual places of nvm, fnm, Volta, asdf and `~/.local/node*`, and says which Node it used.

The hub reads the sessions through the `claude` command and GitHub through `gh`, so both have to be on
your `PATH`, with `gh` signed in.

By hand, the same is: `npm ci`, copy `fremen.config.example.json` to `fremen.config.json`, then
`npm start`.

The hub refuses other web pages. It can't refuse other programs on the same computer: any of them
can read what the page shows.

| In `fremen.config.json` | What it is |
| --- | --- |
| `port` | The port on 127.0.0.1, from 1024 to 65535 |
| `workspaceFolders` | The folders whose sessions the hub may show, starting with `/` or `~/` |
| `repositories` | The GitHub repositories it watches: each an object with its `name`, as `owner/name`, and its `project`, as in the roster. A pull request that names no agent of the roster hangs under that project. Plain `owner/name` text works too, and has no project |
| `githubEverySeconds` | How often it asks GitHub, 60 or more. 120 when left out. Everyone on one GitHub account shares its hourly limit |
| `roster` | Each agent's `name`, `role` and `project`, and `"plans": true` for exactly one of them, the one who plans. A session is matched to an agent by its name. An agent without a `project` works across all of them: it is drawn first, under "Across every project". The planner is the root and needs none. A `project` can be any name, with or without repositories |

### An agent's colour

It comes from the agent's open pull requests and those merged today, the first that fits:

- **Red, a triangle:** an open one has a failed check or a conflict.
- **Amber, a clock:** one is open, a draft too.
- **Green, a check in a circle:** none is open and at least one merged today, since midnight on this
  machine.
- **No highlight:** none of these. One closed without merging doesn't count.

What waits for you is solid amber with a diamond, on a node of any colour. An amber outline with a
clock waits on someone else. The colours were chosen to be told apart without red and green:
`design/README.md` has the measurements.

The node says the same in words, such as "1 in trouble · 2 for you · 3 more open · 2 merged today".

### What an agent is doing

The hub follows the transcripts of the open sessions in your workspace folders, and takes only three
things out of them: the names of the tools called, their times, and the messages agents sent each
other. It never shows or sends what you typed, what a tool was given or returned, or the model's own
text.

- A node names the tool running, or the last one, and has a strip of the day.
- The panel shows the last calls and the last message with each other agent. A message opens to the
  conversation between the two.
- "Could not be delivered" is recorded. Whether a message was read or answered isn't, so the page
  doesn't say.
- `local/transcripts.json` holds how far each transcript was read, so a restart doesn't read it all
  again. It also holds tool names and times, and each message's address or its sender's recorded
  name. It holds no message text. Only you can read the file, and git ignores it.

### What needs you

"Needs you" in the bar lists what waits for you, in this order. Each item opens the panel of the agent
or the project that holds it, and "Next thing for you" goes on to the next.

1. **Decisions that hold up work:** an issue labelled `needs: owner` that blocks an open issue somebody
   has been assigned, or that an open pull request closes.
2. **Pull requests to merge:** out of draft, with a reader's `Read: can leave draft.` on its last
   commit (named on the line, or else newer than it), no check failed or pending, and GitHub saying there is no conflict. Any reader whose latest line asks
   for changes holds it back. A repository with no checks says "No
   checks" and still counts. One whose description says `needs #N first` (or `needs #N and #M first`) comes after those.
3. **Only you can do:** an issue labelled `needs: owner` with no "Decide first" section.
4. **Other decisions,** folded to one line.

An issue's own lines that start with `Recommendation:` show under it.

`npm test` runs the tests and `npm run typecheck` checks the types.

`CLAUDE.md` is the guide for the agents who build it.
