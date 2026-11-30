# KY-040 SunFounder Breakout Rotary Encoder

The KY-040 module: an EC11-style rotary encoder with push switch soldered on a small breakout board with a
five-pin header. Family id `ky040_sunfounder`. It takes the standard EC11 hand-wired socket
(`sockets/ec11/ec11_handwired`) or the breakout socket (`sockets/ky040_sunfounder/ky040_sunfounder_handwired`).

- **Author / Maintainer:** horfee, the encoder body drawn (the EC11 of `encoders/ec11_rotary`, from his fork of KiCad's 3D library)
- **License:** CC-BY-SA 4.0 with the KiCad library exception (`LICENSE-KiCad-3D.md` in this folder)
- **Source:** `switch-ky040.glb` is the EC11 part's model turned a quarter (its three-pin row east, as the KY-040's) and set
  with its body top at z -4.0, the KY-040's seat; the breakout board, header and resistors are not drawn. The earlier
  KY-040 model (a SolidWorks assembly with Czech part names, no author and no license) is kept in skemma with its
  SolidWorks parts and photos. The figures and the frame notes below describe that earlier model and the KY-040 board;
  the sockets and the seat read them, not the model
- **Asset Origin:** Sourced (open license)

## Description
The encoder is 20 pulses per revolution with a 20 mm shaft (the assembly's name reads "Rotacni enkoder s
tlacitkem, 20 pulzu/ot." in Czech). The STEP is an assembly of 34 solids, unnamed and all one grey: the encoder
(body, bushing with a modelled thread, shaft, five pins), two hex nuts with two washers on the bushing, the board,
a right-angle five-pin header, and three SMD resistors under the board.

## Included Asset Files
- `switch-ky040.step` -- the source assembly (renamed from the non-ASCII drop). Y-up, millimetres, shaft axis at
  STEP x 2.15, z -2.3, board underside at y 0.
- `switch-ky040.glb` -- what the viewport draws. Converted from the STEP by `Scripts/part_convert/part_convert_run.py` with the 90 degree
  clockwise turn (see Frame). The full command (run from the repo root; `--drop-solid` is repeated per solid):

  ```
  .venv/bin/python -m Scripts.part_convert.part_convert_run \
    assets/peripherals/encoders/ky040_sunfounder/switch-ky040.step \
    assets/peripherals/encoders/ky040_sunfounder/switch-ky040.glb \
    --y-up --yaw-deg -90 --shift-x-mm -2.3 --shift-y-mm 2.15 --shift-z-mm -11.95 \
    --drop-solid 5 --drop-solid 6 --drop-solid 7 --drop-solid 8
  ```

  Six materials: grey `b0b0b0` (the STEP's own colour: encoder body, bushing, shaft; solids 0, 1, 2, 4, left
  uncoloured), board green `2a6e3f` (solid 9), header plastic black `1e1e1e` (10, 13, 16, 20, 21), gold `c9a64d`
  (the five encoder pins as solid 3, the five header pins and the five solder joints), resistor bodies dark
  `2b2b2b` (25, 28, 31), resistor ends silver `c0c0c0` (26, 27, 29, 30, 32, 33). The four nut and washer solids
  are dropped (the socket's own recess and the user's nut supply them). Millimetres, Z up, scene root at identity.
  14026 vertices, 13192 triangles, bounds x -20.07..10.7, y -7.35..11.65, z -14.15..16.0 (the same counts per
  colour as the yaw-0 file; only x and y moved). The edges-not-twice count (250) is solids that touch and do not
  share vertices; it is not a defect of any one solid. The colour values were recovered from the materials of the
  yaw-0 GLB and checked by per-colour triangle counts (they match).
- `ky040-photo-1.jpg`, `ky040-photo-2.jpg` -- the two photos that came with the drop.
- `ky040-encoder-assembly.sldasm`, `ky040-m495-encoder-with-button.sldprt`, `ky040-pin-header-right-angle-2p54.sldprt`,
  `ky040-smd-resistors.sldprt` -- the SolidWorks sources the STEP was exported from (renamed to ASCII, unread here;
  no SolidWorks on this machine).

## Frame (GLB)
The shaft and bushing axis is x = y = 0. z 0 is the plate's top face at the generic hand-wired seat: the encoder's
body top sits on the recess ceiling of the plain EC11 hand-wired socket (z -4.0), so the seat add is 0.0 there. The
breakout socket takes a different seat (see Seat add below).

Orientation (Mage, 2026-10-01, from his printed socket and the real module): the module is aligned by its two
board MOUNTING HOLES, not by a notch or lug (the part has none). The board edge that carries the two mounting
holes lies under the bracket bar that carries the two threaded inserts, which is the NORTH bar of the breakout
socket. From the STEP as it first came out of the Y-up to Z-up change (the old "yaw 0", where the holes were on the
west edge), the model is turned 90 degrees CLOCKWISE seen from above: (x, y) becomes (y, -x), done by
`--yaw-deg -90` with the shifts rotated the same way (old -2.15, -2.3 become -2.3, +2.15). The board's long side
now runs west-east, the mounting-hole edge is the north edge (y +11.65), the pin header points WEST, and the
encoder's three-pin row is on the EAST side (x +7.65), in the open.

## Seat numbers (GLB z, mm, generic hand-wired seat) [measured from the STEP; z unchanged by the turn]
| Feature | z |
| :-- | --: |
| Board underside | -11.95 |
| Board top face = body underside | -10.45 (board 1.5 thick) |
| Body top face (on the plain EC11 hand-wired socket's recess ceiling) | -4.0 (body 6.45 tall) |
| Bushing top | 3.0 (bushing 7.0 above the body top) |
| Shaft top | 16.0 |
| Encoder pin tips (five pins through the board) | -14.15 |
| Header pin tips (down) / header pin runs (top) | -13.45 / -5.65 |
| Header plastic | -10.45 to -7.95 |
| SMD resistor undersides | -12.7 |
| Dropped nuts and washers (for the record) | nut -2.7 to -0.6, washers -0.4 to 0.0 and 0.1 to 0.5, nut 0.6 to 2.7 |

### Seat add per socket (GLB z to plate z)
| Socket | Seat add | Why |
| :-- | --: | :-- |
| `ec11/ec11_handwired` (plain EC11 hand-wired) | 0.00 | body top on the recess ceiling (z -4.0); the GLB is already at this seat |
| `ky040_sunfounder/ky040_sunfounder_handwired` (breakout) | **-0.30** | the bracket's bars come down onto the board's top face. The bracket underside is z -10.75; with this model the board top (-10.45) meets it 0.30 before the body top reaches the ceiling, so the module sits 0.30 lower: board top -10.75, body top -4.30, bushing top 2.70, shaft top 15.7, pin tips -14.45 |

The -0.30 is NOT baked into the GLB: the same file goes in both sockets. There is no field for a seat add in the
catalog data (`ui/src/data/peripheralCatalogData.json` carries none), so the add is recorded here and in the breakout socket's `info.md` only; the code that places the part
in a socket has to read it from these files.

- Lowest point of the part: -14.15 (the encoder pins; -14.45 in the breakout socket). Lowest without pins: the
  resistors, -12.7; the board -11.95.
- Body: 12.0 (X, -6.0 to 6.0) x 11.7 (Y, -5.85 to 5.85), side tabs to y +-6.15 near z -9; bushing radius 3.34
  (modelled thread); bore and shaft 4.0 across up to z about 3.35, 6.0 across above it (round, then a flat at
  x -1.15, on the WEST side, over the top part of the shaft). No lug anywhere on the body (sections at every
  height).
- Board: 26.0 (X, -15.3 to +10.7) x 19.0 (Y, -7.35 to +11.65), 1.5 thick, plain rectangle (no corner radius), two
  3.0 mounting holes on the NORTH edge at y +9.15 (2.5 in from it), x +6.2 and x -10.8 (17.0 apart), five 0.8 pin
  holes for the header at x -12.8 (y +4.61 to -5.55 at 2.54 pitch).
- Encoder pins: three on the EAST side at x +7.65 (y +2.54, 0.0, -2.54) and two on the WEST side at x -7.65
  (y +2.5, -2.5). This is the opposite of the EC11 model, where the three-pin row and the lug are south.
- Header (pin header on the WEST): five pins at y +4.61, +2.07, -0.47, -3.01, -5.55, plastic block 12.7 long
  (y -6.82 to +5.88) at x -14.07 to -11.53, pins running west to x -20.07 and down through the board to z -13.45.

## Mount (Mage, 2026-10-01)
- KY-040 boards come in two versions by manufacturer. The breakout socket matches Mage's board; this downloaded
  model is the other version: its mounting holes are 17.0 apart, the socket's threaded inserts 14.0 apart (insert
  centres x -8.5 and +5.5, y +8.704, the "screw pockets" of the socket's north bar). That is expected and fine.
- The mount takes ONE screw through the board into an insert (the model's hole at x +6.2, y +9.15 lands 0.70 east and
  0.44 north of the insert at x +5.5, y +8.704), plus a washer and a nut on the threaded neck that pull the module
  to the socket's face. One hole lining up is correct: do not move the second hole and do not move the axis (the
  bushing axis stays x = y = 0).
- The bracket's bars rest on the board's top face (they touch; hence the -0.30 seat add above). The west bar
  (the short one) rests on the board beside the header, east of the header plastic; the three encoder pins on the
  east side are under no bar.

## Fit (2026-10-01, raster sections at 0.1 mm cells; clearance, negative = interference)
Breakout socket at the -0.30 seat: no overlap anywhere (body 0, board 0, encoder pins 0, header plastic 0, header
pins 0). Board top touches the bracket underside (z -10.75, about 96 mm2 of contact). Body in the recess: 0.25 per
side in x, 0.40 per side in y. Bushing r 3.34 in the 3.5 hole: 0.16 radial. Header plastic 0.7 from the west bar,
header pins 1.7. The nearest approach is the west encoder pins against the west bar's inner face: 0.04, in
practice touching. Plain EC11 hand-wired socket at seat 0: nothing meets (the socket ends at z -5.0; the board
is at -10.45 and below).

## Measured vs inferred
Measured from the STEP (occt-import-js section, 2026-09-30): all dimensions above; the turned numbers are the
yaw-0 numbers mapped by (x, y) to (y, -x) and checked against the new GLB's bounds. Given by Mage (2026-10-01,
from his printed part and photos, not inferred): the orientation (mounting-hole edge under the insert bar, header
west, three-pin row east), the one-screw-and-neck-nut mount, the two board versions, and that the bars rest on the
board. Inferred: that the SolidWorks files match the STEP (not opened).
