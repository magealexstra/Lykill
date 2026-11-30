# Keyboard PCB: pinky4

- **Author / Maintainer:** Masayuki Sunahara (tamanishi)
- **Repository URL:** https://github.com/tamanishi/Pinky4
- **Commit SHA:** HEAD
- **Branch:** master
- **License:** MIT, per bundled LICENSE.txt ("Copyright (c) 2018 Masayuki Sunahara")
- **Staged Category:** split
- **Staged Date:** 2026-09-15
- **Bodies:** split
- **Native Hand:** left
- **Source Halves:** one
- **Ingestion Status:** supported
- **Switch Compatibility:** MX, Choc_v1
- **Total Keys:** 64

## Source Files

The files named here (the `qmk/` folder, the VIA, Vial, QMK and KLE files, the upstream README) are not in this
repository: the app reads none of them. They are kept in the project's sources store, in this board's folder, and the
paths on this page are relative to that folder.
- **KiCad PCB:** `Pinky4.kicad_pcb`
- **Documentation:** `README.md`
- **Keymap Source:** `qmk/keymaps/default/keymap.c`
- **QMK Reference:** `qmk/keyboard.json`, `qmk/keymaps/default/keymap.c` -- promoted 2026-09-19
  from the official `qmk/qmk_firmware` monorepo (`keyboards/pinky/4/`,
  maintainer `tamanishi`), via `skemma/lykill_skemma`'s `reference/qmk_firmware` clone (commit
  `08c662f286ddfd12a985f57b584b02eca5af0ae6`), never fetched directly into the project. Real
  declared row/col confirmed an exact match (Jaccard=1.00) against this board's own already-traced
  matrix once the split-board row-offset correction is applied; the
  cross-check's report is kept in the sources store.

## Provenance

Established from the files themselves, 2026-09-18. The `.kicad_pcb` title block
reads `(title "Pinky PCB Design") (date "2018-12-02") (rev "0.2")
(company "@tamanishi")`; the bundled `README.md` links
`github.com/tamanishi/Pinky4/issues/4`; and `LICENSE.txt` carries the MIT text
with `Copyright (c) 2018 Masayuki Sunahara`. The previous values
(`Author: Open Source Community`, blank repository, `License: Open Source`) were
placeholders.

`Commit SHA` remains `HEAD` because the harvested revision was not recorded at
staging time and the local file cannot be pinned to one after the fact.

## Topology

`Bodies: split`, `Native Hand: left`, `Source Halves: one`.

**The native hand is `left`, and this contradicts `metadata.json`,** which carries
`"nativeHand": "right"`. That override was a hand edit and is wrong; it was
settled where a fresh compiler run against the source
disagreed with it and was correct. This file is the declaration; `metadata.json`
is a non-reproducible intermediate scheduled for removal under P3-A3. Where they
disagree, this file wins.

`Total Keys` is the complete keyboard: 64. The source carries 32, being one half.

## Measured geometry

32 switch footprints, each on a 4.0mm MX centre-post hole: 28 `CherryMX_Hotswap`
and 4 `CherryMX_KailhLowProfile_Hotswap`.

**Compatibility is not uniform across the board.** All 32 positions carry the
5.08mm MX peg ring; only 4 also carry the 5.5mm Choc ring. Declaring a flat
"MX / Choc" would misstate 28 of 32 positions, so it is recorded per-position.

Mounting holes are **NPTH** here, the opposite of `lily58-pro`: 4.8mm x6 and
2.2mm x2. No rule predicts plating or diameter across boards -- both must be read,
never assumed.

Peripherals: one Pro Micro (`U1`), one TRRS jack (`J1`, `MJ-4PP-9`). `SW1`
(`ResetSW`) is the reset switch and is correctly not a key.

Rotation is **not** a thumb-only concern on this board. 42 of its 64 switches sit
at 180 degrees across the finger columns, and only 14 at 0. Eight switches carry
non-self-inverse angles -- `T2` -10, `T3` -20, `T4` 156, `T5` -30 on each hand --
and those four pairs are the only ones that can expose a mirror which copies
rotation instead of negating it. They are the fixtures a mirror is tested on.
`T4` is the normalization case: its partner crosses 180, so a fix using
`360 - a` emits 204 where -156 is required.

## Anatomical Columns

### left
- col 0: xpi
- col 1: pi
- col 2: ri
- col 3: mi
- col 4: po
- col 5: xpo
- col 6: xpo1

### right
- col 0: xpi
- col 1: pi
- col 2: ri
- col 3: mi
- col 4: po
- col 5: xpo
- col 6: xpo1

## Thumb Cluster
- left: L_SW28, L_SW29, L_SW30, L_SW31, L_SW32
- right: R_SW28, R_SW29, R_SW30, R_SW31, R_SW32
