# Keyboard: rot

- **Author / Maintainer:** Mage
- **Repository URL:** none (a board made inside lykill)
- **Commit SHA:** none
- **License:** MIT (Mage's own design)
- **Staged Category:** split
- **Staged Date:** 2026-10-18
- **Bodies:** split
- **Native Hand:** none
- **Source Halves:** both
- **Ingestion Status:** supported
- **Switch Compatibility:** MX
- **Total Keys:** 34

## Source

Rot (Old Norse "root") is the starting board of a split keyboard: the simplest layout that is still a working
keyboard, made to be edited with the app's own tools. It is a hand-wired layout board with no PCB.

Each half is 5 columns by 3 rows with two thumb keys straight below the pointer and extended-pointer
columns (the two inner columns). The left half is the right half's mirror. One board serves flat and welled.

Keys sit on the 19.05 mm MX pitch with no column stagger and no splay; every key is unturned.

## Source Files

The files named here (the `qmk/` folder, the VIA, Vial, QMK and KLE files, the upstream README) are not in this
repository: the app reads none of them. They are kept in the project's sources store, in this board's folder, and the
paths on this page are relative to that folder.
- **Keymap Source:** `qmk/keymaps/default/keymap.json`
- **QMK Reference:** the Ferris Sweep's default keymap (`ferris-sweep/qmk/keymaps/default/keymap.json`, QMK firmware,
  GPL-2.0-or-later), copied unchanged. Its layout `LAYOUT_split_3x5_2` has the same 34-key shape, so its bindings are
  paired to the keys by place (the board file's `keymap` holds the result).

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
- left: L_pri_-1, L_pri_0
- right: R_pri_-1, R_pri_0
- primary left: L_pri_0
- primary right: R_pri_0

