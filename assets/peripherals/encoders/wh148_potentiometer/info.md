# WH148-B Rotary Potentiometer

The WH148-B single-turn rotary potentiometer with a threaded bushing, a 6 mm shaft and three solder terminals.
Family id `wh148_potentiometer`. It takes one socket: `sockets/wh148_potentiometer/wh148_handwired`.

- **Author / Maintainer:** Ludvig Broomé (@LudvigBroome), the model ("Potentiometer 3D Model (STP)", https://www.printables.com/model/360175-potentiometer-3d-model-stp: "Model completely designed by me")
- **License:** CC BY-NC 4.0 (Attribution-NonCommercial, as the Printables page states)
- **Model in the app:** none. The model above is NonCommercial and is kept outside the repository; the part is not drawn, its socket is, and its recorded bounds (`modelBoundsMm`, the model's own) give its room under the plate.
- **Source:** Broomé's `Potentiometer.stp` (Creo, 2023-01-06), in skemma; `switch-wh148.glb` is converted from it, stood up (its axis was along -y), a half turn about the axis, then centred on its round can (x = y = 0) with the can's top at z -1.90 where the earlier model's was. A visual reference: a slightly slimmer can (16.5 mm) than the earlier model's (16.9 mm), whose source was never recorded and which is replaced. The two STEPs and renders below are that earlier model's, kept in skemma
- **Asset Origin:** Sourced (open license)

## Description
A part the app draws as a rotary key (`kind: "encoder"`; the family says it is a pot). Both STEPs carry the same
two solids, the base (can, flange, boss, lug, bushing, terminals) and the shaft ("Knob"), both in one dark grey.

## Included Asset Files
- `switch-wh148-b.step` -- "WH148 b Potentiometer.step" renamed. Bushing modelled as a plain cylinder. 1968
  triangles in the base. THE ONE THE GLB IS BUILT FROM.
- `switch-wh148-ph1-modeled.step` -- "WH148 PH1 Single-Joint Potentiometer Modeled.step" renamed. The same part
  with a modelled thread on the bushing (crest radius about 3.45, root about 3.02); 4220 triangles in the base.
  Identical bounds to the plain one (x -8.45..8.45, y -17.7..8.45, z -7.1..16.8), so it was not chosen: the
  thread cannot be seen at plate scale and the plain bushing has the same crest radius.
- `wh148-render.png`, `wh148-render-modeled-threads.png` -- the two renders ("Potentiometer.png" and "Potentiometer
  Modeled Threads.png"), one per STEP.
- `switch-wh148.glb` -- what the viewport draws. Converted from `switch-wh148-b.step` by
  `.venv/bin/python -m Scripts.part_convert.part_convert_run` with `--shift-z-mm -5.5`: millimetres, Z up, scene root at identity, two materials (base dark grey, shaft light grey).
  3550 vertices, 3634 triangles, 0 edges not used twice. Bounds x -8.442..8.45, y -17.7..8.45, z -12.6..11.3.

## Frame (GLB)
The STEP is already Z-up with its axis at x = y = 0 (shaft +-2.9, bushing +-3.45): no axis change, no yaw. z is
shifted by -5.5 so that the boss top (STEP z 2.0) lands on the socket's pocket ceiling (z -3.5): the seat add for
`socket-wh148-handwired` is 0.0. The terminals run south (-Y) and the anti-rotation lug is on the west (-X) side,
which is where the socket's tail and slot are (yaw 0).

## Seat numbers (GLB z, mm) [measured from the STEP]
| Feature | z |
| :-- | --: |
| Can underside (round, r 8.2, rounded edge) | -12.6 |
| Can top / flange underside | -5.5 |
| Flange top (round r 8.45, flats at y +-5.5) | -4.0 (flange 1.5 thick) |
| Boss top (round, r 5.5; on the socket's pocket ceiling) | -3.5 |
| Lug top (x -8.45 to -7.25, y +-1.4, rising from the flange top) | -1.9 |
| Bushing top (radius 3.454) | 3.0 (bushing 6.5 above the boss top) |
| Shaft bottom / top (radius 2.9, detached, 0.1 above the bushing) | 3.1 / 11.3 |
| Terminal tabs (three, centred about x 0 and +-5.0 near the can, running south to y -17.7, x within +-6.75) | -7.4 to -7.0 at the tips |

- Lowest point of the part: -12.6 (the can underside); the terminal tabs are at -7.4 and above.
- Footprint: x -8.45 to 8.45, y -17.7 (terminal tips) to +8.45; the can is round r 8.2.

## Measured vs inferred
Measured from the STEP (occt-import-js section, 2026-09-30): all dimensions above. Inferred: the yaw (the lug and
the terminals line up with the socket's slot and tail at yaw 0); that the part on the market matches this model
(the bushing's 6.9 diameter and the lug position were not checked against a datasheet or calipers).
