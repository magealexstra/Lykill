# Keyboard: rot-unibody

- **Author / Maintainer:** Mage
- **Repository URL:** none (a board made inside lykill)
- **Commit SHA:** none
- **License:** MIT (Mage's own design)
- **Staged Category:** unibody
- **Staged Date:** 2026-10-18
- **Bodies:** unibody
- **Native Hand:** none
- **Source Halves:** both
- **Ingestion Status:** supported
- **Switch Compatibility:** MX
- **Total Keys:** 34

## Source

Rot (Old Norse "root") is the starting board of a unibody keyboard: the simplest layout that is still a working
keyboard, made to be edited with the app's own tools. It is a hand-wired layout board with no PCB.

One body, 10 columns by 3 rows, with four thumb keys straight below the four inner columns (each hand's
pointer and extended pointer).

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

- cols 0 to 4: pi, ri, mi, po, xpo (left hand)
- cols 5 to 9: xpo, po, mi, ri, pi (right hand)


## Thumb Cluster
- left: L_pri_-1, L_pri_0
- right: R_pri_0, R_pri_-1
- primary left: L_pri_0
- primary right: R_pri_0

