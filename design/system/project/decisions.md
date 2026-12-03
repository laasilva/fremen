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

The next number is L43.
