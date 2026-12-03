One pull request or one issue in a panel: its title, then one line of facts in the mono, with an arrow at the right that opens it on GitHub.

- The left edge is `pend` when it is the owner's, and the row starts with a `ForYou` block and is heavier.
- The left edge is `bad` when it is in trouble, and a third line says what the trouble is, in `bad-text` with a triangle.
- Any other row has an `edge` edge.
- The facts say what is recorded: "Out of draft · read by Ines at 3f2a91c", never "ready".

**An issue's row** is the same part. Its facts are its number, its state and how long ago it was opened: "orchard-app#57 · In progress · 12 days ago". A row for the owner says what kind it is, "A decision" or "Only you can do", and carries its `Recommendation:` line. A blocked issue has a third line in `ink-2`, "Blocked by orchard-app#60". That line is not red: red is for a pull request in trouble, and a blocked issue is waiting, not broken.

In a project's panel a row says whose it is: "Tomas · orchard-app#41 · …" for a pull request, and "orchard-app#57 · Tomas · 12 days ago" or "No agent named" for an issue.

**In a list whose order matters** (the merge run) a row has three more things: `ord`, its number at the left; `depth`, 1 or 2, which sets it in under the row it comes after; and `state`, one sentence on whether it can be done now, in full ink when it can and in the second ink (`wait`) when it can't yet. `chip: false` leaves the `ForYou` block out, for a list where every row is the owner's.
