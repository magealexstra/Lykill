# Component: One for All Hand-Wired Socket (universal)

- **Author / Maintainer:** Mage (drawn by hand)
- **Asset Origin:** Original design, 2026-10-07
- **License:** MIT (Mage's own design)
- **Source:** Mage's own design, drawn for lykill
- **Curated Into Project:** 2026-10-07

## Included Files

- `1_for_all_master_hand-wired_socket_parent.stl` -- the drawing as delivered, under Mage's filename (Y up in the STL, y 0..3: the face at 3 is the TOP). The folder was `MX_choc-V1_choc-V2_ks-33_master_handwired_socket_parent`; it is `one_for_all` here because a long mixed-case folder makes a bad catalog id.
- `socket-one_for_all.glb` -- the app's model, made from the STL by `.venv/bin/python -m Scripts.part_convert.part_convert_run` (`--top-at 3`): millimetres, Z up, the top face at z 0.

## Measurements (2026-10-07, [MODEL], read off the GLB)

| Figure | Value |
| :-- | :-- |
| Footprint | 18.00 x 18.00 mm (x and y -9..9) |
| Depth | 3.00 mm (z -3.00 to 0.00) |
| Opening | 14.00 x 14.00 mm from the top face down to 1.20 mm |
| Clip relief | 16.00 x 16.00 mm from 1.20 mm under the top face to the bottom |

## Rules

- Takes every switch standard the app has: MX, Choc V1 and Choc V2 (KS-33 is not a switch type in the app yet).
- Hand-wired only: offered on flat and sculpted hand-wired boards, never in PCB mode (not set up yet; the picker greys it there with the reason).
- Pitch: built for MX pitch (19.05 mm); offered only on a board whose pitch is 19.05 mm or more on both axes, never on a Choc-pitch board.
- Datum: the top face is the plate top, as with every socket; the switch's base sits on the plate (`switchSeatAboveSocketMm` 0).
- Plate height: its own band height, 3.00 mm.
