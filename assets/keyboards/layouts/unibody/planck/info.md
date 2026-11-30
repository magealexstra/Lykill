# Keyboard: planck

- **Author / Maintainer:** OLKB (jackhumbert)
- **Repository URL:** https://github.com/qmk/qmk_firmware
- **Commit SHA:** 08c662f286ddfd12a985f57b584b02eca5af0ae6
- **Branch:** master
- **License:** GPL-2.0-or-later (key positions: QMK Firmware, keyboards/planck/rev1; keymap: layouts/default/planck_mit/default_planck_mit; Copyright 2023 QMK)
- **Staged Category:** unibody
- **Staged Date:** 2026-09-01
- **Bodies:** unibody
- **Native Hand:** none
- **Source Halves:** both
- **Ingestion Status:** supported
- **Total Keys:** 47

## Available Layout Formats
- **QMK/ZMK JSON:** `keyboard.json`
- **Keymap Source:** `qmk/keymaps/default_planck_mit/keymap.c`

## Topology evidence

A 4x12 ortholinear unibody with a single centred 2u spacebar switch (the 47-key MIT
population -- `Total Keys: 47`, matching this board's own already-ingested switch count,
not the 48-key full-ortho variant). One body, one coordinate space, one faceplate.
Carries no rotation and no centre gap.

## Matrix re-derivation, 2026-09-22

Originally ingested from a bare KLE example (`planck.json`, `adamws/kle-ng`) with no firmware
matrix; geometric row/col assignment mislabelled the 2u spacebar, so no keymap could bind.
Position source replaced by `keyboard.json`, promoted from `qmk/qmk_firmware`
`keyboards/planck/rev1/` (all revisions carry identical position data) and trimmed to the
47-key MIT population this board is built as (`Total Keys: 47`). **Declared rename:** its
`layouts` key is `LAYOUT_planck_mit` (upstream `LAYOUT_planck_1x2uC`, same data) because the
keymap reader matches macro names literally; the keymap is the community
`layouts/default/planck_mit` default, the only QMK keymap targeting this population. Switch
ids became `C_M{row}C{col}` now that a real matrix exists. The bare KLE is no longer in
the project.

## Where the source files are

The files named here (the `qmk/` folder, the VIA, Vial, QMK and KLE files, the upstream README) are not in this
repository: the app reads none of them. They are kept in the project's sources store, in this board's folder, and the
paths on this page are relative to that folder.

## License Notes

The author, repository, commit and license above are those of the files this board's key positions and keymap were
read from.
