# Keyboard: dactyl-manuform-4x5

- **Author / Maintainer:** tshort
- **Repository URL:** https://github.com/the-via/keyboards
- **Commit SHA:** 867205b6e43ada533a9a435de9a67fe11a536cd5
- **Branch:** master
- **License:** GPL-3.0 (key positions: the-via/keyboards, src/handwired/dactyl_manuform/4x5/4x5.json); GPL-2.0-or-later (keymap: QMK Firmware 08c662f2, keyboards/handwired/dactyl_manuform/4x5; Copyright 2012 Jun Wako, 2015 Jack Humbert)
- **Staged Category:** split
- **Staged Date:** 2026-09-01
- **Bodies:** split
- **Native Hand:** none
- **Source Halves:** both
- **Ingestion Status:** supported
- **Total Keys:** 46
- **Geometry Source:** generator
- **Case Mesh:** left-4x5.stl, right-4x5.stl

## Available Layout Formats
- **KLE JSON:** `dactyl_manuform_4x5.json`
- **Keymap Source:** `qmk/keymaps/default/keymap.c`
- **QMK Reference:** `qmk/keyboard.json`, `qmk/keymaps/default/keymap.c` -- promoted 2026-09-19
  from the official `qmk/qmk_firmware` monorepo
  (`keyboards/handwired/dactyl_manuform/4x5/`, maintainer `qmk`), via `skemma/lykill_skemma`'s
  `reference/qmk_firmware` clone (commit `08c662f286ddfd12a985f57b584b02eca5af0ae6`), never
  fetched directly into the project. This board's real declared matrix only agrees with QMK's own
  after correcting for a split-board row-numbering difference: this project numbers both halves'
  rows identically (`0..N-1` each side), QMK numbers them sequentially across one global matrix
  (`0..2N-1`) -- Jaccard=1.00 (exact match) once that offset is applied (0.50 without it). The
  cross-check's report is kept in the sources store.

## Topology evidence

Matrix labels span rows 0-9 and divide exactly in half: rows 0-4 carry 23 keys and rows 5-9 carry 23. Two row bands of equal size is a two-controller split whose source already contains both halves, so ingestion mirrors nothing.

The first band is the left hand, by QMK `split_common` convention corroborated against the lower-X region.

## Anatomical Columns

### left
- col 0: pi
- col 1: ri
- col 2: mi
- col 3: po
- col 4: xpo

### right
- col 0: pi
- col 1: ri
- col 2: mi
- col 3: po
- col 4: xpo

## Thumb Cluster
- left: L_pri_-1, L_pri_0, L_pri_+2, L_pri-1_+1, L_pri_+1, L_pri-1_0
- right: R_pri_-1, R_pri_0, R_pri_+2, R_pri-1_+1, R_pri_+1, R_pri-1_0

## Where the source files are

The files named here (the `qmk/` folder, the VIA, Vial, QMK and KLE files, the upstream README) are not in this
repository: the app reads none of them. They are kept in the project's sources store, in this board's folder, and the
paths on this page are relative to that folder.

## License Notes

The author, repository, commit and license above are those of the files this board's key positions and keymap were
read from.
