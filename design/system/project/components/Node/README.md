One agent on the canvas, or one group. It is the only thing on the canvas that carries a status colour.

- **The frame and its four brackets** take the colour of the first rule that fits: `bad` (an open pull request with a failed check or a conflict), `pend` (anything open), `ok` (nothing open, something merged today), else `edge`. The ground takes the matching wash.
- **Trouble is also a shape:** a hazard band across the top. A reader who doesn't tell red from amber still sees it.
- **Closed** is a dashed frame with no brackets, no wash and no strip. It keeps its words.
- **The lines, top to bottom:** name, role and state; what it is doing; the strip of its day; its pull requests in words, most pressing first; today's spending. The words are the brief's and don't change with the look.
- **A long tool name is the only thing cut.** Its time and "2 sessions" stay whole.
- **Selected,** a node gets a second frame in `ink`, 8px outside its own, and its brackets turn to `ink` one step further out. A closed node and a folded line get the frame and no brackets, since neither has any.
- **"For you" on a node counts everything of that agent's that is the owner's turn:** its pull requests for her, and the issues that wait for her and name the agent on their first line. The colour is still the pull requests' alone, so an agent with no pull request and one such issue has no colour and an amber "1 for you".
- **A closed agent folds to one line** when it has no pull request open or merged today and nothing for the owner. Otherwise it keeps its node.
- A group's node has no colour of its own. What is the owner's on it stands in a `ForYou` block.

**What the consumer provides:** the name, role, state, the tool with the words before and after it, the lit half hours, the words, the spending and the status. `compact: true` leaves the name, the state and the words.
