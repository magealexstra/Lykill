# Component: AKNES AK207 TMR Joystick

- **Author / Maintainer:** Mage (the module model and the `_NV` mount are his own; confirmed 2026-11-02)
- **License:** MIT
- **Source:** Mage's storehouse drop, 2026-11-01 (`aknes_ak207_tmr_joystick_NV2.stl`, `aknes_ak207_tmr_joystick_mount_NV5.stl`)
- **Asset Origin:** STLs converted to GLB by `Scripts/part_convert/part_convert_run.py`

## Description
The AKNES AK207 two-axis thumb joystick with TMR (tunnel magnetoresistance) sensing, in its printed mount. The mount
is a 30 x 30 x 7.01 mm plate set in the faceplate (or a wall) as its band; the module is pushed into it from below, its
dome coming up through the mount's 19.5 mm round opening and its flange and ears on the mount's two shoulders; the
module's two ear screws go up into the mount's two 2.0 mm pilot holes.

## Included Asset Files
- `aknes_ak207_tmr_joystick_NV2.glb` -- the module: `--top-at 5.36 --shift-x-mm 1.205 --shift-y-mm 0.9346`. The stick's
  axis on x = y = 0, the flange's top face at z 0, the stick up +z. 6116 triangles.
- `aknes_ak207_tmr_joystick_mount_NV5.glb` -- the mount: `--top-at 0.2 --shift-x-mm 1.205 --shift-y-mm 0.9346`. Its
  outer face at z 0, the stick's axis on x = y = 0, the plate down to z -7.01. 4334 triangles.
- `*.stl` -- the two models as dropped, unedited.
- `*.thumb.png` -- the picker's images, one for the module and one for the mount.
- `dimensions.json` -- the part record and every figure read off the two models (`measuredMm`).

## The seat (read off both models, the module moved against the mount by intersection)
- The module's flange top (its model's z 0) against the mount's flange pocket ceiling (z -1.5): `seatFaces` in
  `dimensions.json`. The module's ears' top meets the body pocket's ceiling (z -5.01) at the same lift. Pushed up the
  mount's axis from below, the two models do not intersect until the flange meets its shoulder.
- In plan the stick's axis stands on the mount's opening, both on x = y = 0; the module may slide 0.06 to 0.16 mm in
  plan before the models meet (the models carry no print tolerance).

## Measured (the GLB frame)
- Module: x -11.30 to 13.38, y -10.59 to 13.41, z -5.36 to 8.09: ears 24.67 x 15.35 (z -5.36 to -3.51), body 19.0 x
  15.35, flange 21.17 across with its key tab, dome 19.0 across, shaft 3.0, thumb cap 17.5 across.
- Mount: 30.0 x 30.0, z -7.01 to 0; stick opening 19.5 across (z -1.5 to 0); flange pocket 22.43 x 24.24 (z -5.01 to
  -1.5); body pocket 25.55 x 24.24 (z -7.01 to -5.01); two 3.0 mm blind fixing holes, 4.0 mm deep, from the underside
  at (-9.7, 12.0) and (-8.7, -10.7).
