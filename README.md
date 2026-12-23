# Fremen

A local hub for people who run several Claude Code agent sessions at once. It is one page, served
from your own computer, that shows every agent session at work: who is open, who is busy or idle,
what each is on, the pull requests they opened, and what is waiting for you.

It reads what Claude Code and GitHub already record. It runs on your machine, listens only on your
machine, and sends nothing anywhere.

**Try it first on invented data:**

```bash
./fremen.sh demo
```

It needs no Claude Code session, no GitHub sign-in and no configuration. It reads nothing of yours and
asks GitHub nothing, and the page says all along that its data is invented. It has a port of its own,
4748, or another with `--port=`, so it runs beside a real hub. Ctrl+C or `./fremen.sh demo stop` stops
it. Every third reading GitHub "doesn't answer", so you see that state too.

**Status:** it shows your agents on a canvas you can pan and zoom: the planner, its groups and their
agents, each busy, idle or closed. An agent's colour sums up its pull requests, and a click opens a
panel with them. See the issues for the first version.

- First version: Linux, including Windows through WSL, started by hand. macOS and plain Linux
  follow.
- Read-only: it shows, it doesn't steer.
- It never shows the text of your prompts, a command, a file or what a tool returned.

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

| In `fremen.config.json` | What it is |
| --- | --- |
| `port` | The port on 127.0.0.1, from 1024 to 65535 |
| `workspaceFolders` | The folders whose sessions the hub may show, starting with `/` or `~/` |
| `repositories` | The GitHub repositories it watches: each an object with its `name`, as `owner/name`, and its `project`, as in the roster. A pull request that names no agent of the roster hangs under that project. Plain `owner/name` text works too, and has no project. Where a pull request's title chooses the release, `releases` gives each first word its release: `{ "fix": "patch", "update": "minor", "feature": "major" }`. Any other word cuts none. Where a merge releases nothing by itself, `byHand` says how a release is marked instead: `"releases"` for GitHub's own releases, or `{ "tags": "v*" }` for the newest tag of that pattern, where `*` stands for anything. A repository has one of the two, or neither |
| `githubEverySeconds` | How often it asks GitHub, 60 or more. 120 when left out. Everyone on one GitHub account shares its hourly limit |
| `prices` | List prices for the estimate in money: their `date`, and for each of `models` its `input`, `write5m`, `write1h`, `read` and `output`. Leave it out to show tokens only |
| `owner` | What the agents' messages call you, such as `["the owner", "Sam"]`. `["the owner"]` when left out. "Worth knowing" looks for it, and the page never shows it |
| `roster` | Each agent's `name`, `role` and `project`, and `"plans": true` for exactly one of them, the one who plans. A session is matched to an agent by its name. An agent without a `project` works across all of them: it is drawn first, under "Across every project". The planner is the root and needs none. A `project` can be any name, with or without repositories. `readers` are the names of the agents who read this one's pull requests |

The lines the hub reads on GitHub, such as `Agent:` and `Read:`, count only when they were written by
an owner, a member or a collaborator of the repository. Anyone can comment on a public repository, so a
text by any other account stays listed, with no agent and no read.

### Signing in

The hub shows nothing to a browser that hasn't signed in. `./fremen.sh` opens the page signed in: it
asks the running hub for a one-time code and puts it in the address it opens. The page takes the code
out of the address at once, swaps it for a token of its own, and keeps the token in the browser. The
code works once, for a minute, and is never printed.

- `./fremen.sh open` opens the page signed in again, in the browser of this computer, while the hub
  runs. Use it when the page says "Run ./fremen.sh open on the computer that runs the hub.": after
  `forget`, or in a browser or profile that never signed in.
- `./fremen.sh forget` lists the browsers signed in, with when each signed in and was last used.
  `./fremen.sh forget 2` forgets the second, and `./fremen.sh forget all` every one. A forgotten
  browser is cut off at once: a page it has open gets nothing more and says that it is signed out.
- A browser not used for 30 days is forgotten by itself.
- `./fremen.sh demo open` and `./fremen.sh demo forget` do the same for the demo, which keeps its own
  sign-in.

The hub keeps the signed-in browsers in `$XDG_STATE_HOME/fremen`, or `~/.local/state/fremen`, readable
by you alone, and only as hashes. `./fremen.sh open` and `forget` reach the hub through a socket in the
same folder.

What it stops: any web page, and any other user of the computer, from reading or acting on the hub,
but for the one case below about the code. What it doesn't stop:

- Another user of the computer who reads the code while it is opened. The code is in the address given
  to the program that opens your browser (PowerShell or `rundll32` on WSL, `open` on macOS,
  `xdg-open` on Linux), and to the browser itself when that starts it. On Linux every
  user can read a program's arguments, unless `/proc` is mounted with `hidepid=2`; on macOS, `ps` shows
  them. Such a user could spend the code before your browser does, within its minute. If the page then
  asks to be opened again, `./fremen.sh forget` lists the browsers signed in, and `forget all` signs
  them all out. On a Linux computer you share with other users, mount `/proc` with `hidepid=2`.
- Another program run by you. It can read the folder, or open the page as `./fremen.sh` does.
- A program that takes the port while the hub is stopped. Your browser would then send it the token.
  Start the hub again, and `./fremen.sh forget all` if you think that happened.
- A program that can change what your browser runs. A security program that inspects web traffic may
  rewrite the page's content policy, which keeps every script but the hub's own off the page.

#### When no page opens

`./fremen.sh` can't tell whether a page opened, so after opening it says what to do if none did. On
Windows with WSL, it asks Windows' PowerShell to open the address (`Start-Process`), or failing that
Windows' own handler of addresses (`rundll32 url.dll,FileProtocolHandler`). Both are given the whole
address, the part after `#` too, which is where the code is. It never uses `explorer.exe`, which opens a
folder for an address it can't read. A WSL set not to put Windows' programs on the `PATH` has neither, so
there the script says no browser can be opened, and you sign in by hand.

Run `./fremen.sh open` again first: each run gives a new code, and the one before stops working. If
no page opens still, sign in by hand, within a minute:

1. In this folder, while the hub runs, run `node server/signin/cli.ts open`, with the Node that
   `./fremen.sh` uses. Add `--demo=4748` for the demo. It prints a one-time code.
2. In a new tab of your browser, open `http://127.0.0.1:4747/#open=` followed by the code. The
   port is 4748 for the demo, or yours if `fremen.config.json` has another. It has to be a new tab: one
   that already shows Fremen doesn't load the page again, so it never reads the code.

This way shows the code in your terminal, where `./fremen.sh` never puts it. It works once and for a
minute only.

### An agent's colour

It comes from the agent's open pull requests and those merged today, the first that fits:

- **Red, a triangle:** an open one has a failed check or a conflict.
- **Amber, a clock:** one is open, a draft too.
- **Green, a check in a circle:** none is open and at least one merged today, since midnight on this
  machine.
- **No highlight:** none of these. One closed without merging doesn't count.

A project's node says how the checks at the newest commit of its main branch ended, such as "main: checks passed at
17:12", and its panel says it for each of its repositories. A failed one makes the node red
and comes first in its words.

What waits for you is solid amber with a diamond, on a node of any colour. An amber outline with a
clock waits on someone else. The colours were chosen to be told apart without red and green:
`design/README.md` has the measurements.

The node says the same in words, such as "1 in trouble · 2 for you · 3 more open · 2 merged today".

### What an agent is doing

The hub follows the transcripts of the open sessions in your workspace folders, and takes only these out
of them: the names of the tools called and their times, the folder, branch and model a session works with,
the messages agents sent each other, and two lines of an agent's own words. Those two are its description
of a command and the first line of its last reply, each cut at 140 characters. It never shows or sends
what you typed, a command, a file, what a tool returned, or more of the model's text.

- A node names the tool running, or the last one, and has a strip of the day: a lamp for each half hour,
  a tall one at now, and the hours to come left open.
- A closed agent says for how long, such as "Closed · 2 days". It counts from the latest of the last line
  its sessions recorded, their last change of status, and when the hub last saw one open. With none of
  them known it says "Closed".
- An idle agent's node says who it last wrote to, and "Nothing back since." when no later message from
  that agent is recorded.
- The panel starts with where the agent works and on what model, and "Now": the first line of its last
  reply, what it runs, and its turn. A turn is from something to answer to the reply that ends it.
- Its own words are in quotation marks, under a label or beside the call they describe. They are in an
  agent's panel only. The hub reads them when the panel asks, and keeps them nowhere.
- The panel has the tool calls of the last two turns, at most 100 of each, and the last message with each
  other agent. A message opens to the conversation between the two. Escape and the browser's back button
  both leave it, then the panel.
- The issue under "Working in" is the one whose number the branch has, in the repository the folder is
  named after. With none or several that fit, it isn't shown.
- "Could not be delivered" is recorded. Whether a message was read or answered isn't, so the page
  doesn't say.
- `local/transcripts.json` holds how far each transcript was read, so a restart doesn't read it all
  again. It also holds tool names and times, each message's address or its sender's recorded name,
  and the ids and tokens of the answers counted. It also holds each session's folder, branch and model, and the number of calls in its last two
  turns. It holds no message text and none of an agent's words. Only you can read the file, and git ignores it.

### Worth knowing

An agent's panel lists its conversations of the last two days that one of these rules picks. They are rules,
and no model reads the messages. None of it is in the bar or on a node: what is yours to do is under "Needs
you".

| Tag | The rule |
| --- | --- |
| Could not be delivered | The sending tool said so |
| Says a decision waits | A message's first sentence has "decision" or "decide", and "wait", "need" or "pending" |
| Says it waits for you | A message's first sentence has a name from `owner` after "waits for", "waits on", "needs", "asks" or "only", or as "for … to", or with "'s yes", "'s word", "'s answer" or "'s decision" |
| Nothing back for 5 h | The agent's last message there is more than four hours old, and nothing later from the other agent is recorded |

A row has the newest message a rule picked and the tags of the whole conversation. The rules read English.

### What it costs

A node says what its agent used today, and the panel has the last seven days. A project adds up its
agents.

- **Tokens** are the fact: what the API counted for each answer, each answer once, helpers included.
  "In" counts the cache.
- **Money is an estimate,** and every figure says so. It is those tokens at the prices in `prices`,
  in US dollars for a million tokens. The example has the list prices of 2026-12-23, from
  <https://platform.claude.com/docs/en/about-claude/pricing>. Change them, and their `date`, when the
  list changes. Without `prices` the page shows tokens only. With a model that has no price, the sum
  in money is left out, and the panel names the model.
- **Not in the estimate:** web searches, the higher price for US-only requests, and Haiku 5.5's
  higher price for prompts over 100,000 tokens. Fast mode needs a price of its own, named
  `<model>-fast`.
- It counts the sessions this hub has followed, and keeps a week. A session that closed before the
  hub first saw it isn't counted.
- Your plan's limits aren't shown. Claude Code gives them only to `/usage` and to a status line
  command, which is a setting the hub doesn't change.

### Everything pending

A click on an agent or a project opens its panel, with everything pending there by kind: pull requests,
issues, and what merged today. A project has all of its repositories', whoever wrote or holds them.

- Up to five rows a kind is one list. With more it is split by state, and a state of more than seven rows
  is a key that opens. "For you", "In trouble" and "Blocked" always stand open.
- "Not started" is a count, and opens by milestone, once there are more than five issues.
- A row opens its facts, with where each comes from. The arrow opens it on GitHub.

### Not released

In a project with a repository that has `byHand` in the configuration, the panel has "Not released" after
"Merged today". It says what a release would carry, and nothing in it waits for you, so it is plain ink and
never in "For you".

- For each such repository: "orchard-app · since v1.4.2" and how many merged since, opening to those pull
  requests, newest first, and a line with when that release was made.
- "Since" counts what merged into the repository's main branch after the commit that release was made from.
  It goes by time, so a release made from another branch is counted as if made from the main branch.
- With GitHub's releases it is the one GitHub marks as the latest, which leaves out drafts and pre-releases.
  With tags it is the newest tag of the pattern, of the last 100 that start as the pattern does. `v*` also
  takes a tag such as `v2.4.0-rc1`; `v*.*.*` doesn't take `v2.4`, and no pattern tells a pre-release apart.
- The project's node says "5 merged, not released". Only the 50 merged last are asked for, so with more
  than that it says "50+".
- A repository with no release yet says "orchard-app · no release yet", opens to nothing, and adds nothing
  to the node.

### Which agent has an issue

An issue is an agent's only when its description starts with a line `Agent: <name>`, as a pull request's
does. Nothing is inferred: without that line it is its project's, also when GitHub has it assigned, because
the agents can share one account. An agent writes the line when it takes an issue, and takes it out when it
hands the issue back.

One that also waits for you is in that agent's solid amber count, beside its pull requests for you, and
its row in "For you" moves the canvas to that agent. Its project lists it too, with the agent's name, and doesn't count it
on its node. It changes no colour.

Every open issue is asked for at every fifth look at GitHub, because each such question costs about three
points of the hourly limit for a repository.

### The view

"View" in the bar has five switches and "Reset view". This browser keeps them, and the hub doesn't know them.

| Switch | Positions |
| --- | --- |
| Direction | Down: the groups side by side, each group's agents in a column. Right: the groups in a column, each group's agents in a row |
| A node shows | Full. Compact: the name, the state and the words; the rest is in the panel |
| Scan lines | On, off. Off also takes the dark edge of the canvas at night |
| Light | Night, daylight, or as the computer |
| Notices | Off, on. See "Notices" below. "Reset view" leaves this one as it is |

What a colour means, the words and what the page never shows are the same in every position.

"Only what needs you" leaves the planner, the groups, and the agents with something for you. While it is on, a
note says how many agents are shown of how many. It isn't kept: the page always opens with everyone.

### Notices

The tab's title says how many things need you, "(10) Fremen", and "Fremen" alone when none does.

With "Notices" on under "View", the browser also shows a notice when something new needs you: one for each
reading, with the kind and the title of one new thing, or the counts of several. A press on it brings the page
forward and opens "For you". It is off until you turn it on. The browser asks its own question then. If it
refuses, gives no answer, or can't show notices for the page, "Notices" stays off and says which.

- The page has to be open, in any tab. The hub itself sends nothing and doesn't know about notices.
- There is none while the page is in front, for what was there when the page opened, for "Worth knowing", when
  the count goes down, or twice for one thing while the page stays open.
- A notice has a title from GitHub, or a reader's name from your roster, and shows wherever your system shows notices.

### With the keyboard

Tab goes through the bar, the nodes and the panel in the order they are read, and a node that is out of view is
moved into it. Enter opens, and opens and closes a list. Escape takes one step back: out of an open list of the
bar, from a pull request or a conversation to its row, and from the panel to its node.

### What needs you

"Needs you" in the bar opens "For you", the list of what waits for you, in the order to do it. A row opens its
facts, the canvas moves to the agent or the project that holds it, and "‹" and "›" go through the list.

**Stopped on you** comes first: an agent that waits for you in its session does nothing until you answer. The row
says "Ines asked a question" or "Bram wants to run Bash", where and for how long, and "Answer in Ines's session".
It has no arrow: there is nothing on GitHub. The longest wait comes first. Two sources say it, and one stop is
counted once:

- **The session's record** ends with a call to `AskUserQuestion`, or to `ExitPlanMode` for a plan to approve, and
  nothing after it. It comes first when both say something.
- **`claude agents --json`** says `waiting`, with what for: a permission, a question, or something open on its
  screen. For any other word of its, or none, the row says "Bram is stopped on you" and nothing more. A
  permission has its tool's name when one tool alone waits in the session's record; when it can be a helper's,
  or one of several, the row says "Bram needs a permission".

- The agent's node says "Stopped on you · 12 min" first in its words, and "Asked with AskUserQuestion" or "Wants
  to run Bash" on its line. Its panel says it under "Now", with the agent's own one-line description of the
  command, when it gave one.
- It goes when the conversation moves again: an answer, or a new message from you. A message from another
  agent that waits in the session's queue doesn't take it away. A permission goes with the next look after your
  yes or no. A session that closes stops counting.
- An agent that finished and is idle is never stopped on you.
- What was asked, its choices, a plan's text and a command stay in the session's record. Only the tool's name and the time
  leave the server.
- A notice, when notices are on, comes with the next look at the sessions, every few seconds: "Fremen: Ines is
  stopped on you", "A question". Each stop is new once.
- No hook and no setting is needed. A version of Claude Code that doesn't say `waiting` for a permission shows
  such a session as it did before: a tool that runs.

**To merge** has the pull requests that are out of draft, with a reader's `Read: can leave draft.` on the last
commit (named on the line, or else newer than it), no check failed or pending, none from before its base
branch last moved, and GitHub saying there is no conflict. Any reader whose latest line asks for changes holds it back. A repository with no checks still counts.

- They are in the order they can be merged: by repository, the one with the oldest first; inside one, a stack
  from the bottom up, and then the one that left draft first. A repository comes after another that it needs.
- A pull request needs another when its base is that one's branch, when its description has a line
  `Needs first: #41, owner/name#70.`, or when it says `needs #N first`. The repository's main branch and a
  branch of a fork are never such a base.
- `#41`, `PR #41` and `pull request #41` are the description's own repository. The line also takes
  `name#70` for the repository of that name beside it; in a sentence only `owner/name#70` names another.
- A line `Needs first:`, or a "needs … first" with a `#` in the same sentence, that isn't only such names
  can't be read. Its row says "Can't tell what it needs first", and never "Can be merged".
- Two cases are read as nothing, and the row can say "Can be merged": "needs … first" after the first 16,384
  characters of a description, and "needs" and "first" more than about 200 characters apart.
- Each row says "Can be merged", "After #41" when that one is yours too, or "Not yet: waits for #20, a draft".
- Two pull requests can each pass on an older main and break it together, so one whose checks ran before main
  got its newest commit is not here: its facts say "Not yet: its checks ran before main moved". It comes back
  after a run made since has passed: the newest run of each check counts. Running a job of the old run again doesn't count, since that tests the old
  main again: close and reopen the pull request, or take main into it.
- Right after main moved, a new run can still test the old one, and no time shows it. For a pull request that
  would be here, the hub reads the line of the run's log that names what it tested, once for each run: one
  request more, or up to three. A log that couldn't be read is asked for again, five times at most. Where there is no such line, the facts say that only the two times are known.
- Where no check is of a run for the pull request, such as a secret scanner's alone, main moving holds nothing back,
  since such a check says the same before and after. The facts say "No check here tests it together with main."
- In a repository with `releases` in the configuration, it also says what its title would cut.

**To decide** has the issues labelled `needs: owner` with a "Decide first" section. The ones that hold up the most
open issues come first, and then the oldest. Only what GitHub records as blocked by it counts. An issue's own
lines that start with `Recommendation:` show under it.

**Only you can do** has the other issues labelled `needs: owner`, and the readers whose session only you can open,
the oldest first. A closed reader is there once, however many drafts wait for them, when all of this is so:

- The roster gives the draft's agent `readers`, and none of those has an open session.
- No reader's line is about the draft's last commit.

It is as old as the longest that one of those drafts has been without a read. It goes when one of the readers
opens, or when the drafts have such a line. The closed reader's node says it too.

`npm test` runs the tests and `npm run typecheck` checks the types.

`npm test` has no browser. `web/pass.mjs` goes through the whole page in one that is on your computer: a real
click on each node, the keyboard alone, the accessibility tree, four widths in both directions, and "reduce
motion". It needs a browser on Chromium (Chrome or Edge) and Node 22, takes a few minutes, and runs on the demo
only:

```bash
./fremen.sh demo --no-open
node web/pass.mjs "http://127.0.0.1:4748/#open=$(node server/signin/cli.ts --demo=4748 open)"
```

The pass signs in with the code, as a browser does, so run the second within a minute.

With WSL and a browser on Windows, run the second with the Node of Windows, from a folder of Windows.

The look is the designer's: every colour, face and size is in `design/system/project/tokens.json`. The
build writes `web/src/tokens.css` from it, and the parts come from `components/bundle.css` beside it.
The page follows the computer's light or dark setting until "View" has another, and nothing moves when the computer is set to
reduce motion. The three faces are in `web/fonts/`, unchanged, each with its Open Font License, and
the hub serves them itself.

`CLAUDE.md` is the guide for the agents who build it.
