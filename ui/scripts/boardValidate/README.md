# boardValidate -- the app loader's validation on one board file

```
npm run board:validate -- <path to a lykill-board.json>
```

Run from `ui/`; the path may be anywhere on disk. The file is read and passed through the validation `loadBoard`
applies to a board file, by calling the loader's own entries (`validateBoardFile`, its required top-level fields
included, and `validateOutlinePlace`), and, for a board that points to an njosn, `validateNjosn` on the
`lykill-njosn.json` beside it. No rule is copied here.

Prints `PASS <path>` or `FAIL <path>`, then on a failure the loader's own message (board, field, detail) or the
JSON parse error. Exit 0 on pass, 1 on fail, 2 on wrong use. Nothing is written.

Not checked: the assignment `loadBoard` applies after the validation.
