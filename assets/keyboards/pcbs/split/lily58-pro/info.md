# Keyboard PCB: lily58-pro

- **Author / Maintainer:** Naoki Katahira (kata0510)
- **Repository URL:** https://github.com/kata0510/Lily58
- **Commit SHA:** 58c649797c185b7b32b9928d4546665153cfacfd
- **Branch:** master
- **License:** MIT, per upstream LICENSE ("Copyright (c) 2018 Naoki Katahira")
- **Staged Category:** split
- **Staged Date:** 2026-09-05
- **Bodies:** split
- **Native Hand:** right
- **Source Halves:** one
- **Ingestion Status:** supported
- **Switch Compatibility:** MX, Choc_v1
- **Total Keys:** 58

## Source Files

The files named here (the `qmk/` folder, the VIA, Vial, QMK and KLE files, the upstream README) are not in this
repository: the app reads none of them. They are kept in the project's sources store, in this board's folder, and the
paths on this page are relative to that folder.
- **KiCad PCB:** `Lily58_Pro.kicad_pcb`
- **Keymap Source:** `qmk/keymaps/default/keymap.c`
- **QMK Reference:** `qmk/keyboard.json`, `qmk/keymaps/default/keymap.c` -- promoted 2026-09-19
  from the official `qmk/qmk_firmware` monorepo
  (`keyboards/mechboards/lily58/pro/`, maintainer `dasky`), via `skemma/lykill_skemma`'s
  `reference/qmk_firmware` clone (commit `08c662f286ddfd12a985f57b584b02eca5af0ae6`), never
  fetched directly into the project. Real declared row/col confirmed an exact match (Jaccard=1.00)
  against this board's own already-traced matrix once the split-board row-offset correction
  is applied; the cross-check's report is kept in the sources store.

## Provenance

Established by **content, not by filename**, 2026-09-18. The local file is
**byte-identical** (SHA-256 match) to `Pro/PCB/Lily58_Pro.kicad_pcb` in
`github.com/kata0510/Lily58` at commit `58c6497`. Extracting both independently
yields the same 87 footprints and the same 29 switch positions and rotations.

This mattered because the file carries no internal provenance whatsoever: no
`title_block`, and no identifying silkscreen -- its only `gr_text` strings are the
dimension annotations `107.000 mm` and `143.000 mm`. The previous values here
(`Author: Open Source Community`, blank repository, `License: Open Source`) were
placeholders, not findings, and would have shipped an MIT-licensed board with no
attribution to its author.

Note the upstream repository contains seven `.kicad_pcb` files across several
revisions (`Pro`, `Pro_V2`, `Lite_Rev3`, plus case plates). The hash match
identifies which one this is; a name match alone would not have.

## Topology

`Bodies: split`, `Native Hand: right`, `Source Halves: one` -- a split reversible
board whose KiCad file contains only the right hand. Ingestion mirrors it to
produce the left, per intake standard 5.1 and canonical spec 6.2.

`Total Keys` is the **complete keyboard**: 58. The source file carries 29, being
one half. The previous value of 29 recorded the source rather than the board,
which read as a 29-key keyboard.

## Measured geometry

29 switch footprints, package `CherryMX_KailhLowProfile_Hotswap_edge`, each on a
4.0mm MX centre-post hole.

**Dual-standard on all 29 positions.** Every centre carries both peg rings --
5.08mm (MX) and 5.5mm (Choc) -- so the declared compatibility is corroborated by
geometry rather than taken on trust. Peg diameters are 1.9mm and 1.7mm
respectively, 58 of each.

Mounting holes are **PTH**, not NPTH: 4.7mm x5 and 2.4mm x2. Reading only NPTH
misses every one of them.

Peripherals: one Pro Micro (`U1`), one TRRS jack (`J2`, `MJ-4PP-9`), one OLED
header (`J3`). `RSW1` is the reset switch and is correctly **not** a key -- it
carries no centre-post hole, though its `TACT_SWITCH_TVBP06` package would fool a
name-matching rule.

Two switches carry non-zero rotation: `L_T2` / `R_T2` at -60 degrees. These are the
only pair on this board that can distinguish a mirror which negates rotation from
one which merely copies it, and they are the fixture a mirror is tested on.

## Matrix evidence

Traced 2026-09-19 directly against the raw
`Lily58_Pro.kicad_pcb` netlist: every `SW`-prefixed switch has one pad on a
directly-named `colN` net, and its other pad reaches a directly-named `rowN` net
through a two-hop trace via that key's own anti-ghosting diode (switch pad ->
diode's auto-generated net -> diode's other pad -> the real row name). Full result,
29 switches per side:

```
SW1-SW6   -> row0   (cols 5,4,3,2,1,0 respectively)
SW7-SW12  -> row1
SW13-SW18 -> row2
SW19-SW24 -> row3
SW25-SW29 -> row4
```

Row numbering is confirmed to start at **0** (checked explicitly, since Lily58 is
known to have 4 main rows -- if numbering started at 1, `row4` would fall inside the
main body rather than past it). `row0`-`row3` are exactly four distinct values
covering the 24 main-matrix keys; `row4` is a genuinely distinct fifth value used
only by `SW25`-`SW29`, the five physically-thumb-positioned switches. This is a
real, declared electrical fact read straight from the netlist, not an inference.

**This finding is specific to this one board and is not a general rule.** "Highest
matrix row = thumb row" is a common keyboard-firmware convention, not a fact any
source file states outright, and applying it automatically to other boards was
explicitly considered and rejected (it is no
basis for automated inference). This note exists only because this
exact board's netlist was personally traced and the row-0 starting point was
directly confirmed before being accepted as ground truth; no other PCB board in
this project should be assumed to share this shape without the same direct trace
and confirmation. Full trace detail is preserved independently in skemma:
`assets/keyboards/pcb/split/lily58-pro/investigation-reports.md`.

## Anatomical Columns

### left
- xpi: L_SW6, L_SW12, L_SW18, L_SW25
- pi: L_SW5, L_SW11, L_SW17, L_SW24
- ri: L_SW3, L_SW8, L_SW15, L_SW22
- mi: L_SW1, L_SW7, L_SW13, L_SW20
- po: L_SW2, L_SW9, L_SW14, L_SW21
- xpo: L_SW4, L_SW10, L_SW16, L_SW23
- xpo1: L_SW19

### right
- xpi: R_SW6, R_SW12, R_SW18, R_SW25
- pi: R_SW5, R_SW11, R_SW17, R_SW24
- ri: R_SW3, R_SW8, R_SW15, R_SW22
- mi: R_SW1, R_SW7, R_SW13, R_SW20
- po: R_SW2, R_SW9, R_SW14, R_SW21
- xpo: R_SW4, R_SW10, R_SW16, R_SW23
- xpo1: R_SW19

## Thumb Cluster
- left: L_SW26, L_SW27, L_SW28, L_SW29
- right: R_SW26, R_SW27, R_SW28, R_SW29
- primary left: L_SW29
- primary right: R_SW29
