# Keyboard PCB: contra

- **Author / Maintainer:** ai03
- **Repository URL:** https://github.com/ai03-2725/Contra
- **Commit SHA:** dcedabfb9a76fce003343e69575fef2859466459
- **Branch:** master
- **License:** MIT, per upstream README statement; no LICENSE file in repository
- **Staged Category:** unibody
- **Staged Date:** 2026-09-05
- **Bodies:** unibody
- **Native Hand:** none
- **Source Halves:** both
- **Ingestion Status:** supported
- **Switch Compatibility:** MX
- **Total Keys:** 48

## Source Files

The files named here (the `qmk/` folder, the VIA, Vial, QMK and KLE files, the upstream README) are not in this
repository: the app reads none of them. They are kept in the project's sources store, in this board's folder, and the
paths on this page are relative to that folder.
- **KiCad PCB:** `Contra.kicad_pcb`
- **Keymap Source:** `qmk/keymaps/default/keymap.c`
- **QMK Reference:** `qmk/keyboard.json` and the keymap above, picked up by the import on 2026-10-12 from the board's sources folder
  (`contra/keyboard.json`, `contra/keymaps/default/keymap.c`; QMK firmware, GPL-2.0-or-later).

## License Notes

The repository contains no LICENSE file. MIT is declared by the rights holder in their own
README ("...as expressed in the MIT license under which all of these PCBs are licensed"),
which is a primary-source declaration and is why this is recorded as established rather
than unresolved. The License field states the qualification rather than plain "MIT" so the
distinction is not lost on re-reading.

No upstream copyright line exists.

GitHub's license API returns null for this repository, consistent with the absent file.

Identity note: the local file has no `title_block` at all. The only attribution it carries
is the silkscreen string `"Contra PCB by ai03 Revision 2.0"` at `(at 204.7875 65.0875)`,
which appears at identical coordinates upstream. The file was re-saved by KiCad 9 during
ingestion, so byte matching was not possible.

## Key count correction 2026-09-18

`Total Keys` was `50`, which the source contradicts. Measured by centre-post drill coincidence the board carries **49** switch positions in its KiCad file (unibody). **48 of those are fitted**: `C_SW43` is the alternate single centred switch for the 2u spacebar and is never populated alongside `C_SW42`/`C_SW44`. `Total Keys` counts switches available for use, so it is **48** -- a 2u spacebar over two switches counts as two, and an unfitted footprint counts as none.

The previous figure was a placeholder carried in at staging, not a count. `Total Keys` records the complete keyboard, not the source file's share of it.

## Alternate Footprints
- C_SW43 -- alternate single centred switch for the 2u spacebar; C_SW42 and C_SW44 are fitted, one under each half of the cap
