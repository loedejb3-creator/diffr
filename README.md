# diffr

A text diff viewer: line-level alignment via longest-common-subsequence,
adjacent delete/add runs collapsed into paired "change" rows, and word-level
highlighting inside changed lines. Zero dependencies, fully client-side.

## Run the site

Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8080   # or: npx serve .
```

## Run the tests

```bash
npm install
npm test
```

## What it does

- **LCS line diff**: keeps the common parts aligned the way a real diff does,
  with original line numbers preserved on both sides
- **Change blocks**: `del` immediately followed by `add` is rendered as one
  paired row with the changed words highlighted (`<del>` / `<ins>`)
- **Stats**: added / removed / unchanged counts and a 0–1 similarity ratio
- **Graceful degradation**: past 4000 lines the LCS table would be huge, so the
  diff degrades to a plain "everything removed, everything added" view — marked
  as `degraded` in the output and in the UI — instead of hanging the page

## Security notes

- All diffed text is HTML-escaped before rendering; content from either side
  can never inject markup into the result table.
- Runs entirely in the browser: no uploads, no third-party scripts.

## Design notes

- `src/core.js` is pure logic: `diffLines` (LCS with a size guard), `toBlocks`
  (pairing pass) and `wordDelta` (prefix/suffix word trim) — 15 Node tests,
  including oversized-input degradation and exact line-number assertions.

## License

MIT
