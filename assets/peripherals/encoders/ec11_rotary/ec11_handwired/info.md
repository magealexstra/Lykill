# Component: EC11 Encoder Socket, Hand-Wired

- **Author / Maintainer:** Mage
- **License:** MIT (Mage's own design)
- **Source:** Designed by Mage, 2026-10-26 (his second hand-wired socket, replacing the 2026-09-30 one)
- **Asset Origin:** Own design (printed part), STL from Mage's CAD, converted to GLB by `Scripts/part_convert/part_convert_run.py`

## Description
The printed socket an encoder key builds in the plate of a hand-wired board, in place of the ordinary switch socket.
The EC11 mounts from below: its body sits in a recess in the underside, its threaded bushing passes through the plate,
and the nut goes on from above in the round recess in the top face (the rounded hole is the top). The encoder's nub on
top of its body registers in the slot on the -Y (south) side of the recess ceiling.

## Included Asset Files
- `socket-ec11-handwired.stl` -- Mage's source (`socket_ec11_handwired_NV8.stl`), binary STL, millimetres, Y up.
- `socket-ec11-handwired.glb` -- what the plate code loads: millimetres, Z up, geometry only (no material, no colour),
  one closed mesh once welded. Converted with
  `ingestion/.venv/bin/python -m Scripts.part_convert.part_convert_run socket-ec11-handwired.stl socket-ec11-handwired.glb --top-at 1.77`.
  Frame change: STL (x, y, z) becomes (x, -z, y); z 0 is the top of the straight sides (STL y 1.77).

## Seat rule (Mage, 2026-10-26)
The band aligns with the top of the faceplate: local z = 0, the top of the socket's straight sides, is the plate's top
face. The socket reaches 8.30 mm below it and stands 1.26 mm above it. The encoder aligns by the nub on top of its body
in the slot of the recess ceiling, and by its bushing through the hole.

## Measured dimensions (from the GLB, 2026-10-26; z 0 = the plate's top)
- Body 20.0 x 20.0 in plan, z -8.30 to +1.26; straight sides from -8.30 to 0, then a taper to a top face about 17.8
  across.
- Bottom recess for the encoder body, z -8.30 to -6.30 (2.0 mm deep): 13.9 x 16.65 at the underside (a lead-in),
  12.6 x 15.3 at the ceiling.
- Bushing hole 8.0 across (round), through the plate between the recess ceiling and the nut recess.
- Nub slot on the -Y side: 2.3 (X) x 1.15 (Y), centred 6.14 from the axis, from the recess ceiling (-6.30) up to about
  -5.0.
- Nut recess: round, 14.5 across, from about -1.77 up to the top.
- Volume 2478.1 mm3.

## The EC11 in it (`../dimensions.json`, its `ec11_handwired` fit)
The body's top (-4.545 in the encoder's model) on the recess ceiling (-6.30): the encoder's origin 1.755 mm below the
plate's top. Checked by intersection of both models: the body (its convex hull), the nub and the bushing clear the
socket at zero overlap; the nub (1.9 x 0.7, 0.95 tall) sits centred in its slot, the bushing (r 3.5) has 0.5 mm all
round in the hole.
