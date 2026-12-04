# Decisions

Who decided what about the look, newest last. **Owner** is the owner's own word. **Design** is the designer's, open to her correction. **Proposed** waits for her.

| No. | Date | Decision | By |
| --- | --- | --- | --- |
| L01 | 2026-12-02 | The hub gets a look of its own: cyberpunk, "a blade runner/old timey idea of technology", centred on those archetypes, with a sense of uniqueness. It is something to maintain and keep adding to. | Owner |
| L02 | 2026-12-02 | The variant is Esper: blue-black glass, ice-white ink, no colour beyond the four status colours. Chosen from three drawn variants (Esper, Neon, Nostromo). | Owner |
| L03 | 2026-12-02 | Scan lines are on. | Owner |
| L04 | 2026-12-02 | Two lights: night and daylight. | Owner |
| L05 | 2026-12-02 | The look changes the surface only. The tree, the words, what a colour means and what is never shown stay as the brief has them. | Design |
| L06 | 2026-12-02 | The four status colours keep the values measured for the brief. The grounds, the inks and the edges are new. | Design |
| L07 | 2026-12-02 | Texture lies over the canvas only, never over the panel, and never moves. One switch turns it off. | Design |
| L08 | 2026-12-02 | Two things move, and both mean "in a turn now": the lamp and the dashes on the trace. Neither moves under "reduce motion". No flicker, no glitch, no typing effect. | Design |
| L09 | 2026-12-02 | Trouble is a shape as well as a red: a hazard band across the top of the node. | Design |
| L10 | 2026-12-02 | Three faces: Michroma for names, Chakra Petch for sentences, IBM Plex Mono for figures. Their files ship in the repository, because the hub asks the network for nothing but GitHub. | Design |
| L11 | 2026-12-02 | The "for you" block is framed in `pend`, so its edge holds 3 to 1 in daylight, where the fill alone does not. | Design |
| L12 | 2026-12-02 | Daylight's grounds are paler than in the first study, and the idle grey and the edge colour are stronger, because the first values fell under the floors when measured. | Design |
| L13 | 2026-12-02 | The readout at the foot of the canvas says the real zoom and position, in the form `ZM 100 · NS +0000 · EW +0000`. | Design |
| L14 | 2026-12-02 | View options: direction (down, right), a node full or compact, scan lines, light. Kept in the browser, with "Reset view". Meaning is never an option. From the owner's idea that the tree be "more customizable, like direction for the tree and stuff like that". | Proposed |
| L15 | 2026-12-02 | A type step between a sentence and a panel's title: `item-title`, 15px on 21px at weight 600 in the text face, for the title of one thing opened in the panel (a pull request's facts, a decision). Asked for by the coder, who found no token for it. | Design |
| L16 | 2026-12-02 | A selected fold gets the frame in ink, 8px outside, as a selected node does, and no brackets, as a closed node has none. | Design |
| L17 | 2026-12-02 | A click on an agent or a project shows everything pending on it, divided by kind, so that "Needs you" isn't the only way to it: "when I click on the agent, or on the project, I should be able to see all the pending PRs/Issues assigned to that agent, or on the project, devided by category (PR, Issue,etc)." | Owner |
| L18 | 2026-12-02 | The kinds are Pull requests, Issues, Merged today, in that order, each with its count and a line of counts in words. Inside: For you, In trouble, Other open; and For you, Blocked, In progress, Not started. | Design |
| L19 | 2026-12-02 | Up to five rows a kind is one list. With more it is split by state. A state with more than seven rows is closed to a count that opens, "Not started" always, and "For you", "In trouble" and "Blocked" never. An opened "Not started" is one closed heading for each milestone. | Design |
| L20 | 2026-12-02 | "Decisions and things only you can do" stops being a section: they are the "For you" of Issues. | Design |
| L21 | 2026-12-02 | A blocked issue is not red. Red stays a pull request in trouble. | Design |
| L22 | 2026-12-02 | An issue's facts say where each worked-out fact comes from, and "Held by" names its source or says "Agent not named". | Design |
| L23 | 2026-12-02 | The node on the canvas doesn't change for issues: its colour and words are its pull requests. | Design |
| L24 | 2026-12-02 | An agent's panel says more about the agent: "more details about the agents, their last or current activities and if there are any relevant conversation topics I should know about". | Owner |
| L25 | 2026-12-02 | The order of an agent's panel: the head; about (working in, model, sessions); Now; Worth knowing; Pull requests, Issues, Merged today; Activity; Messages; Spending; Sessions. | Design |
| L26 | 2026-12-02 | "Worth knowing" is never amber, has no count outside the panel, opens a conversation and not GitHub, says its rule under its heading, and keeps two days. It is not a second "Needs you". | Design |
| L27 | 2026-12-02 | The agent's own words, which the owner allowed on #45 that day, are one line each in quotation marks under a label that says whose they are, in the panel only. Cut at 140 characters. | Owner, drawn by Design |
| L28 | 2026-12-02 | "Worth knowing" is picked by plain rules said on the page, never by a model: names the owner, says a decision waits, could not be delivered, nothing back in four hours. | Owner |
| L29 | 2026-12-02 | Under "Issues", when the issues were read longer ago than the pull requests, a quiet line says so: "Issues read 7 min ago". The hub reads issues less often because they cost more of GitHub's limit. | Design |
| L30 | 2026-12-02 | Three things the build of the panels showed the brief had left unsaid or said twice: a kind of five rows or fewer is one list with its "Not started" rows in it; a blocker that is the owner's says "Waits for you"; and the facts of an issue that waits for the owner give its state as "Waits for you: a decision" or "only you can do". | Design |
| L31 | 2026-12-02 | The view options of L14 are confirmed, all four: direction, a node full or compact, scan lines, light. | Owner |
| L32 | 2026-12-02 | Whose an issue is, replacing what L22 said of "Held by": "at project level show issues, at agent level only PRs or issues if there are explicit 'Agent: <name>' at the begining." Nothing is inferred, not from a pull request that closes the issue and not from a comment. | Owner |
| L33 | 2026-12-02 | So "Held by" has two cases, the agent the first line names or "No agent named"; whether an issue is assigned on GitHub is a fact of its own; and "In progress" is an issue that is assigned or names an agent. | Design |
| L34 | 2026-12-02 | "Worth knowing" lists conversations, not messages: one row for each other agent, the newest picked message, every tag that applies, and how many more. The newest seven are open, the rest behind "Earlier". | Design |
| L35 | 2026-12-02 | Its rules, after the coder measured them: could not be delivered; nothing back in four hours; and, in a message's first sentence only, that a decision is waiting or that something waits for the owner. The wider rule of L28, any message that names the owner, is dropped: it picked most messages. | The planning session, from the coder's measurement |
| L36 | 2026-12-02 | The tag for the last rule is "Says it waits for you". "Says" marks what a message claims and the hub doesn't check, as in "Says a decision waits"; "Waits for you" alone is kept for what is the owner's by its label. | Design |
| L37 | 2026-12-03 | An issue that waits for the owner and names an agent is that agent's on the canvas too: the node's amber "for you" counts it, the colour stays the pull requests', it is counted once (not on its project's node), "Needs you" opens the agent's panel, and a closed agent with one keeps its node. From the code reader's question on the "Only what needs you" key; the planning session held the same view. | Design |
| L38 | 2026-12-03 | "Only what needs you" is not kept across a reload, since it hides agents; while on, its key is filled and a note says "Showing 3 of 7 agents.", the planner counted. | Design |
| L39 | 2026-12-03 | "Needs you" at zero is a plain key and opens to "Nothing needs you now." | Design |
| L40 | 2026-12-03 | In a narrow window the bar takes more rows and nothing in it is cut; a list that would be cut starts at the bar's left edge. The hub's state is a key that opens the sources. | Design, after the coder's measurements |
| L41 | 2026-12-03 | A session the roster doesn't know shows its folder from the workspace folder down, "apps/tools", and no full path reaches the page. | The coder, kept by Design |
| L42 | 2026-12-03 | The first-run page as first drawn cannot appear: the hub doesn't start without a workspace folder. The nearest state is a hub with nothing open. | Design |
| L43 | 2026-12-03 | A node the keyboard comes to ends 16 clear of what is drawn over the canvas, as of its edges: the notices, the zoom keys with the coordinates, and the map. One band at the top and one at the bottom; a node too tall for what is left has the whole canvas. | Design, from reading the keyboard pass |
| L44 | 2026-12-03 | The hub is to do more than show: ten things, "including the ones you listed that are not present currently like the reply, merge button and phone access". Drawn in four parts, the reading ones first. | Owner |
| L45 | 2026-12-03 | "Needs you" opens a list, "For you", in three kinds: to merge, to decide, only you can do. A row opens its facts, and "‹" "›" there go through the list. This replaces the walk and the order of issue #4. | Design |
| L46 | 2026-12-03 | The merge run: by repository, a stack from the bottom up, each row numbered, with its size, its wait, and one of "Can be merged", "After #N" or "Not yet: waits for #N". Where titles choose the release, the row says what it cuts. No new colour. | Design |
| L47 | 2026-12-03 | What a pull request needs first comes from its base branch or the fixed line `Needs first: #N.`; nothing else is inferred. | The planning session's line, kept by Design |
| L48 | 2026-12-03 | Decisions are ordered by how many open issues each holds up, then by age, and each row says both. | Design |
| L49 | 2026-12-03 | A closed reader is the owner's to open: one item for each reader, not for each draft, in "Only you can do" and on the reader's node. The roster says who reads whose work. | Design |
| L50 | 2026-12-03 | A notice on the desktop for what is newly hers: one for each reading, off until turned on under "View", never for "Worth knowing" or a falling count. The tab's title carries the count. | Design |
| L51 | 2026-12-03 | "Merged, not released" is plain ink on the project and never in "For you": nothing waits. | Design |
| L52 | 2026-12-03 | Opening a row of "For you" still moves the canvas to its agent's or project's node and rings it; a closed reader sorts by its oldest waiting draft; no notice while the page is in front; a repository with no release yet says so and lists nothing. Four cases the build issues raised. | Design |
| L53 | 2026-12-03 | "Stopped on you" has two cases: a permission, known through a hook, and a question, known from the session's record without one. Finished and idle is not "stopped" and is never amber. | Design |
| L54 | 2026-12-03 | "Stopped on you" is first in "For you" and on the node's words, raises its notice at once, and clears when the session's record moves. The hub keeps the kind, the session and the time from the hook, and never its sentence or the command. | Design |
| L55 | 2026-12-03 | The plan's limits are plain figures in the bar, each with ten cells and when it starts again; the trouble colour only at a limit; their age shown past ten minutes; and with no status line, "not read" and no figure, since the hub can't know the plan's size. | Design |
| L56 | 2026-12-03 | A plan waiting to be approved is "stopped on you", as a question is, from the same record. | Design |
| L57 | 2026-12-03 | Pause and go on, by a message: "the message way". The hub asks the agent to finish its step and wait; it doesn't hold it. | Owner |
| L58 | 2026-12-03 | So the page never says "Paused": it says when it asked and what the session did after. The fixed words the hub sends are shown, since they are the hub's. "Pause all" in the bar says how many it asks. | Design |
| L59 | 2026-12-03 | Every act is told first in a sheet whose way out comes first and has the keyboard; one press does one thing; the page says what happened in words that stay. A key that acts has a double frame and a mark, and no colour of its own. | Proposed |
| L60 | 2026-12-03 | The merge key is there only when a pull request is out of draft, passed its checks at its last commit, has no conflict, was read at that commit and needs nothing open; its word is the repository's method; no key merges several. | Proposed |
| L61 | 2026-12-03 | A reply travels as a message between sessions and says so; after sending, the hub keeps and shows no copy. The hub never answers a permission prompt. | Proposed |
| L62 | 2026-12-03 | Starting an agent is last: only a closed agent of the roster, in its own folder, in the background, with a first message. | Proposed |
| L63 | 2026-12-03 | A phone opens on "For you", not on the tree, which is behind a key. Its bar is two rows. | Proposed |
| L64 | 2026-12-03 | On a phone a panel is the whole screen with one way back, and is the same panel in the same order: nothing left out, nothing added. A row is one thing to press. | Proposed |
| L65 | 2026-12-03 | Touch: every key at least 44 by 44, nothing depends on hovering, a long title wraps, and words in a field are 16 pixels. | Proposed |
| L66 | 2026-12-03 | The tree on a phone opens at full size on the first agent that needs her, in compact nodes; "Fit" shows all of it. | Proposed |
| L67 | 2026-12-03 | A phone is paired by a code of six figures that the computer shows once, for 5 minutes, ended by five wrong tries. It is remembered 30 days. The computer lists the phones it knows, each with "Forget". Before pairing the phone's page shows nothing of the hub. | Proposed |
| L68 | 2026-12-03 | When the phone can't reach the hub it says so in one sentence with when it last heard, and takes the list and the count away. It keeps only that it is paired. | Proposed |
| L69 | 2026-12-03 | A paired phone reads what the computer's page shows and acts as it does, each act told first. It never answers a permission prompt. | Proposed |
| L70 | 2026-12-03 | In a list a row is one thing to press: the title is its key and the whole row its area, with the keyboard's frame round the row. Back from the facts lands on the row just left. Asked for on the read of #75. | Design |
| L71 | 2026-12-03 | A wait on a row is in the page's clock words without minutes past an hour: "4 h", "24 h", then "2 days". The drawing said "1 day"; the page was right. | Design |
| L72 | 2026-12-03 | "›" on the last item goes to the first. An item no longer hers stays open and says so. A first word that cuts nothing says "cuts no release". The coder's choices on #75, agreed. | Design |
| L73 | 2026-12-03 | A closed reader's frame is plain unless its own pull requests colour it; the amber block carries the wait. Corrects the drawing of L49, following the owner's rule for a node's colour. | Design |
| L74 | 2026-12-03 | "Reset view" leaves "Notices" as it is, and the menu's order says so: the four options, "Reset view", a line, "Notices". | Design |
| L75 | 2026-12-03 | A browser question closed without an answer has its own sentence, not the refusal's. No second notice for a thing that leaves and comes back while the page is open. | Design |
| L76 | 2026-12-03 | "Notices" is "Off" with one of three sentences: refused; no answer, in words that hold whether or not the browser was asked in this visit; and a browser that can't raise a notice. Replaces the sentence of L75, which was too narrow. Asked for on the second read of #77. | Design |
| L77 | 2026-12-04 | A time on a row of any list is said without minutes once it passes an hour, not only a wait in "For you": pull requests and their checks, issues, "Merged today", "Not released", tool calls, messages, "Worth knowing", an agent's sessions, the drafts in a closed reader's facts. In full where the time is the fact itself: facts, a finished turn's length, how fresh a source is. Widens L71. | Design |
| L78 | 2026-12-04 | A node says a time as a row does, in its state, its line and its amber block, and so do the panel's head and "Now", which repeat the node's words. Seen on the read of #85 with the page's clock moved on: past an hour the minutes cut the agent's role and the tool's name. | Design |
| L79 | 2026-12-04 | "Not released" is closed until pressed; the drawing shows it open. A release with nothing merged since shows 0 and doesn't open; a row names the number alone; past fifty it says "50+ merged"; the section's count is the sum. The coder's choices on #81, agreed. | Design |
| L80 | 2026-12-04 | A fourth way a row of the merge run stands: "Can't tell what it needs first", in the second ink and never counted in "can go now", when a description says it needs something the hub can't read as pull requests. Two cases are read as nothing: past 16,384 characters, and "needs" and "first" about 200 characters apart. From the read of #83. | Design |
| L81 | 2026-12-04 | A stop clears on an answer or a new message from the owner, not on another agent's message waiting in the queue. An agent of no project says "Across every project". The call a stop is on says "no answer for", not "running", under "This turn". "At once" for its notice means the next look at the sessions. From the read of #84. | Design |

The next number is L82.
