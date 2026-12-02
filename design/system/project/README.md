# Fremen

A screen from the future, as 1982 imagined it.

Fremen is a local hub that shows the agent sessions at work on one computer as a live tree. This is how it looks, and why. The look is called **Esper**, after the photo machine in Blade Runner: blue-black glass, ice-white ink, a measuring grid, and no colour at all except the four that mean something.

The owner chose it on 2026-12-02. She had said the first build looked too simple, and asked for something cyberpunk, "a blade runner/old timey idea of technology", with a sense of its own, that is kept and added to. This page is where it is kept.

## What the look may never change

The look is a surface. Under it, these stay exactly as the brief has them (`design/README.md` in the repository):

- **The tree.** The planner, the groups and the agents are the only nodes. Pull requests live in the panel.
- **What a colour means.** Red is trouble, amber is pending, teal is merged, blue is working. They were chosen by measuring them for a reader who doesn't tell red from green.
- **Solid amber is the owner's** and nobody else's.
- **The words on a node** and their order. Nothing is said by colour alone.
- **What the page never shows:** a prompt, a tool's input or its output.

## Content fundamentals

- **It says what is recorded, not what it probably means.** "Out of draft · read by Ines at 3f2a91c", never "ready".
- **Sentences are sentences.** "Running Bash for 2 min." Capitals are for names and short labels only.
- **A figure in money starts with "est."** Tokens are counted; money is worked out from them.
- **A tool is named as a thing,** in the mono: `Bash`, `read_console_messages`.
- **"You" is the owner,** and only where something is hers to do: "2 for you", "Needs you 6".

## Visual foundations

**The ground.** The canvas is `glass`, the darkest thing on the page at night. On it lies a grid of small crosses at the `grid` pitch, like the registration marks of a measuring screen. Nodes, the bar and the panel are `panel`, one step lighter.

**Texture.** Still scan lines (`scan`, one line in three) and, at night, a dark edge (`vignette`) lie over the canvas. They never lie over the panel, where the reading happens, and they never move or flicker. One switch turns them off.

**Frames.** Everything is square: `square` is the only radius, and `lamp` is for the lamp of a state alone. A node has a one-pixel frame and four brackets standing just outside its corners, both in its status colour. Trouble adds a hazard band, so it is a shape as well as a red. A closed agent is dashed and has no brackets.

**Lines.** The tree's lines are circuit traces in `edge`: straight runs, corners cut at 45 degrees. Dashes in `work` run along the trace of an agent that is in a turn.

**Colour.** Esper has no colour of its own. The neutrals are a blue-black and an ice white; every other colour on the screen is one of the four status colours, so trouble is seen first. Don't add a brand colour, an accent or a gradient.

| Colour | Tokens | Means | Always with |
| --- | --- | --- | --- |
| Trouble | `bad`, `bad-text`, `bad-wash` | An open pull request with a failed check or a conflict | A triangle, a hazard band, the words |
| Pending | `pend`, `pend-text`, `pend-wash` | Something open | A clock, the words |
| The owner's | `pend-fill`, `pend-ink` | It is her turn | A diamond, "for you" |
| Merged | `ok`, `ok-text`, `ok-wash` | Nothing open, something merged today | A check, the words |
| Working | `work` | In a turn now | A lit lamp, "Working" |

**Glow.** `glow` is for the hub's name, the title of the open panel, a lit lamp and the mark at now. Sentences never glow: a halo lowers contrast.

**Two lights.** Night is the home of the look. Daylight is the same screen on paper: pale ground, dark ink, the status colours in their measured light values. Both are designed, and both pass the same floors.

## Type

Three faces, each with one job. All three are under the Open Font License.

| Face | Job | Never |
| --- | --- | --- |
| Michroma | Names: the hub, an agent, a group, the open panel. Capitals, widely spaced. In the tradition of Microgramma, the squared lettering that films gave their computers. | A sentence. Anything under 11px. |
| Chakra Petch | Sentences: what an agent is doing, where a pull request stands. | Capitals for a whole line. |
| IBM Plex Mono | Every figure, time, commit and tool name, and the small labels. Digits line up. | Long text. |

Nothing is smaller than 10px, and the smallest sentence is 12px. If Chakra Petch tires the eye over a day, IBM Plex Sans is the calmer face to swap in for `text`.

**The hub makes no request to the network except to GitHub.** So the three faces are files in the repository, served by the hub itself. This page loads them from Google Fonts only because it is a document, not the hub.

## Iconography

Five marks, each a 16px outline at 1.6px, drawn in the colour of the words beside it. Each has one meaning.

| Mark | Means |
| --- | --- |
| Triangle with a stroke | In trouble |
| Filled diamond | The owner's turn |
| Clock | Open, pending on someone else |
| Check in a circle | Merged |
| Arrow up and out | Opens on GitHub |

No other icons. A state has a lamp, not an icon. No emoji, no illustration.

## Motion

Two things move by themselves, and both mean "in a turn now": a working agent's lamp breathes, and dashes run down its trace. With "reduce motion" set on the computer, neither moves, and both keep their colour.

No flashing, no flicker, no glitching text, and no typing effect on words that change every few seconds. The film's machine flashed; this one is watched all day.

## Measured, not judged

Every pair of a colour and the ground it lies on is measured: 4.5 to 1 for words, 3 to 1 for a frame, a mark or the edge of a control. The table is the section "Measured contrast", made by a script that stops with an error when a pair falls under its floor. Change a token, run the script, and read the table before trusting your eye.

One limit, known: to a reader who doesn't tell red from green, red and amber differ mostly in lightness. That is why trouble has a triangle, a hazard band and its words.

## Where it lives

- The sources of this page are in the repository, under `design/system/`. `tokens.json` is the one source of every value.
- `python3 design/system/build.py` writes the stylesheet the drawing uses and the contrast table.
- The drawing is `design/look/esper.html`, with invented agents, repositories and pull requests. Nothing here is from a real machine.
- "Decisions" is the record of who decided what. Add to it whenever the look changes.
