# Keyboard: sofle

- **Author / Maintainer:** Josef Adamcik
- **Repository URL:** https://github.com/the-via/keyboards
- **Commit SHA:** 867205b6e43ada533a9a435de9a67fe11a536cd5
- **Branch:** master
- **License:** GPL-3.0 (key positions: the-via/keyboards, src/josefadamcik/soflev1.json); GPL-2.0-or-later (keymap: QMK Firmware 08c662f2, keyboards/sofle; Copyright 2023 QMK)
- **Staged Category:** split
- **Staged Date:** 2026-09-01
- **Bodies:** split
- **Native Hand:** none
- **Source Halves:** both
- **Ingestion Status:** supported
- **Total Keys:** 60

## Available Layout Formats
- **VIA/Vial JSON:** `sofle_via.json`
- **Keymap Source:** `qmk/keymaps/default/keymap.c`
- **QMK Reference:** `qmk/keyboard.json`, `qmk/keymaps/default/keymap.c` -- promoted 2026-09-22
  from the official `qmk/qmk_firmware` monorepo (`keyboards/sofle/rev1/`, maintainer
  `josefadamcik`), via `skemma/lykill_skemma`'s `reference/qmk_firmware` clone, never fetched
  directly into the project. `rev1/keyboard.json` is the promoted definition (not the board's
  own top-level `info.json`, which carries an empty `layouts` block) because it is the only
  sibling keyboard definition whose `LAYOUT` array's declared matrix (rows 0-9, cols 0-5, 60
  positions) is an exact match (Jaccard=1.00) against this board's own already-traced matrix --
  no row offset or column flip needed, since this board's switch ids already carry the source's
  own matrix coordinates (`{side}_M{row}C{col}`).

## Topology evidence

Matrix labels span rows 0-9, dividing 30 keys to rows 0-4 and 30 to rows 5-9. Both halves are present; ingestion mirrors nothing.

`Total Keys` is 60, not the 61 entries the KLE file contains. Exactly 60 carry a matrix label; the 61st does not, because it is a decal rather than a key. That is the P2-I filtering case, and the matrix labels are what distinguish the two.

This board is cited in canonical spec 5.2 as the split against which `reviung41`'s centre-gapped unibody was contrasted.

## Anatomical Columns

Declared per switch. The encoder position is deliberately unnamed: it is not operated by a
finger column, takes no splay or tilt, and stays at its authored rotation. It is declared
under `## Encoders` below (BUG-049), not `## Anatomical Columns` -- corroborated by this
board's own bundled README ("Sofle is 6x4+5 keys column-staggered split keyboard with
encoder support").

### left
- xpi: L_xpi_+2, L_xpi_+1, L_xpi_0, L_xpi_-1
- pi: L_pi_+2, L_pi_+1, L_pi_0, L_pi_-1
- ri: L_ri_+2, L_ri_+1, L_ri_0, L_ri_-1
- mi: L_mi_+2, L_mi_+1, L_mi_0, L_mi_-1
- po: L_po_+2, L_po_+1, L_po_0, L_po_-1
- xpo: L_xpo_+2, L_xpo_+1, L_xpo_0, L_xpo_-1

### right
- xpi: R_xpi_+2, R_xpi_+1, R_xpi_0, R_xpi_-1
- pi: R_pi_+2, R_pi_+1, R_pi_0, R_pi_-1
- ri: R_ri_+2, R_ri_+1, R_ri_0, R_ri_-1
- mi: R_mi_+2, R_mi_+1, R_mi_0, R_mi_-1
- po: R_po_+2, R_po_+1, R_po_0, R_po_-1
- xpo: R_xpo_+2, R_xpo_+1, R_xpo_0, R_xpo_-1

## Thumb Cluster
- left: L_pri_-4, L_pri_-3, L_pri_-2, L_pri_-1, L_pri_0
- right: R_pri_-4, R_pri_-3, R_pri_-2, R_pri_-1, R_pri_0

## Encoders
- left: L_ne_0 -- part: ec11_rotary
- right: R_ne_0 -- part: ec11_rotary

## Where the source files are

The files named here (the `qmk/` folder, the VIA, Vial, QMK and KLE files, the upstream README) are not in this
repository: the app reads none of them. They are kept in the project's sources store, in this board's folder, and the
paths on this page are relative to that folder.

## License Notes

The author, repository, commit and license above are those of the files this board's key positions and keymap were
read from.
The keyboard's hardware design is josefadamcik's, at https://github.com/josefadamcik/SofleKeyboard, under
MIT. No file of that design is in this board.
