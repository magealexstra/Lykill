# Component: WH148-B Potentiometer Socket, Hand-Wired

- **Author / Maintainer:** Mage
- **License:** MIT (Mage's own design)
- **Source:** Designed by Mage, STL V3 dropped 2026-10-01 (`hand-wired_WH148_B_socket_V3.stl`); it replaces the V2
  drop of 2026-09-30 (`hand-wired_WH148_B_potentiometer_socket_V2.stl`), whose lug slot was the older one. V3 is the
  version Mage printed and tested with the pot. Only the lug slot differs between the two.
- **Asset Origin:** Own design (printed part), STL from Mage's CAD, converted to GLB by `Scripts/part_convert/part_convert_run.py`

## Description
The printed socket a rotary key builds in the plate of a hand-wired board when the part is the WH148-B
potentiometer (family `wh148_potentiometer`). The pot mounts from below: its flange and boss sit in a round
pocket in the underside, its threaded bushing passes through the plate, and its terminals run out the south side
through a tail of the pocket. A slot in the pocket ceiling takes the pot's anti-rotation lug on the west side.
This socket is 20 x 31 in plan and 5.0 tall; it has no chamfer and no nut recess.

## Included Asset Files
- `socket-wh148-handwired.stl` -- Mage's source, binary STL, millimetres, Y-up (y 0 to 5.0, x -10 to 10, z -10 to
  21). Renamed from `hand-wired_WH148_B_socket_V3.stl`.
- `socket-wh148-handwired.glb` -- what the plate code loads: millimetres, Z up, scene root at identity, one closed
  welded mesh (positions welded at 1e-4 mm). Converted with
  `.venv/bin/python -m Scripts.part_convert.part_convert_run socket-wh148-handwired.stl socket-wh148-handwired.glb --top-at 0 --shift-z-mm -5.0`.
  Frame change: STL (x, y, z) becomes (x, -z, y); the pot's long side (STL z up to +21) becomes -Y (south). 32695
  vertices, 65390 triangles, 0 edges not used twice, volume 1982.6 mm3, bounds x -10..10, y -21..10, z -5..0
  (V3, converted 2026-10-01).

## Seat rule (a datum Mage names)
This socket has no chamfer: the outline is a constant 20 x 31 from the underside to the top face (sections of the
STL at y 0.1 to 4.999 all give the same 9-point outline). So the datum is the top face: local z = 0 is the top
face, the same z 0 as the plate's top face, the socket's body hangs 5.0 below it (z -5.0 to 0) and nothing stands
above it. The vertical side face the plate stitches to is the whole body, z -5.0 to 0. The bushing hole's axis is
x = y = 0 (hole loop centred to 0.000 in x and in STL z). If Mage names a different datum the GLB is re-converted
with another `--shift-z-mm`.

## Measured dimensions (from the STL, 2026-09-30; GLB frame)
- Body 20.0 (X) x 31.0 (Y, -21 to +10), z -5.0 to 0. The pot's axis sits 10 from the north and west edges and 21
  from the south edge.
- Bottom pocket for the pot's flange, z -5.0 to -3.5: a round pocket 19.0 across about the axis (x -9.5 to 9.5, y
  -9.5 to +9.5) plus a tail to the south (y -5 to -18.0, 16.0 wide, x -8.0 to 8.0; the tail's ceiling is at z
  -2.5, 1.0 above the round pocket's, and its walls slope in to 15.4 across at the ceiling). Open to the underside.
- Plate: bushing hole 7.00 across (round, z -3.5 to 0), with a relief flaring to 7.56 at the ceiling (z -3.5)
  and blending into the hole by z -2.6.
- Lug slot on the -X (west) side (V3, read 2026-10-01 from the vertices that differ from V2): x -8.75 to -7.0 (1.75
  wide), y +-1.75 (3.5 across), ceiling at z -1.75, open to the pocket below (the same lead-in at its mouth). V2's
  was x -9.25 to -7.5, y +-1.375, ceiling -2.0: V3 moved it 0.5 toward the axis, widened it 0.75 and deepened it
  0.25. The walls are the ceiling loop (x -8.565 to -7.185, y +-1.565) plus the corner fillet V2 has (0.185); the
  ceiling height is exact. Against the pot model's lug (x -8.45 to -7.25, y +-1.4, top -1.9): 0.30 clear at the
  outer end, 0.25 at the inner end, 0.35 each side, 0.15 over the top. V2 interfered (inner end -0.25, sides -0.025,
  top -0.10; the 1101 Task 1 report).
- Top face z 0: flat 20 x 31 with a shallow annular groove about the hole: the hole mouth flares to 7.8 across at
  z 0 (7.3 at z -0.1), and a groove 11.2 to 16.3 across at the top (11.8 to 15.7 across at z -0.2) runs about
  0.2 to 0.5 deep (its floor lies between z -0.5 and -0.2, rim chamfered), leaving a ring 7.8 to 11.2 across at
  full height between hole and groove. This is what sections at z -0.5 to -0.01 show; it is presumably a nut seat.

## Measured vs inferred
Every number above is measured from slices of the STL. The use of the ring pattern as a nut seat, and the pocket
tail as the terminal run, are inferred from the pot's model (`encoders/wh148_potentiometer/info.md`).
