# Fremen

A local hub that shows the Claude Code agent sessions running on one computer: who is open, busy or
idle, what each is working on, the pull requests they opened, and what is waiting for the owner. One
small local server and one page in the browser. Named Fremen by the owner on 2026-12-02.

**This repository is public.** Read "What never goes in this repository" before writing anything.

## Decided (the owner, 2026-12-02)

- **It lives here,** in a repository of its own, and is called Fremen.
- **This PC first** (Linux under WSL, with the browser on Windows). It must stay possible to run it
  on macOS and on plain Linux later, so nothing is written that only works under WSL.
- **The page is a canvas to move around, not a board of cards.** The owner looked at the first
  design, a ranked queue with columns of cards, and said it should be more like a navigable canvas
  with the orchestrator and its agents as a live tree (her reference is affectUI's "Agent Tree")
  and less like an issue tracker's dashboard. So: the planner at the root, the projects and their
  agents below, and the page panned and zoomed. What needs the owner shows on the tree itself, on
  the agent's node, with a small bar of totals. (Paul first wrote "what each agent holds hanging
  from it"; the next decision replaces that.)
- **The canvas shows agents and nothing else** (the owner, 2026-12-02, after running the first build
  with pull requests drawn as nodes: "this shouldn't exist"). The planner, the groups and the
  agents are the only nodes. A pull request is never a node: an agent's pull requests show in the
  side panel that opens from the agent, so they don't pollute the screen. An agent's node is
  highlighted in a colour that sums up its pull requests: in her example, three opened with two
  merged and one pending is a warning colour, and three merged is green.
- **Read-only at first.** It shows when something needs the owner, with links to the pull requests
  and issues; it sends no message and changes nothing.
- **It never shows the text of a prompt.** The planning session and the coder add: nor what a tool
  returned. Tool names and times are shown.
- **A message between agents shows its first line,** and can be opened to read the conversation
  between the agents in full. That is the one place message text is shown.
- **It shows token use and spending,** per agent and per project.
- **It is started by hand** at first. Starting with the computer comes later, and is the owner's to
  set up.
- **The look is "Esper"** (the owner, 2026-12-02, in the designer's session, choosing from three
  drawn variants after saying the first build looked too simple): blue-black glass, ice-white ink,
  no colour beyond the four status colours, scan lines on, and two lights, night and daylight. She
  wants a look of its own, kept and added to, with a design document. Alia writes the design
  issue and the design system page; nothing of the look is built before that issue exists.
- **A click on an agent or a project shows everything pending there, by kind** (the owner,
  2026-12-02, after using the first version): every open pull request and every open issue that
  agent holds, or that the project has, divided by category (pull requests, issues and so on).
  She shouldn't have to rely on "Needs you" to find them. Until then a project's panel listed only
  the pull requests that named no agent, and no panel listed an issue unless it waited for her.
- **An agent's panel says more about the agent** (the owner, 2026-12-02): more detail on the
  agent, its last or current activity, and any conversation topics she should know about.
- **The panel may show the agent's own words, one line each** (the owner, 2026-12-02, asked on
  #45): the agent's one-line description of a command, and the first line of its last reply in
  its session. Cut to a fixed length, in the panel only, marked as the agent's words. Still never
  shown: the text of a prompt, a command itself, a file's contents, or what a tool returned.
  "Worth knowing" is picked by plain rules said on the page, never by a model.
- **Issues show at the project; at an agent, only what names the agent** (the owner, 2026-12-02,
  asked on #40): a project's panel shows its issues. An agent's panel shows its pull requests,
  and an issue only when the issue says so explicitly, with `Agent: <name>` at its beginning.
  Nothing is inferred: an assigned issue without that line is the project's, not an agent's.
- **View options for the tree** (the owner, 2026-12-02, confirming all four of Alia's proposal on
  #29): direction, down or to the right; how much a node shows, full or compact; scan lines on or
  off; and the light, night, daylight or as the computer. Under one "View" key, kept in the
  browser, with "Reset view". What a colour means, the words and what the page never shows are
  never an option.

- **The hub is to do more than show** (the owner, 2026-12-03, in the designer's session, after
  asking for features that would help her day: "let's put those changes to work, including the
  ones you listed that are not present currently like the reply, merge button and phone access").
  Ten things, drawn first, in four tracks:
  - *Reads only:* her pull requests as a merge run, in merge order, stacks bottom first, with
    size, age and the release the title cuts; decisions ranked by what they unblock; drafts stuck
    on a reader whose session is closed; a desktop notice when something new needs her; what is
    merged and not released, by repository.
  - *Needs a setting on the machine:* a session stopped on a prompt (hooks, #9), and how near the
    account is to its plan's limits.
  - *Acts:* a reply to an agent and starting one, from the hub; and a merge button. These reverse
    "Read-only at first".
  - *Phone:* the hub reached from her phone. This reverses "It listens on 127.0.0.1 only".

  **Pause and resume, by message** (the owner, 2026-12-03, in the designer's session, on #63's
  question 8: "the message way"). The hub sends an agent a fixed message, in the reply's own
  channel: finish the step, start nothing new, wait. The page says "Asked to pause at 10:42",
  never "Paused", since it can't know the agent stopped. No hook and no new setting.

  **Not decided, and hers:** how the phone reaches the hub, whether the phone may act, the merge
  method, and which hooks go in which settings file. Each is a "Decide first" on its issue, and
  no settings file changes before she has seen the exact change. **Until a track's own issue is
  decided and built, the rules under "How it must behave" stand as written:** the hub that is on
  `main` only reads and listens on 127.0.0.1 only. A hub that merges or is reachable off the
  machine needs a sign-in first, since today any local program can read the page.

Not decided: hooks. A session stopped on a permission prompt can't be seen without them, and adding
them changes a settings file that applies to every session on the machine. The first version is
built without hooks and says nothing it can't know.

## What never goes in this repository

- **Nothing read from a real machine.** No session file, no transcript, no line copied from one, no
  export, no screenshot of real work. Test fixtures and design drawings use invented agents,
  invented repositories and invented pull requests.
- **Nothing from a private repository:** no title, number, name or count.
- No secret, token, key, email address or path from anyone's machine, in a file or in a commit's
  author line. The hub's own configuration
  file (`fremen.config.json`) is ignored by git and stays local.
- Issues, comments and pull requests here are public too: write "the owner", and name agents only
  by the names in "Who builds it".

## How it must behave

- **It listens on 127.0.0.1 only,** never on every interface, and refuses a request whose `Host` or
  `Origin` isn't its own: any web page a person opens can try to reach a local server.
- **It only reads.** It never writes under `~/.claude`, never opens the `.key` files there, and
  never changes a setting.
- **It shows only the workspace folders listed in its configuration.** A machine can hold other
  people's or another organisation's sessions; those don't appear.
- **A session's name is shown only when the roster has it.** Claude Code can make a session's title
  from the first thing typed into it, so a name the roster doesn't know may be prompt text. Such a
  session shows as "Unnamed session", with its folder, and its recorded name never reaches the page.
- **It says what is recorded, not what it probably means.** "Out of draft, a reader has commented"
  when that is what GitHub shows; never "ready" on a guess. Every figure from a source carries how
  fresh that source is.
- It makes no network request except to GitHub through the `gh` sign-in already on the machine.
- **Only a signed-in browser gets anything from it** (#86, merged 2026-12-04). A browser is signed
  in by `./fremen.sh open`, keeps its token in its own storage and sends it as a header: there is
  no cookie. The hub keeps only the hash of each token, in its state folder
  (`$XDG_STATE_HOME/fremen`, or `~/.local/state/fremen`), which must be 0700 and its file 0600.
  `./fremen.sh forget` lists the signed-in browsers and signs one or all of them out.
- **The page's content policy stays exactly `default-src 'self'` with `base-uri 'none'`,
  `form-action 'none'` and `frame-ancestors 'none'`,** and nothing under `web/src` uses
  `innerHTML`, `dangerouslySetInnerHTML`, `insertAdjacentHTML`, `document.write`, `eval` or
  `new Function`. The token is readable by any script that runs in the page, so the page runs no
  script but its own. Tests hold both (`server/server.test.ts`, `web/src/signin.test.ts`); a
  change that needs either loosened goes to the owner first.

## Where its facts come from

Checked on 2026-12-02 on Linux under WSL. Only the first is a documented interface; the two after
it are Claude Code's own files and can change with an update, so each is read in one module that
can be replaced.

| Fact | Source |
| --- | --- |
| Which sessions are open, their name, folder and whether busy or idle | `claude agents --json`, documented for scripts |
| When a status last changed, and the desktop app's own id for a session | `~/.claude/sessions/<pid>.json`. A process id can be reused: compare the recorded start time with the process's. Names aren't unique: key on the session id |
| What a session did: tool calls with times, messages between sessions, token use | `~/.claude/projects/<project>/<session id>.jsonl`, one JSON object per line. Files run to a hundred megabytes: read only the new bytes, keep an unfinished last line for the next read. Count each message id once for tokens |
| Pull requests and issues: draft, checks and their date, conflicts, comments, labels | GitHub, through `gh`, in as few queries as possible |
| Who is who: an agent's role and project, open or closed | A roster in the hub's local configuration, because a closed session's role is in no data |

What can't be known today, so the page doesn't claim it: who wrote a pull request beyond a line in
its description, whether a comment is an approval, whether a message was read, and whether a
session is stopped on a permission prompt.

## The stack

Node 22 and TypeScript for the server, with server-sent events to the page. React with Vite for the
page. No database at first: memory, and a small local file of how far each transcript has been read.
`server/` holds the server, `web/` the page, `design/` the drawings.

## Who builds it

| Who | Role |
| --- | --- |
| The owner | Decides, approves and merges every pull request. |
| Paul | Plans: writes the issues and their order, keeps this guide current. Writes no product code. |
| Gurney | Coder. |
| Alia | Designer. Reads every screen against her drawings. |
| Hayt | Reads Gurney's code. (Proposed by Paul; the owner hasn't said.) |

## How the work flows

- **Work comes from an issue here.** The milestone `v0.1: this PC, read-only` was the first
  version, and all of it is on `main` since 2026-12-02. `v0.2: the Esper look` is built and waits
  for its merges. `v0.3: the hub helps her day` is next: the ten things the owner asked for on
  2026-12-03, drawn first, the reading ones before the ones that act. `Later` holds other
  machines.
- **Claim an issue before starting:** assign it and comment that you've started, naming yourself.
- **Branches are `ixw-NNNN_short_title`,** from the issue's number in four digits. Never `wave-`.
  Work in a worktree under `.worktrees/<agent>/`.
- **A pull request is a draft until it has been read.** Hayt reads code, Alia reads a screen; each
  comments on the pull request, and it leaves draft only on the reader's word there. The owner
  merges; nobody merges their own or pushes to `main`.
- **An issue an agent holds starts with a line `Agent: <name>`,** as a pull request's description
  does: the agent writes it at the top of the issue's description when it takes the issue, and
  takes it out when it hands the issue back. The hub shows an issue under an agent only by that
  line.
- **Every pull request description starts with a line `Agent: <name>`.** A reader's comment starts
  with `Agent: <name>` and then, on its own line, `Read: can leave draft.` or
  `Read: changes asked.` The reader names the commit read when possible,
  `Read: can leave draft at 398e8e4.`, so the hub can tell exactly whether the pull request changed
  since; without a commit it compares dates. The hub reads these lines, here and in the
  repositories it watches. It counts a fixed line only when its account is an owner, a member or a
  collaborator of that repository, because anyone can write on a public one. A text by any other
  account stays listed, with no agent and no read.
- **A pull request that must merge after another says so on a line of its own,** under the
  `Agent:` line: `Needs first: #44, #46.`, or `Needs first: owner/name#70.` for one in another
  repository. No line when it needs nothing. The hub's merge run orders stacks by it. (Proposed
  by Paul, 2026-12-03; the hub also still reads "needs #N first" anywhere in a description.)
- **Commit with GitHub's no-reply address,** never a personal one: this repository is public, and a
  commit publishes its author's and committer's addresses for good. Pass it for the commit
  (`git -c user.email=<the no-reply address> commit ...`); don't change anyone's git settings.
- One issue, one pull request, with `Closes #N`. A fix comes with a test that fails without it.
- Say what you ran and what you only read.
