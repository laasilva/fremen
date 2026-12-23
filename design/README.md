# Fremen: the screens of the first version

The information design and the drawings for the first version. By Alia, the designer. Redone on 2026-12-02 for issue #18, after the owner ran the first build: the canvas now shows agents and nothing else, and an agent's pull requests are in its side panel.

**Everything in the drawings is invented:** the agents (Mara, Tomas, Ines, Odile, Bram, Sefa, Kei, Noor, Juno), the projects (Orchard, Lantern), every repository, pull request, decision, message, time and amount. Nothing was read from a real machine or a private repository.

## How to look at it

- `screens/fremen.html` is the drawing. Open it in a browser. It needs no server and loads nothing from the network. Drag to move, scroll to zoom, click a node.
- `renders/` holds pictures of it, taken with headless Chrome on 2026-12-02, for reading on GitHub.

The address chooses what the drawing shows: `?theme=dark` or `light`; `&panel=agent`, `many`, `pull`, `talk`, `project` or `decision`; `&only=you`; `&merged=1`; `&state=first` or `github`; `&zoom=0.8`; `&x=` and `&y=` to start moved; `&see=deutan` or `protan`.

| Picture | What it shows |
| --- | --- |
| `canvas-wide-dark.png` | The whole page on a wide screen: nine agents, three groups, no other node |
| `canvas-laptop-light.png` | The same on a laptop at 80%, in light |
| `agent-panel.png` | An agent's panel, with its pull requests first |
| `agent-many-pull-requests.png` | An agent with 17 open pull requests: one node on the canvas, a list in the panel |
| `pull-request.png` | One pull request's facts, opened from a row in the panel |
| `project-panel.png` | A project's panel: its decisions, its pull requests with no author named, its spending |
| `decision.png` | A decision asked of the owner, opened from the project's panel |
| `conversation.png` | A conversation between two agents, opened in the panel |
| `canvas-without-red-green-dark.png`, `canvas-without-red-green-light.png` | The canvas as someone who does not tell red from green sees it |
| `only-what-needs-you.png` | "Only what needs you" |
| `merged-today.png` | "Merged today" opened from the bar |
| `first-run.png` | Started, with no folder listed yet |
| `github-not-answering.png` | GitHub not answering |

It is a drawing, not the product. Moving and zooming work so the owner can try the feel. Every node opens one example panel, not its own. The small map in the corner is a picture, and "Fit" is approximate.

## The look: Esper

On 2026-12-02 the owner said the first build looked too simple and asked for a look of its own: cyberpunk, "a blade runner/old timey idea of technology". From three drawn variants she chose **Esper**, with scan lines on and two lights, night and daylight. It is drawn in `look/`, for issue #29.

**The look changes the surface and nothing else.** The tree, the words on a node, what each colour means and what the page never shows are as the rest of this brief has them. So there are two sets of pictures, and each answers one question:

| To know | Look at |
| --- | --- |
| What a part means, and every state the page can be in | `screens/fremen.html` and `renders/`, drawn before the look |
| How the page looks | `look/esper.html` and `look/renders/` |

Where the two differ in appearance, `look/` is right. Where they differ in what is said, this brief is right.

`look/esper.html` takes `?light=night` or `day`; `&direction=down` or `right`; `&density=full` or `compact`; `&texture=on` or `off`; `&show=screen`, `parts`, `panels`, `agent`, `run`, `stopped` or `acts`. It loads its three faces from the network, as a drawing may. The hub may not: see "Type" below.

| Picture | What it shows |
| --- | --- |
| `look/renders/screen-night.png` | The whole page at night, with an agent's panel open |
| `look/renders/screen-daylight.png` | The same in daylight |
| `look/renders/parts-night.png`, `parts-daylight.png` | Each kind of node by itself: in trouble, pending on someone else, merged, none, closed with something open, closed and folded |
| `look/renders/panels-night.png`, `panels-daylight.png` | Everything pending, by kind: an agent's panel, a project's, the same with "Not started" opened, and an issue's facts. `?show=panels` |
| `look/renders/agent-night.png`, `agent-daylight.png` | More about an agent: a working agent and an idle one. `?show=agent` |
| `look/renders/run-night.png`, `run-daylight.png` | What waits for the owner, in the order to do it: the list "Needs you" opens, one pull request of the run, what isn't released, and the notice. `?show=run` |
| `look/renders/stopped-night.png`, `stopped-daylight.png` | A session stopped on the owner, and the plan's limits: the bar at four levels, two stopped nodes, the list, an agent's panel, and the limits opened. `?show=stopped` |
| `look/renders/acts-night.png`, `acts-daylight.png` | The hub acts: the merge key and its sheet, the run with its keys, a reply, pause and go on, starting an agent, and how a key that acts looks. `?show=acts` |
| `look/renders/phone-night.png`, `phone-daylight.png` | The hub on a phone: what it opens on, a pull request's facts, an agent's panel, the tree, pairing, coming back to the page, the hub out of reach, and the panel "Phones" on the computer, off and on. `?show=phone` |
| `look/renders/tree-right.png` | A view option: the tree reading to the right |
| `look/renders/tree-compact.png` | A view option: compact nodes |

### What it is made of

- **The ground.** The canvas is blue-black glass with a grid of small crosses, 48 apart. The bar, the panel and a node with no status are one step lighter.
- **Texture.** Still scan lines and, at night, a dark edge, over the canvas only. Never over the panel, and never moving. One switch turns them off.
- **Frames.** Everything is square. A node has a frame of one pixel and four brackets just outside its corners, both in its status colour. A node in trouble also has a hazard band across its top, so trouble is a shape as well as a red. A closed agent is dashed, with no brackets and no wash.
- **Lines.** The tree's lines are circuit traces with corners cut at 45 degrees. Dashes in the working blue run along the trace of an agent that is in a turn.
- **The lamp** of a state keeps the shapes "States" gives: a lit dot, a ring, a grey ring, a dash.
- **The strip of a day** is 48 lamps, one for each half hour. Now is a taller, brighter one, and the hours still to come are left open, so they don't read as idle.
- **Solid amber** is still the owner's alone, with its diamond. In daylight the block has an amber frame, because the fill alone is too close to the paper.
- **Keys.** Every button that isn't the owner's is a square key with a thin border and its face in capitals.
- **The readout** at the foot of the canvas says the real zoom and position, in the form `ZM 100 · NS +0000 · EW +0000`.

### Colour

Esper has no colour of its own. The neutrals are a blue-black and an ice white, and the only other colours on the screen are the four status colours, so trouble is seen first. No brand colour, accent or gradient is added.

The four status colours keep the values "The colours, and how they were chosen" gives. The grounds under them are new, so every pair of a colour and its ground was measured again: 4.5 to 1 for words, 3 to 1 for a frame, a mark or the edge of a control, in both lights. The table is `system/project/contrast.md`, written by `system/build.py`, which stops with an error when a pair falls under its floor. Measuring changed four things from the first study: daylight's grounds are paler, the idle grey and the edge colour are stronger, and the "for you" block got its frame.

### Type

Three faces, each with one job, all under the Open Font License:

- **Michroma** for names: the hub, an agent, a group, the open panel. Capitals, widely spaced.
- **Chakra Petch** for sentences.
- **IBM Plex Mono** for every figure, time, commit and tool name, and for the small labels.

A sentence is never set in capitals. Nothing is smaller than 10 points, and the smallest sentence is 12. **The hub serves the three faces from its own files:** it makes no request to the network except to GitHub.

### What moves

Two things, and both mean "in a turn now": a working agent's lamp breathes, and dashes run down its trace. With "reduce motion" set on the computer neither moves, and both keep their colour. There is no flashing, no flicker, no glitching text and no typing effect.

### Where its values live

`system/project/tokens.json` is the one source of every colour, face and size. `system/project/components/bundle.css` is the look as classes, and each part has its guidelines beside it under `system/project/components/`. `system/README.md` says how to rebuild. The owner's design system page is built from these files.

### View options

The owner said the tree should be more customisable, "like direction for the tree and stuff like that". The designer proposed this set from that sentence, and the owner confirmed all four on 2026-12-02, on issue #29:

| Option | Positions | What changes |
| --- | --- | --- |
| Direction | Down, Right | Down: the groups side by side, each group's agents in a column under it. Right: the groups in a column, each group's agents in a row beside it. The traces turn with it |
| A node shows | Full, Compact | Compact leaves the name, the state and the line of words. The tool, the strip and the spending are in the panel |
| Scan lines | On, Off | The texture over the canvas: the lines and, at night, the dark edge |
| Light | Night, Daylight, As the computer | The two lights |

They are under one "View" key in the bar and are kept in the browser, with "Reset view". The hub's configuration file isn't touched. What a colour means, the words on a node and what the page never shows are never an option.

## What the owner decided, and where it is in the drawing

| Decided on 2026-12-02 | In the drawing |
| --- | --- |
| A canvas to move around, with the planner and the agents as a live tree | One tree on a canvas: the planner on top, the groups under it, each group's agents under the group |
| The canvas shows agents and nothing else | The planner, the groups and the agents are the only nodes. No pull request, decision, helper or session is one |
| An agent's pull requests show in a side panel | Clicking an agent opens its panel, and the pull requests are the first thing in it |
| An agent's node is highlighted in a colour that sums up its pull requests | The node's border and a light wash, with a mark and a line of words that say the same. See "The colour of an agent" |
| Read-only, with links | Every panel has links out: "Open on GitHub", "Open session". Nothing on the page changes anything |
| Token use and spending, per agent and per project | A line on every agent and group node, the total in the bar, and a section in each panel |
| A message shows its first line and opens to the conversation | "Messages with other agents" in the agent's panel, opening in the same panel |
| Never the text of a prompt, nor what a tool returned | Activity is tool names and times. A note under a conversation says what it is |
| Hooks are not decided | "Stopped on a prompt: not shown without hooks" is a dashed, empty place in the bar. No node has that state |

## The tree

It reads top to bottom: the planner, then the groups side by side, then each group's agents in one column under it.

| Level | Node | At a glance |
| --- | --- | --- |
| Top | The planner | Name, state, and its own spending today and pull requests, like any agent |
| Group | "Across every project", then one per project in the roster | How many agents, what is waiting for the owner in words, spending today |
| Agent | One per agent in the roster, open or closed | Name, role, state and since when, one line on what it is doing, a strip of its day, spending today, and its pull requests as a colour and a line of words |

**Across every project** is a group like a project's, and comes first. It holds the agents the roster gives no project: a designer, an operations agent.

**One node per agent,** however many sessions it has open. The node speaks for the busiest one and says "2 sessions"; the panel lists them.

**Two more groups, only when they have something:** "Not in the roster", for sessions the roster does not know, and "No project", for pull requests in a repository the configuration gives to no project. Both stand after the projects.

**A session the roster does not know** is a node under "Not in the roster". It reads "Unnamed session", with its folder below, from the workspace folder down, such as `apps/tools`. The whole path never reaches the page, on hover or anywhere. Its recorded name is never shown, because Claude Code can make a name from the first thing a person typed.

**Where the shape comes from.** The sessions themselves are peers: nothing on the machine says one session works for another. The tree's shape comes from the roster in the hub's configuration, which says who plans and who is on which project.

**The lines.** One line down from the planner, a bar across the groups, and one line down the left of each column with a short branch to each agent. They are square and quiet. No dots where they meet a node.

**Folding.** A closed agent with no pull request open or merged today, and nothing for the owner, folds to one line: "Noor · Designer · Closed · 3 days". A closed agent that still has pull requests, or an issue that waits for the owner, keeps its node, dashed, with no strip of the day and no wash: the border, the mark and the words keep its colour. "Only what needs you" leaves the planner, the groups and the agents that have something for the owner.

**Moving.** The page opens with the whole tree fitted to the screen, at 100% at most. Drag to pan. Scroll, or the buttons, to zoom. "Fit" shows the whole tree again. A small map shows where the view is, each agent a short bar in its colour. With the keyboard: Tab goes through the nodes in reading order, Enter opens one, Escape closes the panel.

**The keyboard.** Tab goes through the nodes in reading order: the planner, then each group followed by its agents. A node the keyboard comes to is moved into view at once, without animation, and ends 16 clear of the canvas's edges and of what is drawn over the canvas: the notices at the top left, the zoom keys with the coordinates at the bottom left, and the map at the bottom right. One band at the top and one at the bottom is enough. A node too tall for what is left has the whole canvas.

## The colour of an agent

The owner's words: "If the agent opened 3 PRs, 2 are merged and 1 is pending, it should be highlighted in a warning color. If 3 are merged, it should show as green."

An agent's colour comes from its open pull requests and the ones merged today. The first row that applies wins.

| Colour | Mark | When |
| --- | --- | --- |
| Red, "in trouble" | Triangle | At least one open pull request has a failed check or a conflict |
| Amber, "pending" | Clock, unless something in it is for her; then the solid "for you" leads the line | At least one pull request is open |
| Green, "merged" | Check in a circle | None is open, and at least one merged today |
| None | None | None open, none merged today |

The colour is the node's border and a light wash behind it. It is never alone: the mark and the line of words at the foot of the node say the same thing, so the page reads without colour.

Her two examples are fixed points: two merged and one pending is amber, "1 open · 2 merged today". Three merged is green, "3 merged today".

### Two questions the owner left to the designer

On 2026-12-02 the owner asked that the designer settle the colours and both questions on #18. These are the designer's answers.

**Which pull requests count: the open ones, and the ones merged today.** Today starts at midnight on the machine.

- Every open one counts, a draft too: in her example "pending" is everything not merged yet.
- A closed one that was not merged does not count.
- Merged ones count for the day they merged. The owner merges every pull request herself, so green is not news to her: it confirms that what she merged today left nothing behind for that agent. The next morning the node is plain again.
- Without a limit in time, every agent that ever merged anything would be green for good, green would mean only "not amber", and the canvas would be coloured all over. With it, a plain node is the resting state and each colour is something to look at.
- It is also what the page already asks GitHub for "Merged today", so the colour and the count in the bar can never disagree.

**Trouble has its own colour: red, above amber.**

- A failed check or a conflict is the agent's to fix. A pending pull request waits on a reader or on her. Those are different people's turns, and one colour for both would hide the one that is stuck.
- It wins over amber and over green, because one stuck pull request matters more than several that are moving.
- An agent in trouble can still hold something for her. The solid "for you" mark below shows on a red node as it does on an amber one.

### One amber, and what is the owner's

The first drawing used amber for "needs you" and nothing else. The owner's "warning colour" is for "pending". They are one colour now, with one meaning: **amber is pending.** What is her turn is pending by definition, so it sits inside the same colour and is told apart by weight and by a mark, not by a second hue:

- **Solid amber with a diamond is hers.** The "Needs you" button in the bar is solid amber. So is every "for you" on the canvas and in a panel: "◆ 1 for you", "◆ 1 decision for you". One look finds every place where it is her turn, on a node of any colour.
- An amber **outline** with a clock is pending on someone else.
- Nothing else on the page is solid amber.

### The colours, and how they were chosen

A colour for each thing a node can say. Blue and grey say what the agent is doing, top right. Red, amber and green say where its pull requests stand, as the node's border, wash and last line.

| Status | Mark | Dark: border, words, wash | Light: border, words, wash |
| --- | --- | --- | --- |
| In trouble | Triangle | `#EF5350` `#FF8F8A` `#351A1C` | `#A3180F` `#96150D` `#FBE4E1` |
| Pending | Clock | `#FFC04A` `#FFC966` `#2F2612` | `#C27A00` `#8A4B00` `#FFEFCF` |
| For you | Diamond, solid | fill `#FFC04A`, ink `#2A1700` | fill `#F0A23B`, ink `#2A1700` |
| Merged today | Check in a circle | `#35C9BA` `#69DCCF` `#0F292B` | `#0F7C74` `#0B625C` `#DAF2F0` |
| Working | Filled dot | `#4FB6FF` | `#1F8FE0` |
| Quiet | Ring | `#4FB6FF` | `#1F8FE0` |
| Idle | Grey ring | `#5B6470` | `#9AA1AB` |
| Closed | Dash, and a dashed border | `#5B6470` | `#9AA1AB` |

In the stylesheet they are `--bad`, `--pend`, `--ok` (each with `-text` and `-wash`), `--pend-fill`, `--pend-ink`, `--work` and `--idle`.

**For someone who does not tell red from green.** About one man in twelve doesn't, so the three colours were chosen by measuring, not by eye:

- Each colour was passed through a simulation of the two common kinds (the matrices of Machado, Oliveira and Fernandes, 2009), and the distance between every pair was taken in OKLab, where 100 is black to white.
- The first set drawn failed: its red and its green came out 5.5 apart in dark and 7.5 in light, close to one colour. Its amber border in light had a contrast of 1.9 to 1 against the page.
- The green was moved toward blue and the red made deeper, because what such a reader keeps is light against dark and blue against yellow. Amber is the light yellow one, red the dark one, green the blue one.

| Pair of borders | Dark: full sight, protan, deutan | Light: full sight, protan, deutan |
| --- | --- | --- |
| Red and amber | 25.0, 26.8, 19.4 | 21.2, 23.8, 18.1 |
| Red and green | 32.7, 24.7, 14.3 | 26.8, 20.6, 12.6 |
| Amber and green | 23.3, 14.4, 19.7 | 22.7, 12.8, 19.7 |

The smallest is 12.6, against 5.5 before. `canvas-without-red-green-dark.png` and `-light.png` show the page through the simulation; `&see=deutan` or `&see=protan` in the address does the same in the drawing. Red and amber are then both yellowish and differ in how light they are, which is why the triangle and the words are part of the design and not an extra.

**Contrast,** by the measures of WCAG 2.2:

- Every border is at least 3 to 1 against the page: 5.4, 11.6 and 9.2 in dark; 7.0, 3.1 and 4.6 in light.
- The coloured words are at least 4.5 to 1 on their wash: 7.3, 9.8 and 9.3 in dark; 7.2, 6.0 and 6.2 in light.
- The ink on solid amber is 10.6 to 1 in dark and 8.1 in light.
- On a coloured node the quiet lines use the second ink, not the third, which falls just under 4.5 on a wash.

One border width for every node. A thicker border for trouble would change the node's size beside its neighbours.

## What the node says in words

The last line of an agent's node, most pressing first, with zeros left out:

`1 in trouble · 2 for you · 3 more open · 2 merged today`

| Words | Counts |
| --- | --- |
| in trouble | Open, with a failed check or a conflict |
| for you | Everything of this agent's that is the owner's turn, in one count. A pull request: open, out of draft, with a reader's line `Read: can leave draft` at the commit it is on now, no failed check and no conflict. An issue: one that waits for the owner and names this agent on its first line |
| open / more open | Every other open one. "open" when it is the only count of open ones, "more open" after another |
| merged today | Merged since midnight |

The counts of open ones add up to what the panel's heading says: 2 + 6 + 9 is "17 open".

An agent with none says "No pull requests open or merged today", in the quiet colour. A folded agent says nothing.

**A node says a time as a row does,** without minutes once it passes an hour: "Working · 1 h", "Running Bash for 1 h", "Stopped on you · 1 h". See "How a time is said".

**An issue for the owner that names an agent is that agent's on the canvas too** (decided from the reading of the "Only what needs you" key). The solid amber "for you" counts it with the agent's pull requests, and the panel says which is which. The node's colour does not change: it is still the pull requests', so an agent with no pull request and one such issue has no colour and an amber "1 for you", as a group's node has. It is counted once: on the agent's node, and not in the words of its project's node, though the project's panel still lists it with the agent's name on the row. "Needs you" opens the agent's panel for it.

A pull request is counted once, by the first of these that applies. One that is out of draft with a read and a failed check is in trouble, not for her.

## What needs the owner

It is the owner's turn only when the sources say so in as many words:

- **A pull request:** as "for you" above. One out of draft with no reader's line is "Out of draft · no Read line", and is not for her.
- **A decision:** an open issue with the label for the owner and a "Decide first" section.
- **Something only she can do:** an open issue with that label and no "Decide first" section.

**A read can be older than the last push.** The reader names the commit read, `Read: can leave draft at 3f2a91c.`, and the hub compares it with the commit the pull request is on. When they differ, the line says "read by Ines · changed since", and the pull request is not for her until it is read again. A read with no commit named is compared by date.

**The bar** counts them: "Needs you 11", and beside it on a very wide screen "9 pull requests · 2 decisions".

*Issue #61 replaces the walk and the order below with a list: see "What waits for her, in the order to do it". Until that is built, this is what the page does.*

**Stepping through them.** The things that need her are no longer nodes, so the button walks the panels:

1. Pressing "Needs you" opens the first item's facts in the panel, moves the canvas so that its agent's or its project's node is in view, and rings that node.
2. "Next thing for you ›" in the panel goes to the next, moving the canvas when the node changes. After the last it goes back to the first.
3. The panel says where she is: "1 of 11 things that need you".
4. The back link at the top, "‹ Tomas" or "‹ Orchard", leaves the walk and shows the whole panel of that agent or project.

The order is the one issue #4 set: decisions that hold up work, then the pull requests that are hers, then the things only she can do, then the other decisions, folded to a line each. Within each, the oldest comes first. A merge is one click and releases the work stacked behind it, so it stands ahead of a decision that holds nothing up.

**"Only what needs you"** leaves the planner, the groups, and the agents with something for her. A group with nothing for her keeps its node and shows no agents.

- **It is not kept.** The key hides agents, and a page that opens with agents hidden because of a key pressed yesterday is how an agent in trouble goes unseen. It is off whenever the page opens, and "Reset view" has nothing to do with it. The view options change how the tree is drawn; this changes what is on it.
- **While it is on, the page says what is left out.** The key is filled in ink, and a note at the canvas's top left says "Showing 3 of 7 agents." The planner counts, since its node is on the canvas.
- An agent in trouble with nothing for her is hidden like any other. The note is what keeps that honest.
- An open panel stays when its agent leaves the canvas.

**"Needs you" at zero** loses its fill and its diamond: solid amber is her turn, and at zero nothing is. It keeps its words, "Needs you 0", and opens to one sentence, "Nothing needs you now."

## What waits for her, in the order to do it

For issue #61. On 2026-12-03 the owner asked which features would help her day, and decided: "let's put those changes to work, including the ones you listed that are not present currently like the reply, merge button and phone access". This is the first part of that, the five things that only read. It is drawn in `look/renders/run-night.png` and `run-daylight.png`.

The reason for all five: with several agents at work, the one who merges and decides is the narrow place. The page helps most by putting what waits for her in the order she can do it, and by not needing to be watched.

### "Needs you" opens a list

Until now the key walked her items one at a time. It now opens **"For you"** in the panel: every item, in three kinds, each with its count. A row opens that item's facts, where "‹" and "›" go through the list in its order and "2 of 10" says where she is. This replaces the order issue #4 set. With the whole list in view the order inside a kind matters more than the order of the kinds, and a decision that holds up work says so in its own row.

| Kind | What is in it | Its order |
| --- | --- | --- |
| To merge | Every pull request that is hers, as "What needs the owner" defines it | The merge run, below |
| To decide | Every decision asked of her | By how many open issues each holds up, then the oldest |
| Only you can do | What only she can do, and each closed reader | The oldest first |

In this list no row carries the "for you" block: every row is hers, and the amber edge says it.

**A row is one thing to press.** The title is its one key, and the key's area is the whole row: a press on any of its lines opens it. With the keyboard the frame goes round the row. The arrow that opens GitHub stays its own key, above the row. Going back with "‹ For you" puts her on the row she just left, brought into view, not on the row she opened first. "›" on the last item goes to the first, and "‹" on the first to the last. An item that stops being hers while its facts are open stays open and says "No longer for you".

**Opening a row still shows where it belongs.** When a row's facts open, the canvas moves so that the item's agent, or its project, is in view, and that node is ringed. "‹" and "›" do the same when the node changes. The link back at the top is "‹ For you". At none, "Needs you" stays a plain key that opens to "Nothing needs you now."

### The merge run

She merges in sittings. A sitting needs the pull requests in the order they can be merged, so:

- **By repository,** the one with the oldest pull request for her first.
- **Inside one, a stack from the bottom up.** A pull request that needs another first sits under it, set in, and says "After #41". Then the oldest out of draft first.
- **Each row is numbered** in the order of the whole run.
- **Each row says its size and its wait:** "+96 −12 in 4 files · out of draft 2 days". A wait on a row is in the page's clock words, without minutes once it passes an hour, as every time on a row is: see "How a time is said".
- **Each row says where it stands,** in one of four ways: "Can be merged"; "After #41", when what it needs is hers and comes first in the list; "Not yet: waits for #20, a draft", when what it needs is not hers to merge; and "Can't tell what it needs first", when its description says it needs something and the hub can't read what. The first is in full ink, the other three in the second ink. No new colour. Only the first counts in "can go now".
- **In a repository whose titles choose the release,** the row ends with what its title would cut: "cuts a patch release", or "cuts no release" when its first word cuts nothing. The hub's configuration says which repositories those are and which first word cuts what.
- The heading counts both: "5 · 2 can go now".

**How the hub knows what a pull request needs:** its base is another open pull request's branch, or its description has the fixed line `Needs first: #41.` under its `Agent:` line (the planner's proposal of 2026-12-03). It also still reads "needs #N first" anywhere in a description. Nothing else is inferred.

**When it can't read what is needed, it says so and never "Can be merged".** A line `Needs first:` that holds anything but pull requests, or a sentence with "needs", a `#` and "first" that isn't only their names, makes the row say "Can't tell what it needs first". Its facts say which of the two it found, and "Read it on GitHub before merging." A line `Needs first: nothing.` is such a line: the rule is no line when nothing is needed. Two cases are read as nothing, and their row can say "Can be merged": words after the first 16,384 characters of a description, and a "needs" and a "first" more than about 200 characters apart. Both are far from how anyone writes it, and the fixed line is the rule.

A pull request's facts gain four lines: "Can merge", "Size", "Out of draft" and, where it applies, "Release", each with where it comes from under it.

### Decisions, by what they hold up

A decision's row says how long it has waited and how many open issues are blocked by it: "Holds up 3 issues", "Holds up nothing". The most blocking comes first, then the oldest. Its `Recommendation:` line stays under it, when the issue has one. "Holds up" counts only what GitHub records as blocked by that issue.

### A reader who isn't open

A draft with no reader's line at its last commit can't move while none of its readers has a session open, and only the owner opens a session. So that is hers: **one item for each closed reader, never one for each draft.** "Open Kei's session", then "Reads Bram's work · closed 2 days", then "2 drafts wait for a read: lantern-site#20, #22". It has no arrow to GitHub: there is nothing to open there.

- The closed reader's node says it too, in the amber block: "2 drafts wait for a read here". A closed agent with this keeps its node, as one with an open pull request does. **Its frame doesn't change for this:** a node's colour comes only from the agent's own pull requests, so a closed reader with none has a plain dashed frame, and the block says what waits. (The first drawing had it amber; that was wrong.)
- Its facts are "State", "Reads" and the drafts that wait, each a row with its own arrow and how long it has had no read at its last commit.
- It stops when the reader's session opens, or when the drafts get their line from another reader.
- Among the things only she can do it sorts by how long its oldest waiting draft has been without a read. The row still says how long the session has been closed.
- The hub learns who reads whose work from its roster: each agent has `readers`, the names who read its pull requests. An agent with none listed never raises this.

### A notice on the desktop

So that the page need not be watched, the browser shows a notice when something new is hers.

- **One notice for one reading of GitHub.** One new thing: "Fremen: 1 new for you", and under it the kind and the title, "To merge: Print a recipe · orchard-app#42". Several: "Fremen: 3 new for you" and "2 to merge · 1 to decide", with "1 only you can do" for the third kind.
- **It never fires** when the count goes down, for "Worth knowing", for what was already there when the page opened, or twice for one thing. "Twice" holds for as long as the page is open: a thing that leaves and comes back raises no second notice. The count and the tab's title still show it.
- A press on it brings the page forward and opens "For you".
- **Not while the page is in front and can be seen.** The count on the page and in the tab changes, and that is enough.
- **Off until she turns it on,** under "View": "Notices", off or on. The browser asks its own question then, once, and never when the page opens. If the browser refuses: "Your browser doesn't let this page show notices. Its settings for this page change that." While the browser has no answer, nothing was refused, so the page says that instead: "The browser has given no answer. "On" asks it." That holds when she closed the browser's question without answering, and when the page opens with "Notices" kept on and nothing asked yet. A browser that has no notices, or that fails when the page makes one, gets a third sentence, since no setting changes it: "This browser can't show notices for this page." The switch says "On" only when the browser lets the page; otherwise it says "Off" with one of the three sentences.
- **"Reset view" leaves "Notices" as it is,** or notices would stop without a word when she only wanted the look back. The order of the menu says so: the four options of the view, "Reset view", a line, then "Notices" with its sentence.
- **The tab's title carries the count,** "(10) Fremen", whether notices are on or off, and "Fremen" alone at none.
- A notice shows a pull request's or an issue's title, which is on GitHub. It never shows anything the page itself doesn't show.

### Merged, not released

Where a merge releases nothing by itself, the project's panel has "Not released" after "Merged today": for each such repository "orchard-app · since v1.4.2" with its count, opening to the merged pull requests, newest first, and one line with when that release was made. The project's node says "5 merged, not released" in plain ink.

It is not amber and it is not in "For you": nothing waits. It says what a release would carry on the day she wants one. A repository where a merge is the release has no such section. One that releases by hand and has no release yet says "orchard-app · no release yet", doesn't open, and adds nothing to the node. The hub's configuration says which kind a repository is and how its last release is found.

**The list is closed until pressed.** The drawing shows it open, to show what it opens to; on the page each repository is one key, "lantern-site · since v2.3.0" with its count, and a press opens the rows. Nothing in it waits, and it can be long. A row names the number alone, "Bram · #10 · merged 2 h ago", under the key that names the repository. A release with nothing merged since shows its key with 0, which doesn't open, and its line of when it was made. Past the fifty merged last, the count says "50+ merged" and the list ends with "Only the latest 50 merged are listed." The section's count is the sum of its repositories', and there is no section when no repository has a release.

### What each of the five reads

| Thing | From GitHub | From the hub's configuration |
| --- | --- | --- |
| The merge run | A pull request's base, description, size, checks and the date it left draft | Which repositories' titles choose a release, and the words that do |
| Decisions | Which open issues are blocked by which | Nothing new |
| A closed reader | The reader's lines on a draft | `readers` for each agent of the roster |
| The notice | Nothing new | Nothing: on or off is kept in the browser, with the view's options |
| Not released | The last release and what merged since | Which repositories release by hand, and how a release is marked |

## A session stopped on her, and the plan's limits

For issue #62, the second part of what the owner decided on 2026-12-03. Drawn in `look/renders/stopped-night.png` and `stopped-daylight.png`. Both things come from Claude Code only through a setting on the machine, which is the owner's to type; the page says what it shows without it. **The owner said yes to both settings on 2026-12-23,** as the issue recommends them: the hook for the permission notice only, and the status line once a test shows that the desktop app runs one.

### Stopped on you

A session is stopped on the owner in two cases, and the hub says which:

| Case | How the hub knows | Needs the setting |
| --- | --- | --- |
| **A permission:** the session asked to use a tool and waits for yes or no | A hook on Claude Code's own notice that a permission is waiting | Yes |
| **A question:** the session asked her something and waits for the answer | The session's record, which the hub already follows: the tool that asks has no answer yet | No |

**Finished and idle is not "stopped".** An agent that ended its turn and waits is "Idle", as today. Most idle agents wait for another agent, not for her, so Claude Code's notice for an idle session is not used and nothing turns amber for it.

- **On the node:** the amber block, "Stopped on you · 4 min", first in its line of words. The line above says "Wants to run Bash" or "Asked with AskUserQuestion". The node keeps its pull requests' colour, and its state stays what Claude Code reports.
- **In "For you":** a kind of its own, "Stopped on you", first, before "To merge". An agent is doing nothing until she answers. The longest wait first. A row says "Tomas wants to run Bash", then "Orchard · a permission · 4 min", then "Answer in Tomas's session". It has no arrow: there is nothing on GitHub. An agent of no project says "Across every project" where another says its project, in the row and in its facts, as the canvas names that group.
- **In the agent's panel,** under "Now": the block, the tool's name, when it was asked, and, for a command, the agent's own one-line description of it under "Tomas says of the command", as the owner allowed for the panel. Then where to answer. Lower in the panel, under "This turn", the call the stop is on says "no answer for 14 min", not "running 14 min": one call has one word. Any other open call still runs.
- **A notice at once,** which is to say with the next look at the sessions, every few seconds, and not at the next reading of GitHub: "Fremen: Tomas is stopped on you", "A permission, to run Bash". Once for each stop: a second question from the same agent is a new stop.
- **It clears when the conversation moves again:** an answer, yes or no, or a new message from her. A message from another agent that waits in the session's queue doesn't clear it: the session still waits for her. A session that closes stops counting.
- **A plan waiting to be approved is the same case as a question,** from the same record: "Tomas has a plan to approve", and in the notice "A plan to approve". The plan's text never leaves the server. Any other tool whose only job is to wait for the owner is added by name, one at a time.

**What the hub keeps from the hook:** that it is a permission, which session, and when. **Never:** the notice's sentence, the command, a question's words, or what a tool was given. A notice from a session outside the hub's folders is dropped.

**Without the hook** the page still shows a question, and says nothing about permissions: a session waiting on one looks like one running a long tool, as today. The list of sources says "Permissions: not told. The hook isn't set."

### The plan's limits

Every agent draws on one account, so a limit reached stops all of them at once. Claude Code hands the figures to the status line's program and to nothing else.

- **In the bar,** before today's spending: "5 h", ten cells, "62%", "again 14:10"; then "Week", ten cells, "31%". The figures are a key that opens "Plan limits" in the panel: both limits with when each starts again, how old the figures are and which session they came from, and "One account: every agent here draws on the same limits."
- **Plain until a limit is reached.** Near a limit the figure says so and nothing is wrong yet. At a limit: the triangle and the trouble colour, "The 5-hour limit is reached. Every agent is stopped until 14:10.", and one notice.
- **How old.** An idle session shows them too (the owner, 2026-12-23: "idle should show status as well"): the last figures it was given, with their age. Past ten minutes the bar says "read 25 min ago" after them. The status line can run again on a timer while a session is idle, but nothing read so far says that it then gets new figures. So the age counts from the last time the figures came with an answer, and a run of the timer doesn't start it again. The build tests this.
- **Without the status line,** or before any open session has had its first answer, the bar says "Plan limits not read" and shows no figure. The hub can't know the size of the plan, so it guesses none.

## The hub acts

For issue #63, the third part of what the owner decided on 2026-12-03: a merge key, a reply to an agent, pause and go on, and starting an agent. It replaces "read-only". Drawn in `look/renders/acts-night.png` and `acts-daylight.png`.

**What the acts do is the owner's decision:** pause by a message (2026-12-03: "the message way"), and the issue's other seven questions as recommended (2026-12-23: "for all 7 questions, I agree with the recommendations"). The sheet, the look of a key and the words are design, and the decisions log marks which is which. It needed the hub to have a sign-in of its own first, which it has since #86.

### What every act has in common

1. **It is told first.** A press opens a sheet over the panel with one sentence that says what will happen, and nothing has happened yet.
2. **The way out comes first.** The sheet has "Not now" and then the act, and it opens with the keyboard on "Not now". A sheet with a field to fill in opens in the field instead. Escape and a press outside leave it.
3. **One press does one thing.** Nothing acts by itself, on a timer, or for several things at once, with one exception that says its number: "Pause all".
4. **The page says what happened,** in words that stay until the next thing she does: done, or refused and why.
5. **A key that acts looks different from a key that shows:** a double frame and a small mark before its word. No colour tells them apart, in either light.

### The merge key

- **Where:** in a pull request's facts, and in the merge run on each row that can be merged now. A row that comes after another gets its key when the one under it has merged.
- **When it is there:** only when the pull request is out of draft, its checks passed at its last commit, it has no conflict, a reader's line names that same commit, and nothing it needs is open. Otherwise there is no key and one sentence says what is missing: "Can't be merged from here: it changed since Ines read it." The hub has no way around this. GitHub's own page still has.
- **Its word is the method,** set for each repository in the hub's configuration: "Squash and merge" or "Merge".
- **The sheet:** "Squash and merge #41 into main. Its title cuts a minor release." and under it "It is public and can't be taken back." The first sentence follows the method, "Squash and merge #41 into main." or "Merge #41 into main." The second follows the title: "Its title cuts a patch release.", "a minor release", "a major release", or "Its title cuts no release." In a repository where a title cuts nothing, the second sentence is left out.
- **After:** "Merging #41…", then "Merged #41 into main at 10:44. It is under "Merged today"." If GitHub refuses, the row stays where it was and the page says "Failed to merge" (the owner's words, 2026-12-23), with GitHub's own sentence under it in the quieter ink: "GitHub says: "Pull Request is not mergeable"". When GitHub sends no sentence, nothing stands under it.
- **No key merges several.** One press, one merge.

### A reply

At the foot of an open agent's panel: "Send to Tomas", one field, and "Send". Under the field: "Arrives as a message from the hub, not as you typing in the session." It is the messaging between sessions on one machine, so the session sees it as a message from another program, and it can't answer a permission prompt.

- **After sending:** "Sent to Tomas at 10:42. The words are in Tomas's session; the hub keeps no copy." The hub never shows the text of a prompt, and this is one.
- **If it isn't taken:** "Could not be delivered: Tomas's session didn't take it. Nothing was sent." What she typed stays in the field.
- **A closed agent** has no field: "Kei is closed. Nothing can be sent, and there is nothing to pause."

### Pause, and go on

The hub asks; it doesn't hold. "Pause" sends the agent fixed words, "The owner paused you: finish the step you are on, start nothing new, and wait.", and "Go on" sends "The owner says: go on." Because those words are the hub's and not hers, the panel shows them.

- **The page never says "Paused".** It says what it knows: "Asked to pause at 10:42.", and then what the session did, "Idle since 10:43." or still working. The node carries "Asked to pause at 10:42" in plain words, with no colour, and its state stays what Claude Code reports.
- **"Pause all" in the bar** asks every open agent, after a sheet that says how many: "Ask 6 agents to pause? Each finishes the step it is on." Then the bar says "Asked 6 to pause 10:42 · 4 idle · 2 still working" and has "Go on, all". An agent paused by itself keeps its own "Go on".
- A pause is not kept across a restart of the hub as anything more than those words: nothing is enforced.

### Starting an agent

Drawn last and built last. On a closed agent's panel, "Start Kei", then a sheet: "Start Kei in lantern-site, in the background, with this first message.", with one field for that message. The sheet opens with the keyboard in the field, and "Start" stays off until the field has words. Only an agent of the roster that is closed, in its own folder.

### What the hub does not do

It doesn't answer a permission prompt: it shows that a session is stopped, and she answers in the session. It doesn't merge what the rules above leave out. It doesn't keep or show what she sent.

## The hub on a phone

For issue #64, the fourth part of what the owner decided on 2026-12-03. Drawn at 390 wide in `look/renders/phone-night.png` and `phone-daylight.png`.

**The owner answered the issue's questions on 2026-12-23.** The phone reaches the hub over **the home network**, where the issue had recommended a private network between her devices. For this one feature the hub may listen beyond the computer ("Yes, allow it"), on three conditions:

1. It is off until she turns it on.
2. Another device on the network sees the pairing page and nothing else, without the code the computer shows.
3. The connection is encrypted, and the feature isn't released without that.

Pairing, what a paired phone may do and what it shows of a conversation are as the issue recommended. What the phone opens on, touch, the tree and the words are design.

**Not settled, and drawn as room and no more:** how the connection is encrypted, one step the phone may need once to trust the hub, and the form of the address. The address in the drawing is one of those set aside for examples. Until the feature is built, the hub listens on the computer only.

### Turning it on

On the computer, under "View", then "Phones": "Phones on the home network", off or on. The key "Phones" stands last in that menu, after "Notices", and "Reset view" leaves it as it is.

- **"On" is told first,** like an act: "Let phones on the home network reach this hub?" and "Any device on that network can then open the pairing page. It sees nothing else without a code from this screen."
- **"Off" asks nothing** and works at once, for every phone. The hub still knows its phones, and they work again when it is on. "Forget" is what ends one.
- **While it is on the bar says "Phones on",** so that it is never on without her seeing it. While it is off the bar says nothing of it.
- **It is off each time the hub starts.** She agreed to "off until she turns it on", and a computer started on another network would open the pairing page there. Whether the hub can tell that the computer has changed networks while it runs isn't known; if it can, it goes off then too.
- **If it can't be turned on** it stays off and says why: "Couldn't turn it on: this computer isn't on a network. It is still off."

### What it opens on, and why

On a phone she comes to do one thing: see what waits and clear it. A tree of twelve nodes doesn't fit a phone. So the phone opens on "For you", the same list in the same order as on the computer, and the tree is behind a key, "Tree".

- **The bar is two rows.** First the name, "Needs you 10", which opens the list, and "Tree". Then the day's figure and how long ago the phone heard from the hub.
- **A row is one thing to press.** It opens its facts as the whole screen. The small mark that opens GitHub from a row on the computer isn't on the phone: "Open on GitHub" is a key in the facts.
- **A panel is the whole screen, with one way back** to where she came from: "‹ For you" or "‹ Tree". It is the same panel in the same order, as one column that scrolls. Nothing is left out for the phone, and nothing is added.
- **An act, if the phone may act,** is the computer's: the same key, the same sheet with "Not now" first, the same words after. The sheet stands at the foot of the screen, over the page.

### Touch

- Every key is at least 44 by 44, and a row is at least 44 tall.
- Nothing depends on hovering. What the computer says in a hint when the mouse rests on something, the phone says in words on the screen or doesn't need.
- A long title wraps and is never cut.
- Words in a field are 16 pixels: under that, a phone's browser zooms the page when the field takes the keyboard.

### The tree

It opens at full size on the first agent that needs her, in compact nodes, whatever the view options on the computer say. One finger moves it, two zoom, and a press on a node opens its panel as the whole screen. "Fit" shows all of it, too small to read, to choose where to go. The readout says how many of the nodes are on the screen.

### Pairing

A phone proves it is hers with a code that the computer shows. The panel "Phones" says it as steps: open this address on the phone; the one step that may be needed, a dashed, empty place until it is settled; type a code on it.

- **On the computer,** "Show a code" shows six figures, on that screen only, once, for 5 minutes. Five wrong tries end the code.
- **The computer says what became of the code:** "Paired "A phone, in Safari" at 10:42.", or "Five wrong tries ended that code. If they weren't yours, another device on the network made them." On a home network the tries can be someone else's.
- **On the phone,** before pairing, the page shows nothing of the hub: no name of an agent, no count, no figure. It has one field, "Code", and "Pair".
- **A wrong code:** "That isn't the code on the computer. 4 tries left before this code stops working."
- **A code that ran out:** "That code ran out. The computer shows a new one, under "View", then "Phones"."
- **Paired:** "Paired for 30 days, until 2 January. The computer lists this phone and can forget it."
- **The 30 days count from the pairing,** not from the last use as they do for a browser on the computer: a phone is carried about and can be lost. The six figures, the 5 minutes, the five tries and the 30 days are the designer's numbers.
- **The computer lists the phones it knows,** each by what its browser says it is, the day it was paired, when it was last here and until when it is remembered, each with its own "Forget". Forgetting is told first, like any act: "Forget "A phone, in Safari"? It has to be paired again with a new code."

### What a paired phone may do

It reads everything the computer's page shows, a conversation between agents included, since it is the same owner. It acts as the computer's page does, each act told first; until the page on the computer acts, the phone only reads. It never answers a permission prompt and never shows the text of a prompt.

### Fresh, and coming back to the page

The owner's word is "page fresh all the time" (2026-12-23). While it is open and in front, the page follows the hub as it does on the computer. A phone's browser is expected to stop a page that is behind another app; that is general knowledge and has not been tried on her phone. So:

- **The moment it is back in front, the page reads again.** Nothing has to be pressed.
- **Until the answer comes,** the list it had stays where it was, dimmed and without counts, and nothing in it can be pressed: a merge is never pressed on an old page. It doesn't cover a pull request that moved since the hub last read GitHub. For that, the merge names the commit that was read, and GitHub refuses if there is a newer one. The bar says "From 10:17 · reading again".
- **With no answer after 5 seconds,** the next screen.

### When the hub can't be reached

"Can't reach the hub. The computer may be off or asleep, phones may be turned off on it, or this phone isn't on the home network. Last heard at 10:42." and a key, "Try again". The list is taken away, not left as it was, and so is the count in the bar: a number the phone can't check isn't shown as if it were live. The page tries again by itself while it is open, and the bar says so.

A phone the computer forgot is told: "This phone is no longer paired. Pair it again with a code from the computer."

The phone keeps that it is paired, and until when. No list, no title and no conversation stays on it after the page closes.

## The panel

Clicking a node opens a panel at the right. The canvas stays behind it and still moves.

### An agent

In this order:

1. State and since when, with "Open session" and "Copy its name".
2. **Pull requests.** A line of counts, the same words as on the node. Then the lists, each with a heading and a count, in this order: **For you**, **In trouble**, **Other open**, **Merged today**. A list with nothing in it is left out. With few pull requests, "For you" and "Other open" are one box, hers first.
3. Activity: tool names and times only.
4. Messages with other agents.
5. Spending.
6. Sessions: how many are open, what it has claimed, permissions, helpers as counts.

**A row** is the title, then one line: the number and where it stands. A row for her starts with the diamond and is heavier, and the count above the lists says "for you" in solid amber. Trouble is a third line in red. Pressing the row opens the pull request's facts in the panel. The arrow at the row's right opens it on GitHub directly.

**Seventeen pull requests** are seventeen rows in one scrolling panel and one node on the canvas, as in `agent-many-pull-requests.png`. The heading and the line of counts come before the lists, so the sum is seen first.

### Everything pending, by kind

For issue #40. The owner, after using the first version: "when I click on the agent, or on the project, I should be able to see all the pending PRs/Issues assigned to that agent, or on the project, devided by category (PR, Issue,etc). I shouldn't have to just rely on the 'Needs You' button." It is drawn in `look/renders/panels-night.png` and `panels-daylight.png`, and it replaces the lists of "An agent" and the first two of "A group" above.

**The kinds, in this order:** Pull requests, Issues, Merged today. A kind with nothing in it is left out. Then what was there before: activity, messages, spending and sessions for an agent; spending by agent for a group.

**Each kind starts the same way:** its heading with how many are open, then one line of counts in words, most pressing first: `3 for you · 2 blocked · 4 in progress · 54 not started`.

**Inside a kind the order never changes:**

| Kind | Order | Which one an item is in |
| --- | --- | --- |
| Pull requests | For you, In trouble, Other open | As "What the node says in words" has it |
| Issues | For you, Blocked, In progress, Not started | The first that fits: the owner's label; an open "blocked by"; assigned on GitHub or naming an agent; none of these |

**How much is open at once:**

- Up to five rows, a kind is one list in that order, and each row says its own state.
- With more, it is split under a heading for each state, with its count.
- A state with more than seven rows is closed to its heading and count, and opens in place.
- "For you", "In trouble" and "Blocked" are never closed. They are what she came to see.
- Once a kind is split, "Not started" is always closed. In a kind of five rows or fewer its rows stand in the one list like the others. Opened, it is one closed heading for each milestone, the oldest issue first inside each. A project with a hundred issues nobody started is one line: "Not started 100".

**Whose it is.** The owner decided it on 2026-12-02, on #40: issues show at the project, and at an agent only when the issue says so explicitly, with `Agent: <name>` at its beginning, as a pull request does. Nothing is inferred, not from a pull request that closes the issue and not from a comment. So an agent's Issues are the issues whose description starts with that agent's line, and an assigned issue without the line is the project's. In a project's panel every row says whose it is: a pull request's facts start with its agent, or "No author named"; an issue in progress says its agent, or "No agent named". In an agent's panel no row says it. A project's panel lists every open pull request of its repositories, whoever wrote it.

**"Decisions and things only you can do" is no longer a section.** They are issues, so they are the "For you" of Issues, first in their kind, each with the solid amber block, its kind ("A decision", "Only you can do") and its `Recommendation:` line. "Needs you" in the bar still walks them in its own order.

**An issue's row** is a pull request's row: the title, then one line with its number, its state and how long ago it was opened. A blocked issue has a third line, "Blocked by orchard-app#60", in plain ink. It is not red: red is a pull request in trouble, and a blocked issue is waiting, not broken.

**An issue's facts,** opened from its row: the title as a sentence, then what is recorded, each line with where it comes from under it.

| Fact | Says | And under it |
| --- | --- | --- |
| State | "In progress, and blocked". For an issue that waits for the owner, the first that fits, as in the lists: "Waits for you: a decision" or "Waits for you: only you can do" | "Assigned on GitHub. One open issue blocks it." For the owner's: "It has your label." |
| Held by | The agent, or "No agent named" | "Its description starts with 'Agent: Tomas'.", or "Its description doesn't start with an 'Agent:' line." Nothing else gives an issue to an agent |
| Assigned | "Yes" or "No" | "On GitHub." It says that somebody took it, not who |
| Blocked by | Each issue and whether it is open | Its title, and "Waits for you" when it is the owner's |
| Holds up | The issues it blocks, or "Nothing" | |
| Milestone, Labels, Opened | As GitHub has them | |

Then "Open on GitHub", and one sentence on why it is, or is not, for her: "It is not for you. What blocks it is: orchard-app#60 waits for you."

**The node on the canvas does not change.** Its colour and its line of words are its pull requests, as before. An agent's issues are in its panel.

### More about an agent

For issue #45. The owner, after using the first version: "when you click on the agents, the side panel should also show more details about the agents, their last or current activities and if there are any relevant conversation topics I should know about". It is drawn in `look/renders/agent-night.png` and `agent-daylight.png`: a working agent and an idle one.

**The owner answered both of #45's questions on 2026-12-02.** The panel may show the agent's own words, one line each. And "worth knowing" is picked by plain rules said on the page, never by a model.

**An agent's panel, top to bottom:** the head; about the agent; Now; Worth knowing; Pull requests, Issues and Merged today; Activity; Messages; Spending; Sessions. First who this is and what it is doing now, then what was said that she should hear, then what is pending, then the record.

**About the agent** has no heading. Three lines: "Working in" with the folder, from the workspace folder down and never a full path, and the branch, and under them the issue the branch names when the hub knows it; "Model" as recorded, with its effort; "Sessions" with how many are open and since when.

**Now.** A working agent: "Running Bash for 2 min.", then "This turn · since 19:02 · 31 tool calls · mostly Bash and Edit". An idle one: who it last wrote to, then "The last turn · ended 19:38 · ran 12 min · 14 tool calls". A closed one has no "Now".

**The agent's own words:** the first line of its last reply above everything in "Now", and its own description beside a tool call. One line each, cut at 140 characters, in quotation marks under a label that says whose words they are, so nobody takes them for the hub's. In the panel only: never on the canvas, and never a prompt, a command, a file or what a tool returned.

**Worth knowing** must not become a second "Needs you":

- It is never amber and has no diamond. Nothing in it is hers to do. Each row has a plain tag that says why it is there. Two are facts: "Could not be delivered", in red as that already is, and "Nothing back for 5 h". Two are what a message itself says, which the hub doesn't check, and their words begin "Says" for that reason: "Says a decision waits" and "Says it waits for you".
- **A row is a conversation, not a message:** one row for each other agent, with the newest message a rule picked, its first line, and "and 3 more in this conversation" when the rules picked more. An agent talks to a handful of others, so the list is short by its shape. A row carries the tag of every rule that picked something in that conversation, in this order: "Could not be delivered", "Says a decision waits", "Says it waits for you", "Nothing back for 5 h". "With Ines" is the row's title and what a person presses, so it is set like a title, with the time after it in the mono.
- The newest seven rows are open. The rest are behind a closed "Earlier" key.
- The two "Says" rules read a message's first sentence only. A wider rule, any message that names the owner, was tried and dropped: measured on a working machine it picked most messages, and a tag on every row says nothing.
- It has no count outside the panel: nothing in the bar, nothing on a node.
- A row opens the conversation, to read. It does not open GitHub.
- The rule stands under the heading in one quiet sentence: "Conversations from the last two days where a message could not be delivered, got nothing back in four hours, or says in its first sentence that a decision or something else waits for you. Picked by these rules, not by reading them."
- It keeps the last two days, the newest first, and a conversation picked for "nothing back" leaves when an answer comes.
- What is hers to do reaches "Needs you" by its own source, a label or a pull request's state, never because a message mentions it.
- With nothing picked, the section is left out.

**Activity** is the day: the strip and its words, the count for the last hour, then the tool calls by turn. "This turn 31" shows its last four; "Earlier in this turn 27" and "The turn before 58" are closed and open in place.

**Sessions** has a row for each: its state, when it started, its model and effort, its folder and branch.

**How fresh the issues are.** The hub reads issues less often than pull requests, because they cost more of GitHub's limit. When the issues are the older reading, a quiet line under the "Issues" heading says so: "Issues read 7 min ago".

### Where a pull request stands

One line under its title, from what GitHub records. The reader is named.

| It says | When |
| --- | --- |
| Draft · no read yet | A draft with no reader's line |
| Draft · changes asked by Odile | A draft whose last reader's line is `Read: changes asked.` |
| Draft · read by Ines at 3f2a91c | A draft whose last reader's line is `Read: can leave draft.`, not yet taken out of draft |
| Out of draft · read by Ines at 3f2a91c | Out of draft, with `Read: can leave draft.` |
| Out of draft · no Read line | Out of draft, with no reader's line |
| … · changed since | The pull request has moved past the commit that was read |

Trouble is a line of its own under that, and only when there is some: "Checks failed 2 h ago", "Conflicts".

Two cases the first build found:

- **Conflicts not known yet.** GitHub takes a while to work a conflict out, often right after a merge. Until it has, the pull request's facts say "Conflicts not known yet" in plain ink. It is not in trouble, and it is not for the owner.
- **Several readers.** A screen is read by a coder and by a designer. The latest line of each reader is kept. While any of them asks for changes, the line names that reader, "changes asked by Odile", even when another said later that it can leave draft, and the pull request is not for the owner.

### One pull request

Opened from a row. "‹ Tomas" goes back to the agent's panel. Then "Open on GitHub", and the facts as a list, each with where it comes from: the agent and the line that names it, draft, read, head commit, checks and their age, conflicts, what it closes. A sentence at the foot says why it is, or is not, for her.

### A group

A project's node says, in words, what of the project belongs to no agent: "1 decision for you", "1 thing only you can do", "1 pull request with no author named". Its panel holds them:

1. **Decisions asked of you,** and **Things only you can do.** A row opens the decision in the panel, with "‹ Orchard" to go back.
2. **Pull requests with no author named.** The agent is the name on the description's first line, `Agent: <name>`. Without that line, the pull request belongs to its repository's project and is listed here, under "no author named". With a name the roster does not have, it is listed under "no author in the roster".
3. Spending today, by agent.

A group's node has no colour of its own. The solid amber "for you" carries what is hers; a project's pull requests are summed on its agents.

### A decision

The issue's own `Recommendation:` line, or "No recommendation line"; what it holds up, from "blocked by" links; "Open the issue on GitHub".

### Activity and helpers

**Activity** is tool names and times only: the last few calls, how long a running one has run, and a count for the last hour. Never what a tool was given or what it returned. A check on a pull request that is still running is said in that pull request's facts, not on the node.

**Helpers** are a count: how many are running and how many finished today. A helper's task is words the agent passed to a tool, so it is not shown.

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
- **Open.** A session whose recorded status is neither busy nor idle.

**"Closed · 6 days."** How long an agent has been closed is the time of the last record in its latest session. Until the activity issue reads it, the node says "Closed" alone.

A long tool call is not quiet. The node says "Running Bash for 2 min."

An idle agent's line says who it last wrote to: "Last wrote to Odile at 16:10. Nothing back since." The page does not say what an agent is waiting for, because nothing records that.

## Merged today

The bar has a count, "Merged today 8", that opens a short list: each pull request's title, its number, its agent and how long ago. Today starts at midnight where the hub runs. It is the same count that turns agents green.

## Spending without a bill

1. **One figure where you look, detail where you ask.** A node carries one quiet line: "Today est. $9.80 · 3.1M tokens". An agent's is its own, the planner's too; a group's adds up its agents. The bar carries everyone's total for today, and it is said nowhere else. Nothing more about money is on the canvas.
2. **A shape, not a table.** In an agent's panel: today's figure, seven small bars for the week, and one sentence with the week's total. In a project's panel: one bar per agent. No rows of line items, no per-model breakdown, no running counter.
3. **It says what it is.** Every figure in money starts with "est.", on a node, in the bar and in a panel. Tokens are counted; money is worked out from them. Under the figures in a panel: "An estimate: tokens counted in the transcripts this hub has followed, at list prices of 2026-12-02. A plan with a flat fee is not billed this way." With no prices in the configuration, the page shows tokens only.

The drawing and its pictures were made before this was built, so they show the planner's node with everyone's total and the figures without "est.". The build is right, and the next drawing follows it.

Spending never takes a colour. A limit that warns is a later decision.

## A conversation, without leaving the page

- The agent's panel lists who it has exchanged messages with, each as the first line of the last message.
- Opening one replaces the panel's content with the conversation: the two names, the messages in order with their times, the other agent's on the left.
- "‹ Tomas" at the top goes back to the agent. Escape does the same, and a second Escape closes the panel. The browser's back button follows the same steps.
- The canvas does not move while a conversation is open.
- Under it: "These are messages one agent sent another. Nothing a person typed to an agent appears here or anywhere else."

## How a time is said

For issue #82, from the reads of #75, #81 and #85. The page says how long in its clock words: "40 s", "12 min", "4 h", "24 h", then "2 days".

- **On a row of any list, without minutes once it passes an hour:** "1 h", never "1 h 12 min". A row is read at a glance, and the minutes only take room. This holds for the rows of "For you", of pull requests and their checks, of issues, of "Merged today" in a panel and from the bar, of "Not released", of tool calls, of messages, of "Worth knowing", of an agent's sessions, and of the drafts in a closed reader's facts.
- **On a node, the same,** and for a stronger reason: past an hour the minutes pushed other words out. "Working · 1 h 34 min" cut the agent's role, and "Running Bash for 1 h 14 min" cut the tool's name to one letter. So the state says "Working · 1 h", the line says "Running Bash for 1 h" or "Last tool: Edit, 1 h ago", and the amber block says "Stopped on you · 1 h". The panel's head and the sentence under "Now" repeat the node's words and say them the same way. The one word a node may still cut is a tool's long name.
- **In full where the time is the fact itself:** the facts of a pull request and of an issue ("Passed 5 h 13 min ago"), "Closed for" and "Stopped on you for" in a facts panel, a finished turn's "ran 1 h 32 min", when a limit starts again, how fresh each source is, "Last update", and "Since you were last here".

A build is read for this with the page's clock moved on past an hour, since a demo's times are mostly minutes.

## How fresh it is

The bar ends with the hub's state, "Connected to the hub. Last update 2 s ago", which is a key: it opens each source with its age, the configuration, the sessions, GitHub, the issues and the activity. Their words are too long for the bar itself. A source that went wrong also stands at the canvas's top left, in red, until it answers again.

**An issue that loses the owner's label stays in its project,** in the state its other facts give it. The owner's issues are read more often than the rest, and in that reading a label taken off looks like an issue closed; it must not be the one kind that disappears and comes back.

When GitHub stops answering, the bar says so in red with the time, and a strip under the bar says: "Each agent's pull requests and colour are shown as they were then. Sessions are still live." The nodes keep their last known colour. Nothing is hidden.

## A page with nothing to show

Started with no folder listed, the hub does not start: it says in the terminal what to add and where. So the page of `first-run.png` cannot appear as drawn. The nearest state is a hub with a folder and nothing open: the planner and the agents are folded lines under their groups, and "Needs you 0" is a plain key.

## Signed out

For issue #93, from the read of #88. Since the sign-in (#86) a browser that hasn't signed in gets one page, and nothing of the hub is on it: no bar, no key, no count and no name of an agent or a project.

- **What it holds,** centred on the glass: the wordmark; 16 points under it, "Run ./fremen.sh open on the computer that runs the hub." in the ink; and under that, in the second ink, "It opens this page signed in. That opening works once, within a minute."
- **The command is set as typed,** in the mono face, on one line that never breaks. It is the one thing on the page to act on.
- **The sentences keep `measure`,** 360 points, and 16 points from each side of a narrow window. `measure` is a token of its own: the page borrowed the side panel's width, and the panel's width is the panel's to change.
- **No line holds one word alone.** The first sentence's lines are balanced. In the quieter line each sentence starts a line, so from 360 points wide it is two lines of one sentence each. As first built, "minute." stood alone on every screen from 390 points wide, and "hub." at 360.
- **It says nothing about what went wrong.** When the command opens no page (#91), the terminal says what to do next, since that is where the person is looking. The page cannot know, and a third sentence would make the first two slower to read.
- **Both lights.** The page takes the light the hub's switch last chose in this browser, and the computer's when none was chosen. It has no switch of its own, since it has no bar.

## Sizes and themes

- **Wide screen:** the tree at 100% with the panel beside it.
- **Laptop:** the tree at 80%, and the panel over the right side of the canvas.
- **A narrow window:** when the bar doesn't fit it takes a second row, the hub's name and the keys first, then the day's total and the hub's state at the left. Nothing in it is ever cut and the page never scrolls sideways. Where a list would be cut hanging from its key, it starts at the bar's left edge.
- **Night and daylight** are one design in two lights. It follows the computer and has a switch.
- **Type, colour and movement** are the look's: see "The look: Esper". Until the look is built, the page uses the system's own face, ink and paper, and a slow pulse on a working dot.
- **Colour, whatever the look:** blue for working; red, amber and green for where an agent's pull requests stand, always with a mark and words; solid amber for what is the owner's turn.

## Which screen each issue builds from

| Issue | Builds from |
| --- | --- |
| #1 skeleton | The bar, the empty canvas with its controls, `first-run.png`, and the freshness line |
| #2 sessions | "The tree" and "States": `canvas-wide-dark.png`, `canvas-laptop-light.png` |
| #3 pull requests, and #18 | "The colour of an agent", "What the node says in words" and "The panel": `agent-panel.png`, `agent-many-pull-requests.png`, `pull-request.png`, `project-panel.png`, `merged-today.png` |
| #4 needs you | "What needs the owner": the bar's count and its walk, `decision.png`, `only-what-needs-you.png` |
| #5 activity | The strip of the day on a node, the activity and messages in `agent-panel.png`, `conversation.png` |
| #6 cost | The spending line on nodes, `project-panel.png`, and "Spending without a bill" |
| #61 what waits for her | "What waits for her, in the order to do it": `look/renders/run-night.png`, `run-daylight.png`, and the part `Run` |
| #62 stopped on her, and limits | "A session stopped on her, and the plan's limits": `look/renders/stopped-night.png`, `stopped-daylight.png`, and the parts `Stopped` and `Meter` |
| #63 the hub acts | "The hub acts": `look/renders/acts-night.png`, `acts-daylight.png`, and the parts `Acts`, `ActKey` and `Sheet` |
| #64 the hub on a phone | "The hub on a phone": `look/renders/phone-night.png`, `phone-daylight.png`, and the part `Phone` |

## Open

- **Hooks.** Until they are decided, "Stopped on a prompt" stays an empty place.
- **"Open session".** Whether a page in the browser can open a session in the desktop app has not been tried. "Copy its name" is drawn beside it for that reason.
- **A long column.** A group with many agents is a tall column. Nothing folds an open agent today. If a project grows past what a screen holds at 80%, the first thing to try is folding idle agents with no pull requests to one line, as closed ones are.
