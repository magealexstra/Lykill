# KF128 2.54 mm terminal block

The KF128 family of 2.54 mm pitch screw terminal blocks, 2 to 16 pins, a PCB add-on: an attachment on the face of a PCB
with no mount of its own. One part with twelve variants, one per pin count (2 to 10, 12, 14, 16).

- **Model:** none drawn. The dropped model family (KF128-2.54, FreeCAD exports with no author and no license) is kept in
  skemma with its GLBs, pictures and two drawings. The part's figures were read off it and still give each size's pads,
  box and cut.

Files: `KF128-2.54-<N>P.step` (the models as dropped, one per pin count), `kf128_2p54mm_<NN>p.glb` (the app's GLBs, each
STEP as it is: mm, the file's own axes and place, flat normals, no colour, no simplifying), `KF128-2.54_size.png` (the
family drawing), `KF128-2.54_family.png`. The STEPs came in a `step_files/` folder, moved up beside the GLBs.

## Dimensions from the STEPs (mm, 2026-10-17)

- The same in every pin count: the body z 0 to 8.5 (the PCB face is its underside, z 0), y -3.3 to 3.0 (6.3 deep), the
  pins standing below it to z -3.5; pin n at x (n - 1) x 2.54, y 0, the first on the STEP's origin.
- The body spans x -1.47 to (pins - 1) x 2.54 + 1.47 (the drawing: Px2.54 + 0.40 long). From 4.01 (2 pins) to 39.57 (16).
- The drawing adds the holes: 1.30 across at the 2.54 pitch.
- The STEP does not number its pins; pin 1 is the pin on the origin, the row counting up in x.

## In the picker

Part `pcbAddon:kf128_02p` ... `pcbAddon:kf128_16p`, kind `pcbAddon` ("PCB add-on"), `attach: none`: listed and drawn,
mounted on a PCB by the step that follows. No port declared (the wire entries are on the block's sides, not in the STEP as
openings).
