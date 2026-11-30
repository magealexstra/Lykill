# Keyboard: dactyl-manuform-5x6

- **Author / Maintainer:** tshort
- **Repository URL:** https://github.com/the-via/keyboards
- **Commit SHA:** 867205b6e43ada533a9a435de9a67fe11a536cd5
- **Branch:** master
- **License:** GPL-3.0 (key positions: the-via/keyboards, src/handwired/dactyl_manuform/5x6_5/5x6_5.json); GPL-2.0-or-later (keymap: QMK Firmware 08c662f2, keyboards/handwired/dactyl_manuform/5x6; no notice in the file; maintainer qmk)
- **Staged Category:** split
- **Staged Date:** 2026-09-01
- **Bodies:** split
- **Native Hand:** none
- **Source Halves:** both
- **Ingestion Status:** supported
- **Total Keys:** 62
- **Geometry Source:** generator
- **Case Mesh:** left-5x6.stl, right-5x6.stl
- **Keycap note:** the VIA source lists the outer column at 1.5u; the generator's plate cutouts are 1u, so lykill carries 1.0 (2026-09-23).

## Available Layout Formats
- **KLE JSON:** `dactyl_manuform_5x6.json`
- **Keymap Source:** `qmk/keymaps/default/keymap.c`
- **QMK Reference:** `qmk/keyboard.json`, `qmk/keymaps/default/keymap.c` -- promoted 2026-09-20
  from the official `qmk/qmk_firmware` monorepo
  (`keyboards/handwired/dactyl_manuform/5x6/`, maintainer `qmk`), via `skemma/lykill_skemma`'s
  `reference/qmk_firmware` clone (commit `08c662f286ddfd12a985f57b584b02eca5af0ae6`), never
  fetched directly into the project. Blocked in Phase 9 (best real-keymap-having variant then
  scored 0.881) until `orient_columns_to_contract`'s column-reorientation fix (Section 3.12)
  raised it to Jaccard=0.969, clearing the 0.9 gate -- the `5x6` variant used here is the one
  with its own real `keymaps/default/keymap.c`; the higher-scoring `5x6_5` variant (1.00) has no
  keymap.c of its own and was not used, per "declare or refuse." See skemma's
  `qmk-reference-crosscheck-report.md`.

## Topology evidence

Matrix labels span rows 0-11, dividing 31 keys to rows 0-5 and 31 to rows 6-11. Both halves are present in the source; ingestion mirrors nothing.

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
- left: L_pri_0, L_pri_+2, L_pri+1_+2, L_pri_+1, L_pri+1_+1
- right: R_pri_0, R_pri+1_+1, R_pri_+1, R_pri+1_+2, R_pri_+2

## Where the source files are

The files named here (the `qmk/` folder, the VIA, Vial, QMK and KLE files, the upstream README) are not in this
repository: the app reads none of them. They are kept in the project's sources store, in this board's folder, and the
paths on this page are relative to that folder.

## License Notes

The author, repository, commit and license above are those of the files this board's key positions and keymap were
read from.
