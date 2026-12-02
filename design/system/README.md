# The design system's sources

The look of the hub, "Esper", as files. The page built from them is the owner's private design
system page; these files are its one source, so the page can be rebuilt from the repository.

- `project/tokens.json`: every colour, face, size and step. Change the look here and nowhere else.
- `project/components/bundle.css`: the classes of the look. Every value in it is a token.
- `project/components/bundle.js`: the parts as functions that return markup, with invented data.
  They draw the design. The hub's own page is React and writes the same markup itself.
- `project/components/<Part>/`: one part each, with its guidelines and a live preview.
- `project/README.md`, `decisions.md`, `contrast.md`: the brand book, who decided what, and the
  measured contrast.
- `build.py`: writes `../look/tokens.css` and `project/contrast.md` from the tokens, and stops with
  an error when a pair of colours is under its floor.

After changing a token:

```bash
python3 design/system/build.py
```

Then look at `design/look/esper.html` in a browser, in both lights, before saying it is right.

To publish the page again, send the changed files under `project/` to the page's address with
`design/system` as the root. `project/design-system.json` goes last, with a new `lastChange`.
`tokens.css` on the page is made by the page from `tokens.json`; never send one.

Every agent, repository and pull request in these files is invented.
