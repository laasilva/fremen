Everything pending on an agent or on a project, by kind. Drawn for issue #40, after the owner said that a click on an agent or a project should show all its pending pull requests and issues, divided by category, without relying on "Needs you".

**A panel's kinds, in this order:** Pull requests, Issues, Merged today. Then what was there before: activity, messages, spending and sessions for an agent; spending by agent for a project. A kind with nothing in it is left out.

**Each kind starts the same way:** its heading with how many are open, then one line of counts in words, most pressing first.

**Inside a kind,** the order never changes:

| Kind | Order |
| --- | --- |
| Pull requests | For you, In trouble, Other open |
| Issues | For you, Blocked, In progress, Not started |

- **Up to five rows, a kind is one list** in that order, and each row says its own state.
- **With more, it is split** under a `SubList` heading for each state, with its count.
- **A state with more than seven rows is closed** to its heading and count, and opens in place. "For you", "In trouble" and "Blocked" are never closed: they are what a person came to see.
- **"Not started" is always closed.** Opened, it is one closed heading for each milestone, oldest issue first inside each. That is how a project with a hundred issues nobody started stays one line.

**In a project's panel** every row says whose it is: the agent's name leads a pull request's facts, and an issue in progress says its agent or "Assigned, agent not named". **In an agent's panel** nothing says it: every row is that agent's.

**"Decisions and things only you can do"** is no longer a section of its own. Those are issues, so they are the "For you" of Issues, first in their kind, with the solid amber block. "Needs you" in the bar still walks them.

**An issue is in one place.** The first of these that fits: for you (the owner's label), blocked (an open "blocked by"), in progress (assigned), not started. Its row says the rest: a blocked issue that is assigned says "Tomas" and "Blocked by …".

The fourth panel is an issue's facts: what is recorded and, under each line, where it comes from. "Held by" says how the hub knows: from a pull request that closes it, from a claim comment, or that it is assigned and no agent is named.

The node on the canvas does not change. Its colour and its line of words are its pull requests, as before.
