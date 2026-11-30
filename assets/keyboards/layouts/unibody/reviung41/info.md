# Keyboard: reviung41

- **Author / Maintainer:** gtips
- **Repository URL:** https://github.com/the-via/keyboards
- **Commit SHA:** 867205b6e43ada533a9a435de9a67fe11a536cd5
- **Branch:** master
- **License:** GPL-3.0 (key positions: the-via/keyboards, src/reviung41/reviung41.json); GPL-2.0-or-later (keymap: QMK Firmware 08c662f2, keyboards/reviung/reviung41; Copyright 2020 gtips)
- **Staged Category:** unibody
- **Staged Date:** 2026-09-01
- **Bodies:** unibody
- **Native Hand:** none
- **Source Halves:** both
- **Ingestion Status:** supported
- **Total Keys:** 41

## Available Layout Formats
- **VIA/Vial JSON:** `reviung41_via.json`
- **Keymap Source:** `qmk/keymaps/default/keymap.c`
- **QMK Reference:** `qmk/keyboard.json`, `qmk/keymaps/default/keymap.c` -- promoted 2026-09-19
  from the official `qmk/qmk_firmware` monorepo
  (`keyboards/reviung/reviung41/`, maintainer `gtips`), via `skemma/lykill_skemma`'s
  `reference/qmk_firmware` clone (commit `08c662f286ddfd12a985f57b584b02eca5af0ae6`), never
  fetched directly into the project. Declared row/col confirmed an exact match (Jaccard=1.00)
  against this board's own already-ingested matrix -- see skemma's
  `qmk-reference-crosscheck-report.md`.

## Topology evidence

Matrix labels span a single row band, rows 0-6 across all 41 keys. One controller, one matrix, one body.

**A centre-gapped unibody.** Canonical spec 5.2 cites this board by name: its two key clusters are divided by empty space in the middle, and it is still one physical board. This is declared and never detected, because a centre-gapped unibody and a true split are indistinguishable from layout geometry.

## Where the source files are

The files named here (the `qmk/` folder, the VIA, Vial, QMK and KLE files, the upstream README) are not in this
repository: the app reads none of them. They are kept in the project's sources store, in this board's folder, and the
paths on this page are relative to that folder.

## License Notes

The author, repository, commit and license above are those of the files this board's key positions and keymap were
read from.
The keyboard's hardware design is gtips's, at https://github.com/gtips/reviung, under
MIT. No file of that design is in this board.
