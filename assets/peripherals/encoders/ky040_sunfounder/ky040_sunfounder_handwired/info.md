# Component: KY-040 SunFounder Breakout Encoder Socket, Hand-Wired

- **Author / Maintainer:** Mage
- **License:** MIT (Mage's own design)
- **Source:** Designed by Mage, STL dropped 2026-09-30 (`hand-wired_ec11_encoder_socket_V3.stl`)
- **Asset Origin:** Own design (printed part), STL from Mage's CAD, converted to GLB by `Scripts/part_convert/part_convert_run.py`

## Description
The printed socket a rotary key builds in the plate of a hand-wired board when the part is the KY-040 SunFounder
breakout module (an EC11 soldered on a small board with a pin header). Above the plate it is the EC11 hand-wired
socket (`sockets/ec11/ec11_handwired`): the same 20 x 20 body, the same chamfer start 5.0 above the underside, a
shallow recess under the plate for the encoder body, the 7.0 bushing hole and a round nut recess on top. Below
the slab it carries an L-shaped bracket that the breakout board is screwed to. Mage's calls (2026-09-30): the
module may use this socket or the standard EC11 hand-wired socket; a standard EC11 cannot use this one (the
bracket has no place for it).

## Included Asset Files
- `socket-ky040-sunfounder-handwired.stl` -- Mage's source, binary STL, millimetres, Y-up (the hand-wired part
  above y 0, y 0 to 8.0; the bracket below, down to y -5.75). Renamed from `hand-wired_ec11_encoder_socket_V3.stl`.
- `socket-ky040-sunfounder-handwired.glb` -- what the plate code loads: millimetres, Z up, scene root at identity,
  one closed welded mesh (positions welded at 1e-4 mm). Converted with
  `.venv/bin/python -m Scripts.part_convert.part_convert_run socket-ky040-sunfounder-handwired.stl socket-ky040-sunfounder-handwired.glb --top-at 0 --shift-z-mm -5.0`.
  Frame change: STL (x, y, z) becomes (x, -z, y); z 0 is the bottom of the top chamfer. 24825 vertices, 49650
  triangles, 0 edges not used twice, volume 2944.5 mm3, bounds x -10.913..10, y -10..11.824, z -10.75..3.

## How the KY-040 module sits in it (Mage, 2026-10-01, from the printed socket and the real module)
- The two threaded inserts (the "screw pockets" below, x -8.5 and +5.5, y +8.704, in the NORTH bar) take the board
  screw: the module is aligned by its mounting holes, and the board edge that carries them lies under the north
  bar. The module is turned so that its pin header points WEST and its three-pin row is on the EAST side, in the
  open (the part's GLB carries that turn; see `encoders/ky040_sunfounder/info.md`).
- The bars rest on the board's top face (they touch). The module is held by ONE screw through the board into an
  insert, plus a washer and a nut on the bushing's threaded neck pulling it to the socket's face. KY-040 boards come
  in two versions by manufacturer; this socket matches Mage's board (holes 14.0 apart), the downloaded model is
  the other version (holes 17.0 apart), so only one hole lines up with an insert. That is expected.
- Seat add for this socket: **-0.30** (GLB z to plate z). The bracket underside is z -10.75 and the module's board
  top is -10.45 at the generic hand-wired seat, so the board meets the bracket 0.30 before the body top reaches the
  recess ceiling; seated against the bracket the module sits 0.30 lower: board top -10.75, body top -4.30,
  bushing top 2.70, pin tips -14.45. There is no field for a seat add in the catalog data;
  it is recorded in this file and in the part's `info.md`. (The plain EC11 hand-wired socket keeps the generic
  seat, add 0.00.)

## Seat rule (Mage, 2026-09-30)
The bottom of the chamfer aligns to the top of the faceplate: local z = 0 is the plate's top face. The hand-wired
part stands 3.0 above the plate and its underside is 5.0 below it (z -5.0, where the bracket begins); the bracket's
lowest face is z -10.75, that is 10.75 below the plate's top. The axis of the bushing hole is x = y = 0. The plate
needs a hole only for the 20 x 20 body; the bracket sits under the slab.

## Measured dimensions (from the STL, 2026-09-30; GLB frame)
- Hand-wired part above z -5.0: 20.0 x 20.0 in plan, vertical sides to z 0, then the same taper as the EC11 socket
  (chamfer start measured: half width 10.000 at z -0.001 and +0.0005, 9.983 at +0.05, 9.900 at +0.3; top
  face rounded, half width 8.42 at z +2.99).
- Bottom recess for the module's encoder body, z -5.0 to -4.0: 12.5 x 12.5 (square, corners rounded; nothing else
  measured), against the EC11 socket's 12.5 x 14.3.
- Plate, z -4.0 to 0: bushing hole 7.00 across (round, centred on x = y = 0), with a relief that flares to 7.4 over
  z -4.0 to -3.6 at the recess ceiling and to 7.5 at the nut-recess floor.
- No lug slot. The EC11 socket has one (2.2 wide at y -5.7 to -6.95); this socket has none anywhere above z -5.0
  (sections of the STL at z -4.9 to +2.9). The KY-040 model has no lug either (see the part's `info.md`).
- Nut recess: round, 14.0 across, z 0 to +3.0; floor at z 0, floor-edge fillet about 0.5.
- Bracket (Y up in the GLB: the bars are on the north and west sides, opposite the side where the EC11 socket has
  its slot). Two bars, both flaring outward as they go down (a foot): a bar along the west edge, x -10.0 to -7.5
  at the slab and -10.9 to -7.7 at the bottom, from y -8.1 to +6.6 at the slab narrowing to y -3.0 at the bottom
  end; and a bar along the north edge, y +6.6 to +10.0 at the slab and +6.6 to +11.8 at the bottom, across the whole width
  (x -10.9 to +8.0). Overall 20.9 x 21.8, bottom flat at z -10.75.
- Two screw pockets open from the bracket's underside into the north bar, centred x -8.5 and +5.5, y +8.704: 3.1
  across at the mouth (z -10.75), 2.75 across from z -10.6 up to z -8.0, narrowing to 2.0 across by z -7.3 and ending
  at about z -7.0 (blind, open from below).

Where these differ from earlier notes (the lug slot "on the same side"; screw pockets "about 2 mm
across"), the STL is authoritative: there is no slot, and the pockets are 2.0 to 3.1 across.
