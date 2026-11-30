# Keyboard: eternal-keypad

- **Author / Maintainer:** duckyb
- **Repository URL:** https://github.com/the-via/keyboards
- **Commit SHA:** 867205b6e43ada533a9a435de9a67fe11a536cd5
- **Branch:** master
- **License:** GPL-3.0 (key positions: the-via/keyboards, v3/eternal_keypad/eternal_keypad.json); GPL-2.0-or-later (keymap: QMK Firmware 08c662f2, keyboards/eternal_keypad; Copyright 2021 duckyb)
- **Staged Category:** gamepad
- **Staged Date:** 2026-09-01
- **Bodies:** unibody
- **Native Hand:** none
- **Source Halves:** both
- **Ingestion Status:** supported
- **Total Keys:** 36

## Available Layout Formats
- **KLE JSON:** `eternal_keypad.json`
- **Keymap Source:** `qmk/keymaps/default/keymap.c`
- **QMK Reference:** `qmk/keyboard.json`, `qmk/keymaps/default/keymap.c` -- promoted 2026-09-19
  from the official `qmk/qmk_firmware` monorepo
  (`keyboards/eternal_keypad/`, maintainer `duckyb`), via `skemma/lykill_skemma`'s
  `reference/qmk_firmware` clone (commit `08c662f286ddfd12a985f57b584b02eca5af0ae6`), never
  fetched directly into the project. Declared row/col confirmed an exact match (Jaccard=1.00)
  against this board's own already-ingested matrix -- see skemma's
  `qmk-reference-crosscheck-report.md`.

## Topology evidence

Matrix labels span a single row band, rows 0-4 across all 36 keys -- one controller, one matrix, one body.

Handedness is `none` on upstream's own description: the board is assemblable for both right- and left-hand mouse users, so it is hand-agnostic rather than one-handed. It emits `bodies: ["center"]` and is never mirrored.

Note `Staged Category: gamepad` is a shelving label and says nothing about topology, per intake standard 4.

## Where the source files are

The files named here (the `qmk/` folder, the VIA, Vial, QMK and KLE files, the upstream README) are not in this
repository: the app reads none of them. They are kept in the project's sources store, in this board's folder, and the
paths on this page are relative to that folder.

## License Notes

The author, repository, commit and license above are those of the files this board's key positions and keymap were
read from.
