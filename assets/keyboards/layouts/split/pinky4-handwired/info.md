# Keyboard: pinky4-handwired

- **Author / Maintainer:** lykill (Mage)
- **Repository URL:** https://github.com/tamanishi/Pinky4
- **Commit SHA:** HEAD
- **Branch:** master
- **License:** MIT, per bundled LICENSE.txt ("Copyright (c) 2018 Masayuki Sunahara"), carried
  over unchanged from `pinky4`.
- **Staged Category:** split
- **Staged Date:** 2026-09-21
- **Bodies:** split
- **Native Hand:** left
- **Source Halves:** one
- **Ingestion Status:** supported
- **Switch Compatibility:** MX on all positions; 4 positions also accept Choc v1
- **Total Keys:** 64
- **Derived From:** pinky4, at the `pinky4` info.md's own `Commit SHA` of `HEAD` (the harvested
  upstream revision was never recorded at staging time; see `pinky4`'s `info.md` Provenance
  section). This board is a decision made inside lykill, not an upstream design -- lykill is
  the originating source of this file, not skemma or any external repository.

## Source Files

The files named here (the `qmk/` folder, the VIA, Vial, QMK and KLE files, the upstream README) are not in this
repository: the app reads none of them. They are kept in the project's sources store, in this board's folder, and the
paths on this page are relative to that folder.
- **Keymap Source:** `qmk/keymaps/default/keymap.c` (copied verbatim from `pinky4`'s own
  `qmk/keymaps/default/keymap.c` -- same bindings, unchanged).
- **QMK Reference:** `qmk/keyboard.json`, `qmk/keymaps/default/keymap.c` -- copied verbatim
  from `pinky4`'s own promoted QMK reference files (from the official
  `qmk/qmk_firmware` monorepo, `keyboards/pinky/4/`, maintainer `tamanishi`, via
  `skemma/lykill_skemma`'s `reference/qmk_firmware` clone, commit
  `08c662f286ddfd12a985f57b584b02eca5af0ae6`). Declared here rather than pointed at `pinky4`'s
  copy so the reference stays resolvable from this board's own directory; content is identical.
- **Documentation:** `README.md`

## Provenance

`pinky4-handwired` is not a harvested board. It is derived inside lykill from the KiCad-backed
`pinky4` board (`assets/keyboards/pcbs/split/pinky4/lykill-board.json`): the derivation undoes the PCB's
180-degree switch flips
(see Known Corrections below) and drops the PCB-only `geometry`/`assets` data that a hand-wired
build has no equivalent of. `pinky4` itself is untouched by this derivation and remains the
board PCB mode reads. All provenance facts above (author, repository, license, topology) are
carried over unchanged from `pinky4`'s own `info.md` because this is the same physical key
layout and the same upstream keyboard design, wired by hand instead of on tamanishi's PCB.

## Topology

`Bodies: split`, `Native Hand: left`, `Source Halves: one`, copied unchanged from `pinky4`.

`Total Keys` is the complete keyboard: 64, copied unchanged from `pinky4`.

## Known Corrections

The `pinky4` PCB mounts every switch footprint in rows 0-2 (both sides) and the Adjust key
180 degrees rotated from the row 3 alphas and the rest of the thumb cluster, for PCB copper
routing convenience only -- confirmed directly against `Pinky4.kicad_pcb` footprint rotations
(not inferred): footprints SW2/SW3/SW4, SW6/SW7/SW8, SW10/SW11/SW12, SW14/SW15/SW16,
SW19/SW20/SW21, SW24/SW25/SW26 and SW29/SW30/SW31 (the seven rows-0-2 columns) each read
`(at ... 180)`, and the Adjust key footprint SW32 reads `(at 164.3 120.3 156)`. There is no
wiring requirement behind this flip; it exists purely because the PCB's copper routes run
better that way for that specific two-layer board.

Hand-wiring a keyboard built from this layout as-is would cross every wire in a flipped
column for no benefit -- there is no copper route being preserved by hand -- and free-form,
PCB-less build styles (for example a Plum Twist style point-to-point build) cannot follow the
PCB's flip at all, since there is no PCB edge or silkscreen to orient the switch against.

`pinky4-handwired` undoes exactly this flip, and only this flip, by subtracting 180 degrees
from `rotationDeg` (normalized to `(-180, +180]` per canonical spec 6.3.1) on the following
switch ids, leaving every other switch, and every other field, unchanged from `pinky4`:

- Left side rows 0-2 (21 switches): `L_SW1` through `L_SW21`.
- Right side rows 0-2 (21 switches): `R_SW1` through `R_SW21`.
- Left Adjust key: `L_SW28` (156 degrees becomes -24 degrees).
- Right Adjust key: `R_SW28` (-156 degrees becomes +24 degrees).

Row 3 alphas (`L_SW22`-`L_SW27`, `R_SW22`-`R_SW27`) and the rest of the thumb cluster
(`L_SW29`-`L_SW32`, `R_SW29`-`R_SW32`) already read 0 or a non-self-inverse angle in the
source PCB and are untouched. The keymap bindings are byte-identical to `pinky4`'s.

## Dropped Tier 1 Data

`pinky4-handwired` is Tier 2 (hand-wired), not Tier 1 (PCB-backed): `sourceFormat` is
`manual`, not `kicad`. Per canonical spec Section 6.1 ("geometry ... May be empty object for
Tier 2", "assets ... May be empty object for Tier 2"), Section 6.7 ("Empty object `{}` for
Tier 2 boards"), Section 7's Tier 2 validation rule ("Everything else is optional and added
by the user in the application"), and the renderer contract's own load-time validation
(Section 9: Tier 1 requires `geometry.contours` and `assets.glbPath` present; Tier 2 requires
neither), this board ships `geometry: {}` and `assets: {}`. The source `pinky4` file's
`geometry.contours`/`geometry.dimensions`/`geometry.mountingHoles`/`geometry.mcus` are all
extracted from the physical `Pinky4.kicad_pcb` board outline, and `assets.left.glbPath`/
`assets.right.glbPath`/`assets.source.kicadPath`/`assets.source.stepPath` all point at PCB
mesh and source files -- none of it describes a hand-wired build with no fixed PCB shape, so
none of it is carried over. `hardware` (switch/thumb counts) and `peripherals` (the TRRS jack
placement) are not PCB-only in this sense and are carried over unchanged.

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
- left: L_pri+1_-1, L_pri_-3, L_pri_-2, L_pri_-1, L_pri_0
- right: R_pri+1_-1, R_pri_-3, R_pri_-2, R_pri_-1, R_pri_0
- primary left: L_pri_0
- primary right: R_pri_0
