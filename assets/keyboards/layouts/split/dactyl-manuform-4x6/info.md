# Keyboard: dactyl-manuform-4x6

- **Author / Maintainer:** tshort
- **Repository URL:** https://github.com/the-via/keyboards
- **Commit SHA:** 867205b6e43ada533a9a435de9a67fe11a536cd5
- **Branch:** master
- **License:** GPL-3.0 (key positions: the-via/keyboards, src/handwired/dactyl_manuform/4x6/4x6.json); GPL-2.0-or-later (keymap: QMK Firmware 08c662f2, keyboards/handwired/dactyl_manuform/4x6; no notice in the file; maintainer qmk)
- **Staged Category:** split
- **Staged Date:** 2026-09-01
- **Bodies:** split
- **Native Hand:** none
- **Source Halves:** both
- **Ingestion Status:** supported
- **Total Keys:** 52
- **Geometry Source:** generator
- **Case Mesh:** left-4x6.stl, right-4x6.stl

## Available Layout Formats
- **KLE JSON:** `dactyl_manuform_4x6.json`
- **Keymap Source:** `qmk/keymaps/default/keymap.c`
- **QMK Reference:** `qmk/keyboard.json`, `qmk/keymaps/default/keymap.c` -- promoted 2026-09-20
  from the official `qmk/qmk_firmware` monorepo
  (`keyboards/handwired/dactyl_manuform/4x6/`, maintainer `qmk`), via `skemma/lykill_skemma`'s
  `reference/qmk_firmware` clone (commit `08c662f286ddfd12a985f57b584b02eca5af0ae6`), never
  fetched directly into the project. On this board the real
  keymap match was blocked until `orient_columns_to_contract`'s column-reorientation fix
  (Section 3.12) stopped folding its thumb cluster's own narrower column range into the
  ordinary finger-column flip. Jaccard=1.00 (exact match) once both the split-board row-offset
  correction (Section 3.11) and the column fix are applied (0.857 with only the row-offset fix,
  0.50 with neither). See skemma's `qmk-reference-crosscheck-report.md`.

## Topology evidence

Matrix labels span rows 0-9, dividing 26 keys to rows 0-4 and 26 to rows 5-9. Both halves are present in the source; ingestion mirrors nothing.

This is one of the boards whose thumb clusters rendered under and through the main body before the layout parser was fixed -- 12 of its 52 keys were misplaced by up to 127.70mm.

## Anatomical Columns

### left
- col 0: xpi
- col 1: pi
- col 2: ri
- col 3: mi
- col 4: po
- col 5: xpo

### right
- col 0: xpi
- col 1: pi
- col 2: ri
- col 3: mi
- col 4: po
- col 5: xpo

## Thumb Cluster
- left: L_pri_-1, L_pri_0, L_pri-1_+1, L_pri_+2, L_pri-1_0, L_pri_+1
- right: R_pri_0, R_pri_-1, R_pri_+1, R_pri-1_0, R_pri_+2, R_pri-1_+1

## Where the source files are

The files named here (the `qmk/` folder, the VIA, Vial, QMK and KLE files, the upstream README) are not in this
repository: the app reads none of them. They are kept in the project's sources store, in this board's folder, and the
paths on this page are relative to that folder.

## License Notes

The author, repository, commit and license above are those of the files this board's key positions and keymap were
read from.
