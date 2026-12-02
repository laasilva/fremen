# Fremen: the screens of the first version

The information design and the drawings for the first version, for issue #7. By Alia, the designer. Revised on 2026-12-02 with what the first two screens' code found: more states, the reader's name on a pull request, a read that is older than the last push, and "Merged today".

**Everything in the drawings is invented:** the agents (Mara, Tomas, Ines, Odile, Bram, Sefa, Kei, Noor), the projects (Orchard, Lantern), every repository, pull request, decision, message, time and amount. Nothing was read from a real machine or a private repository.

## How to look at it

- `screens/fremen.html` is the drawing. Open it in a browser. It needs no server and loads nothing from the network. Drag to move, scroll to zoom, click a node.
- `renders/` holds pictures of it, taken with headless Chrome on 2026-12-02, for reading on GitHub.

The address chooses what the drawing shows: `?theme=dark` or `light`; `&panel=agent`, `talk`, `pull`, `decision` or `project`; `&only=you`; `&state=first` or `github`; `&zoom=0.8`; `&x=` and `&y=` to start moved; `&merged=1`.

| Picture | What it shows |
| --- | --- |
| `wide-dark.png` | The whole page on a wide screen |
| `laptop-light.png` | The same on a laptop, in light |
| `wide-dark-moved.png` | The canvas moved down, to the foot of the tree and a folded branch |
| `wide-light-agent.png` | One agent's panel: activity, messages, spending |
| `laptop-dark-conversation.png` | A conversation between two agents, opened in the panel |
| `needs-you-only.png` | "Only what needs you", with a decision's panel |
| `pull-request.png` | A pull request's panel |
| `project-spending.png` | A project's panel: spending by agent |
| `first-run.png` | Started, with no folder listed yet |
| `github-not-answering.png` | GitHub not answering |
| `merged-today.png` | "Merged today" opened from the bar |

It is a drawing, not the product. Moving and zooming work so the owner can try the feel. The small map in the corner is a picture, and "Fit" is approximate.

## What the owner decided, and where it is in the drawing

| Decided on 2026-12-02 | In the drawing |
| --- | --- |
| A canvas to move around, with the planner and the agents as a live tree | The page is one tree on a canvas: the planner at the root, projects, their agents, and what each agent holds |
| What needs her shows on the tree, with a small bar of totals | Amber nodes, an amber line leading to each from the root, and "Needs you 6" in the bar |
| Read-only, with links | Every panel has one link out: "Open on GitHub", "Open session". Nothing on the page changes anything |
| Token use and spending, per agent and per project | A line on every agent and project node, a total at the root and in the bar, and a section in each panel |
| A message shows its first line and opens to the conversation | "Messages with other agents" in the agent's panel, opening in the same panel |
| Never the text of a prompt, nor what a tool returned | Activity is tool names and times. A note under a conversation says what it is |
| Hooks are not decided | "Stopped on a prompt: not shown without hooks" is a dashed, empty place in the bar. No node has that state |

## The tree

It reads left to right: the planner, the projects, the agents, and what each agent holds.

Left to right, not top to bottom, because every node is a line of words. Rows stack, long titles have room, and the four levels fit a laptop's width at 80%.

| Level | Node | At a glance |
| --- | --- | --- |
| Root | The planner | Name, state, and everyone's spending today |
| Project | One per project in the roster | Agents and pull requests as counts, spending today |
| Agent | One per agent in the roster, open or closed | Name, role, state and since when, one line on what it is doing, a strip of its day, spending today |
| Held | What the agent holds | A pull request (title, then number and where it stands), or its helpers as one folded line with counts only |

A decision asked of the owner belongs to a project, not to an agent, so it hangs from the project, above its agents.

**Where the shape comes from.** The sessions themselves are peers: nothing on the machine says one session works for another. The tree's shape comes from the roster in the hub's configuration, which says who plans and who is on which project.

**Folding.** A branch where nothing moves folds to one line: a closed agent that holds nothing is "Noor · Designer · closed 3 days · holds nothing". A closed agent that still holds work keeps its node, dashed and with no strip, so what it holds can be seen. Helpers fold to one line. "Only what needs you" folds away every branch with nothing amber on it.

**Moving.** The page opens with the whole tree fitted to the screen, at 100% at most. Drag to pan. Scroll, or the buttons, to zoom. "Fit" shows the whole tree again. A small map shows where the view is. With the keyboard: Tab goes through the nodes in reading order, Enter opens one, Escape closes the panel.

## States

Five, each with a shape and a word, never colour alone.

| State | Mark | Means | From |
| --- | --- | --- | --- |
| Working | Filled dot | In a turn | The list of sessions |
| Quiet | Ring in the working colour | In a turn, with no tool call for 10 minutes and none running | Times of tool calls |
| Idle | Grey ring | Open, not in a turn | The list of sessions |
| Closed | Dash | In the roster, with no session open | The roster |
| Stopped on a prompt | Not drawn | A session waiting for the owner's yes | Cannot be seen without hooks |

Two more words, for what the sources cannot say yet:

- **Not read yet.** Before the list of sessions has been read once, nobody is called closed.
- **Open.** A session whose recorded status is neither busy nor idle. It gets no word of its own until someone has seen what else a status can be.

**"Closed · 6 days."** How long an agent has been closed is the time of the last record in its latest session, which the activity issue (#5) reads. Until then the node says "Closed" alone.

**A session the roster does not know** hangs under "Not in the roster", beside the projects. It reads "Unnamed session", with the end of its folder below, such as `…/example/tools`, and the whole path on hover. Its recorded name is never shown, because Claude Code can make a name from the first thing a person typed.

**An agent with several open sessions** gets a node for each, under the agent. With one session, the agent's node is that session. The busiest one speaks for the agent.

A long tool call is not quiet. The node says "Running Bash for 2 min."

An idle agent's line says who it last wrote to: "Last wrote to Odile at 16:10. Nothing back since." The page does not say what an agent is waiting for, because nothing records that.

## What needs the owner

Amber means "you" and nothing else.

A node is amber when the sources say, in so many words, that it is the owner's turn:

- **A decision:** an open issue with the label for the owner.
- **A pull request:** out of draft, with a reader's comment that starts with `Read: can leave draft.` and is newer than the last push, with no failed check and no conflict.

A pull request out of draft with no such line is shown plainly as "Out of draft · no Read line". It is not amber and not trouble.

**A read can be older than the last push.** Then "read by Ines" is true and misleading, because what she read is not what is there now. GitHub records both times, so the line says "read by Ines · changed since", and the pull request is not amber until it is read again.

**The bar** counts them and steps through them: "Needs you 6" opens the first and moves the canvas to it, and "Next thing for you" in a panel goes on. The order is decisions that hold up work, then pull requests, oldest first. So the queue of the first pass is still there, as a way to walk the tree.

**"Only what needs you"** folds the tree to the amber nodes and the path to each.

## Where a pull request stands

One line under its title, from what GitHub records. The reader is named.

| It says | When |
| --- | --- |
| Draft · no read yet | A draft with no reader's line |
| Draft · changes asked by Odile | A draft whose last reader's line is `Read: changes asked.` |
| Draft · read by Ines | A draft whose last reader's line is `Read: can leave draft.`, not yet taken out of draft |
| Out of draft · read by Ines | Out of draft, with `Read: can leave draft.` |
| Out of draft · no Read line | Out of draft, with no reader's line |
| … · changed since | The last push is newer than the reader's line |

Trouble is a line of its own under that, in bold and in the trouble colour, and only when there is some:

| It says | When |
| --- | --- |
| Checks failed 2 h ago | The last check failed, with how long ago it ran |
| Conflicts | It conflicts with its base |

Passing checks and the pull request's age are in its panel, not on the node.

**Whose it is.** The agent is the name on the description's first line, `Agent: <name>`. Without one, the pull request hangs under its repository's project, from "Author not named". With a name the roster does not have, it hangs from "Author not in the roster". The configuration says which project a repository belongs to. A repository with none hangs its unnamed pull requests from one branch beside the projects.

**Merged today.** The bar has a count, "Merged today 3", that opens a short list: each pull request's title, its number, its agent and how long ago. Today starts at midnight where the hub runs.

## The panel

Clicking a node opens a panel at the right. The canvas stays behind it and still moves.

**An agent.** State and since when; "Open session" with "Copy its name" beside it; activity; messages with other agents; spending; the session's facts.

**Activity** is tool names and times only: the last few calls, how long a running one has run, and a count for the last hour. Never what a tool was given or what it returned.

**Helpers** are a count: how many are running and how many finished today. A helper's task is words the agent passed to a tool, so it is not shown.

**A pull request.** The facts above as a list, each with where it comes from, and "Open on GitHub".

**A decision.** The issue's own `Recommendation:` line, or "No recommendation line"; what it holds up, from "blocked by" links; "Open the issue on GitHub".

**A project.** Spending by agent, and its pull requests counted by where they stand.

## Spending without a bill

The first research question. Three rules:

1. **One figure where you look, detail where you ask.** A node carries one quiet line: "$9.80 · 3.1M". The bar carries today's total. Nothing else about money is on the canvas.
2. **A shape, not a table.** In an agent's panel: today's figure, seven small bars for the week, and one sentence with the week's total. In a project's panel: one bar per agent. No rows of line items, no per-model breakdown, no running counter.
3. **It says what it is.** "An estimate: tokens counted from this machine's records, at list prices. A plan with a flat fee is not billed this way."

Spending is never amber and never a warning. A limit that warns is a later decision.

## A conversation, without leaving the page

The second research question.

- The agent's panel lists who it has exchanged messages with, each as the first line of the last message.
- Opening one replaces the panel's content with the conversation: the two names, the messages in order with their times, the other agent's on the left.
- "‹ Tomas" at the top goes back to the agent. Escape does the same, and a second Escape closes the panel. The browser's back button follows the same steps.
- The canvas does not move while a conversation is open.
- Under it: "These are messages one agent sent another. Nothing a person typed to an agent appears here or anywhere else."

## How fresh it is

The bar ends with each source and its age: "Sessions live · activity 4 s ago · GitHub 40 s ago".

When a source stops answering, the bar says so in the trouble colour with the time, a strip under the bar says what is stale and what is still live, and the nodes keep their last known state. Nothing is hidden.

## A page with nothing to show

Started with no folder listed: one sentence on why nothing shows, what to add and where, and that it listens on this computer only.

## Sizes and themes

- **Wide screen:** the tree at 100% with the panel beside it.
- **Laptop:** the tree at 80%, and the panel over the right side of the canvas.
- **Light and dark** are one design with the ground and the ink exchanged. It follows the system and has a switch.
- **Type:** the system's own face, because the page loads nothing from the network.
- **Colour:** ink and paper, amber for "you", blue for working, one red for trouble, always with a word.
- **Movement:** a slow pulse on a working dot, off when the system asks for less motion. Nothing else moves by itself.

## Which screen each issue builds from

| Issue | Builds from |
| --- | --- |
| #1 skeleton | The bar, the empty canvas with its controls, `first-run.png`, and the freshness line |
| #2 sessions | The tree down to the agents: `wide-dark.png`, `laptop-light.png`, and "States" |
| #3 pull requests | The held nodes, `pull-request.png`, `merged-today.png`, and "Where a pull request stands" |
| #4 needs you | The amber nodes, the bar's count, `needs-you-only.png`, and "What needs the owner" |
| #5 activity | `wide-light-agent.png` and `laptop-dark-conversation.png` |
| #6 cost | The spending line on nodes, `project-spending.png`, and "Spending without a bill" |

## Open

- **Hooks.** Until they are decided, "Stopped on a prompt" stays an empty place.
- **"Open session".** Whether a page in the browser can open a session in the desktop app has not been tried. "Copy its name" is drawn beside it for that reason.
- **Left to right.** The owner's reference draws its tree top to bottom on a wide screen. This one runs left to right for the reasons above. It is the first thing to change if it reads wrong to her.
