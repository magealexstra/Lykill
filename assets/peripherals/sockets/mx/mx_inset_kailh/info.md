# Component: MX Inset Kailh Socket (hand-wired and PCB)

- **Author / Maintainer:** Mage (drawn by hand)
- **Asset Origin:** Original design, 2026-10-07
- **License:** MIT (Mage's own design)
- **Source:** Mage's own design, drawn for lykill
- **Curated Into Project:** 2026-10-07
- **For:** Kailh switches, whose shoulder lip is smaller on the sides than on the front and back (id `mx_inset_kailh`; `mx_inset_all` is for switches whose lip is even all round)

## Included Files

- `MX_inset_socket.stl` -- the drawing as delivered (Y up in the STL, y -5..0: the top face at 0, the body going down).
- `socket-mx_inset_kailh.glb` -- the app's model, made from the STL by `.venv/bin/python -m Scripts.part_convert.part_convert_run` (`--top-at 0`): millimetres, Z up, the top face at z 0.

## Measurements (2026-10-07, [MODEL], read off the GLB)

| Figure | Value |
| :-- | :-- |
| Footprint | 18.00 x 18.00 mm (x and y -9..9) |
| Depth | 5.00 mm (z -5.00 to 0.00) |
| Top opening | 14.50 x 15.75 mm, a recess 1.00 mm deep |
| Switch cutout | 14.00 x 14.00 mm from 1.00 mm under the top face down |
| Latch notch | begins 2.10 mm under the top face, 6.00 mm wide, 1.00 mm past the cutout wall, mouth closing at 4.50 mm |

## Rules

- MX only (no Choc standard takes it), on hand-wired and PCB boards. Its plate group is the MX group (parent `mx`, plate height 5.00).
- Datum: the switch is inset. Its shoulder (1 mm thick, its base the switch's z 0) sits in the 1 mm recess, so its base stands 1 mm below the socket's top face and its top is level with it (`seatAboveMm` -1, `switchSeatAboveSocketMm`). On a hand-wired board the socket's top face is the plate top, as with every socket.
- Pitch: any board the MX switch fits.
