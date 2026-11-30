# Keyboard: glofi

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
- **Total Keys:** 80

## Source

Glofi (Old Norse "glofi", glove) is an original design by Mage: a full-size split board of 80 keys, 40 a half,
made to be welled by the app's own medium hand preset. It is a hand-wired layout board with no PCB, drawn from nothing
else; no other keyboard's file, model or measurement was used.

Each half has six rows: a function row of 5 keys, a number row and three letter rows of 6 keys each, and a bottom
row of 5 keys (the function and bottom rows have no key over the inner index column). The thumb cluster is two rows
of three, below the bottom row, starting under the index column and running inward past the inner index column; it
stands at least 5 mm clear of every finger key in the flat board. The right half is the left half's mirror.

Keys sit on the 19.05 mm MX pitch, every key unturned. The columns are staggered up from the outer pinky column:
outer pinky 0, pinky 0, ring +5.0, middle +7.5, index +5.0, inner index +2.5 mm.

## Source Files
- **Keymap Source:** the board file's `keymap`: a plain QWERTY default of 80 QMK keycodes, written for this board.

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
- left: L_pri+1_0, L_pri+1_+1, L_pri+1_+2, L_pri_0, L_pri_+1, L_pri_+2
- right: R_pri+1_0, R_pri+1_+1, R_pri+1_+2, R_pri_0, R_pri_+1, R_pri_+2
- primary left: L_pri_+2
- primary right: R_pri_+2
