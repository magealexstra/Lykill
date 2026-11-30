# Component: HW-504 Joystick Module

- **Author / Maintainer:** Mage (the socket base and cap); Sisul Galog, the module model (his KY-023 Joystick Module, https://github.com/sisul01/FreeCAD-parts_library `electronic_parts/KY-023_Joystick-Module`)
- **License:** MIT (Mage's socket); CC BY-SA 4.0 (the module model: the library's `LICENSE`, copied here as `LICENSE-CC-BY-SA-4.0.txt`)
- **Source:** the module: `hw-504-joystick.glb` converted from Sisul Galog's `KY-023_Joystick-Module.step` with `Scripts/part_convert`, fitted onto the earlier module's place (a quarter turn, then a fine fit; its board top at z 0); the socket: Mage's `hw-504_joystick_socket_base.stl` and `hw-504_joystick_socket_cap.stl`. `hw-504_Default.STL` is the earlier module (Baco's GrabCAD model, no license), read by nothing
- **Asset Origin:** STLs converted to GLB by `Scripts/part_convert/part_convert_run.py`, 2026-10-17

## Description
The HW-504 two-axis thumb joystick (two 10k pots and a push switch on a 27 x 33.7 mm board) in Mage's printed socket.
The socket's base is set in the faceplate (or a wall) as its band; the module is screwed to it from below, its board
between the base's two rails and its top against the base's underside; the cap snaps on the base's lip over the stick's
dome.

## Included Asset Files
- `hw-504-joystick.glb` -- the module: `--top-at 2.25 --shift-x-mm -15.0 --shift-y-mm 22.06`. The stick's axis on
  x = y = 0, the board's top at z 0. 479720 triangles.
- `hw-504-joystick-socket-base.glb` -- the socket's base, the mount: `--top-at 11`. Its ledge (the band's top) at z 0.
- `hw-504-joystick-socket-cap.glb` -- the socket's cap: `--top-at 11`, in the base's frame as drawn (its underside on
  the ledge, z 0 to 5).

## The seat (Mage, 2026-10-17: the mating faces set it)
- Screw holes: the board's four 3.2 mm holes (x -11.35 and 8.35, y -14.35 and 11.8 in the GLB frame) stand on the
  base's four 4.2 mm holes, the same four places: the module is placed in plan by them, no turn.
- The board's top (its model's z 0) against the base's underside between the rails (z -10): `seatFaces` in
  `dimensions.json`. The board is 1.0 thick in the model, the rails 1.0 deep and 28.0 apart (the board 27.0).

## Measured (the GLB frame, read 2026-10-17)
- Base: 36 x 36, z -10 to 0 (the band), a lip 31.5 square to z 1.005; the rails x -18 to -15.5 and 12.5 to 18, z -11
  to -10. The pocket over the board fits the pots and the gimbal (x -15.25 to 12.27, y -12.48 to 10.63).
- Cap: 35 x 35, z 0 to 5; its opening follows the stick's dome (23.2 across at z 4.5).
- Module: x -15 to 12.5, y -16.85 to 22.06, z -2.25 (pins) to 31.0 (the thumb cap's top).
- The module's right-angle header (x -7.35 to 5.35, y 13.0 to 15.6, its pins out to y 22.06 at z about -6.5 once
  seated) stands in the base's solid frame: the base has no pocket for it.
