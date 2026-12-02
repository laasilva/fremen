More about an agent, in its panel. Drawn for issue #45, after the owner said the panel "should also show more details about the agents, their last or current activities and if there are any relevant conversation topics I should know about".

**The owner answered both of #45's questions on 2026-12-02:** the panel may show the agent's own words, one line each, and "worth knowing" is picked by plain rules said on the page, never by a model. The first panel is a working agent, the second an idle one.

## An agent's panel, top to bottom

| Part | Says |
| --- | --- |
| The head | Name, state and since when, role and project |
| About, no heading | **Working in:** the folder, from the workspace folder down, and the branch; under it the issue the branch names, when the hub knows it. **Model:** as recorded, with its effort. **Sessions:** how many are open and since when |
| Now | What it is doing this minute |
| Worth knowing | Messages picked by the rule, when there are any |
| Pull requests, Issues, Merged today | Everything pending, by kind |
| Activity | The day: the strip, the last hour, and the tool calls by turn |
| Messages | Every message, as before |
| Spending | As before |
| Sessions | One row each: its state, when it started, its model and effort, its folder and branch |

The order follows the question a click asks. First who this is and what it is doing now. Then what was said that she should hear. Then what is pending. Then the record.

## Now

- **Working:** "Running Bash for 2 min.", then one line in the mono: "This turn · since 19:02 · 31 tool calls · mostly Bash and Edit".
- **Idle:** "Last wrote to Mara at 19:38. Nothing back since.", then "The last turn · ended 19:38 · ran 12 min · 14 tool calls".
- **Closed:** no "Now". The head says "Closed · 2 days".

**The agent's own words** are two things, each one line, each cut at 140 characters, each in quotation marks so that nobody takes them for the hub's words:

- Above everything in "Now", under the label "Its last reply, first line": the agent's own sentence.
- Beside a running tool, and under a tool call in "Activity": the agent's own description of that call.

They show in the panel only. Never on the canvas, never a prompt, never a command, a file or what a tool returned.

## Worth knowing

It must not become a second "Needs you". So:

- **It is never amber and has no diamond.** Solid amber is the owner's turn, and nothing here is hers to do. Each row has a plain tag that says why it is listed: "Names you", "Says a decision waits", "Nothing back for 5 h", and "Could not be delivered" in red, as that already is.
- **It has no count outside the panel:** nothing in the bar, nothing on a node.
- **A row opens the conversation,** to read. It does not open GitHub.
- **The rule is said under the heading,** in one quiet sentence that ends "Picked by these rules, not by reading them." A person must be able to tell a rule from a judgment.
- **It forgets.** Only the last two days, the newest first, and a message with "nothing back" leaves the list when an answer comes.
- **What is hers to do reaches "Needs you" by its own source,** a label or a pull request's state, never because a message mentions it.
- With nothing picked, the section is left out. "Messages" still lists everything.

## Activity

The strip of the day with its words, the count for the last hour, then the calls **by turn**: "This turn 31" with its last four calls open and "Earlier in this turn 27" closed; "The turn before 58" closed, with when it ended and how long it ran. A turn opens in place, like any closed list.
