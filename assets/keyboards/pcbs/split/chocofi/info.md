# Keyboard PCB: chocofi

- **Author / Maintainer:** pashutk
- **Repository URL:** https://github.com/pashutk/chocofi
- **Commit SHA:** 4456335ce10c0ae95e41ed73a29344465f504576
- **Branch:** main
- **License:** CERN-OHL-P-2.0
- **Staged Category:** split
- **Staged Date:** 2026-09-05
- **Bodies:** split
- **Native Hand:** left
- **Source Halves:** one
- **Ingestion Status:** supported
- **Switch Compatibility:** Choc V1
- **Total Keys:** 36

## Source Files

The files named here (the `qmk/` folder, the VIA, Vial, QMK and KLE files, the upstream README) are not in this
repository: the app reads none of them. They are kept in the project's sources store, in this board's folder, and the
paths on this page are relative to that folder.
- **KiCad PCB:** `chocofi.kicad_pcb`
- **Keymap Source:** `qmk/keymaps/default/keymap.c`
- **QMK Reference:** `qmk/keyboard.json` and the keymap above, picked up by the import on 2026-10-12 from the board's sources folder
  (`crkbd/r2g/keyboard.json`, `crkbd/keymaps/default/keymap.c`; QMK firmware, GPL-2.0-or-later).

## License Notes

CERN Open Hardware Licence Version 2 - Permissive, established from the upstream
`LICENSE.txt` (unmodified CERN-OHL-P text, added by commit
`7fce89f7734e740779f05d8ccd0215602c2ab4f6`, 2022-04-05). The recorded PCB commit postdates
the license commit, so the harvested file is covered.

GitHub's license detector reports NOASSERTION for this repository. That is a detector
limitation, not an absent license -- CERN-OHL is outside GitHub's classifier set and the
file is named `LICENSE.txt`. Do not read NOASSERTION as unlicensed.

No copyright line exists upstream. `LICENSE.txt` carries no licensor notice and the README
has none. CERN's own copyright claim over the licence text is boilerplate and is not
chocofi's copyright holder. Attribution string: `pashutk -- https://github.com/pashutk/chocofi`.

## Open Provenance Questions

Two items recorded 2026-09-18, both UNRESOLVED and both requiring a human judgment rather
than further research. Neither affects this board's own declared license.

1. **Upstream lineage.** This PCB's title block reads `(title "Corne Light") (date
   "2018-12-26") (rev "2.1") (company "foostan")`, verified present in both the project and
   storehouse copies. Upstream's `pcb/` directory still ships `corne-light-cache.lib` and
   `corne-light-rescue.*`. The reading is that chocofi's KiCad project was started from
   foostan's Corne Light v2.1. Whether any obligation follows depends on what license Corne
   Light carried in December 2018, which has not been established -- `foostan/crkbd`'s
   LICENSE has been rewritten several times since, so its current CC-BY-4.0 is not evidence
   of the 2018 state.

2. **Embedded third-party footprint.** `keyswitches:Kailh_socket_PG1350_reversible` appears
   18 times in this file and originates from `daprice/keyswitches.pretty`, whose
   `LICENSE.md` states Creative Commons Attribution-ShareAlike 4.0 International.
   ShareAlike is reciprocal. Footprint libraries used by this board: `keyswitches:`
   (CC-BY-SA-4.0), `kbd:` (MIT, Copyright (c) 2020 foostan), `foostan:` (untraced),
   `Buttons_Switches:` (KiCad standard library).

## Key count correction 2026-09-18

`Total Keys` was `20`, which the source contradicts. Measured by centre-post drill coincidence the board carries **18** switch positions in its KiCad file (split, 18 per half), for a whole-keyboard total of **36**.

The previous figure was a placeholder carried in at staging, not a count. `Total Keys` records the complete keyboard, not the source file's share of it.

## Anatomical Columns

### left
- col 1: pi
- col 2: ri
- col 3: mi
- col 4: po
- col 5: xpo

### right
- col 1: pi
- col 2: ri
- col 3: mi
- col 4: po
- col 5: xpo

## Thumb Cluster
- left: L_SW16, L_SW17, L_SW18
- right: R_SW16, R_SW17, R_SW18
