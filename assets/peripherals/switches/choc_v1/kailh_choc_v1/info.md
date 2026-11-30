# Component: Kailh Choc v1 Low Profile Switch (PG1350)

- **Author / Maintainer:** the keyswitch-kicad-library contributors (kiswitch), the model `SW_Kailh_Choc_V1.stp` that `switch-choc-v1.glb` is converted from; the switch: Kaihua Electronics (Kailh)
- **Asset Origin:** Sourced (https://github.com/kiswitch/keyswitch-kicad-library, `library/3dmodels/3d-library.3dshapes/SW_Kailh_Choc_V1.stp`)
- **Source:** https://github.com/kiswitch/keyswitch-kicad-library
- **License:** CC-BY-SA 4.0 with the KiCad library exception (`LICENSE-CC-BY-SA.md` in this folder, the library's own license file)
- **Plate Cutout:** 13.8 x 13.8 mm (+0.05 / -0.00) [SHEET]
- **Fastening:** Two side latch tabs under the plate; 15 x 15 mm flange rests on the plate
- **Skemma Ingestion Date:** 2026-09-02
- **Curated Into Project:** 2026-10-03

## Included Files

- `switch-choc-v1.glb` -- the app's model, converted from kiswitch's `SW_Kailh_Choc_V1.stp` with `Scripts/part_convert` and shifted down 2.25 mm. Origin: the plate seating plane (flange underside); housing below it (its bottom at z -2.2), the stem's top at z 5.8.
- `LICENSE-CC-BY-SA.md` -- the keyswitch-kicad-library's license, which covers the model.
- foostan's `kailh_choc_v1.step` (MIT, from foostan/kbd) is in skemma; it has no stem geometry near the axis, so the app's stem check cannot read it.
- `kailh_choc_v1_datasheet.md` -- engineering datasheet, every figure tagged [SHEET] or [MODEL].
- `dimensions.json` -- structured dimensions in the v2 file's shape.

Left in skemma: `switch-choc-simple.stl` and `switch-choc.gltf` (the project's structure does not use them).

## Evidence tags

- `[SHEET]` a figure from a manufacturer sheet. Only skemma's thin sheet is held: cutout 13.8, plate 1.3 (+/-0.1), stem prong pitch 5.70, travel 3.0.
- `[MODEL]` a figure measured from the STEP or the GLB and from nothing else.
- A figure with neither tag is not in the folder; it is listed under "Not yet sourced" in the datasheet.

## Measurements (2026-10-03)

Measured from the models (trimesh for the GLB, build123d tessellated at 0.02 mm for the STEP). All [MODEL]. GLB frame unless stated; STEP figures follow with the 2.2 mm shift between the frames.

| Figure | GLB | STEP | Note |
| :-- | :-- | :-- | :-- |
| Bounding box | 15.0 x 15.0, z -5.197 to 5.800 | 15.0 x 15.0, z -2.928 to 8.000 | flange 15 x 15 |
| Flange (rim) z range | 0.000 to 0.800 | 2.200 to 3.000 | 0.8 thick |
| Housing bottom, features cut (no vertex between the feature tips and the housing) | -2.196 | 0.000 (2.200 below the flange underside) | the true housing bottom |
| Housing bottom, centre-column rule |x| over 6.0 | -4.145 | -2.450 | WRONG for V1: the side pegs reach |x| 6.33 (GLB) and 6.40 (STEP) and the rule reads a peg |
| Housing bottom, rule radius 5.9 (13.8 / 2 - 1, the app's derived radius) | -4.850 | -2.550 | WRONG for V1, same cause |
| Housing bottom, |x| over 6.4 | -2.054 | 0.000 | clears the pegs; the GLB's wall rises 0.15 mm there, outside the 0.05 mm tolerance |
| Stem peak within 2.5 mm radius of the axis | 5.800 | no vertex (prong corners stand at 2.70) | within 2.8 mm radius the STEP reads 8.000 (5.800 above its flange underside) |
| Upper housing top (large flat) | 2.800 above the flange underside | 5.000 (2.800 above) | a 12.8 x 12.8 top face |
| Upper housing second ledge | 3.300 above | 5.500 (3.300 above) | 12.4 x 5.4 |
| Stem prongs | x +/-2.050..3.650 (flare), y +/-1.7, centre x +/-2.85 | x 2.250..3.450 (1.2 wide), y +/-1.5 (3.0 long), centre x +/-2.85 | pitch 5.70 (confirms [SHEET]) |
| Centre post | 3.2 diameter, tip 2.2 diameter, tip 2.654 below the housing | 3.2 diameter, tip 2.7 diameter, tip 2.650 below the housing | |
| Side pegs | centre (+/-5.51, 0), 1.65 x 1.61 widest, tip 0.69, 2.654 below the housing | centre (+/-5.50, 0), 1.8 diameter at the base, tip 0.8, 2.650 below the housing | |
| Solder pins | (0, -5.87) 0.99 x 0.18 and (-5.00, -3.86) 0.81 x 0.41; tips 3.001 below the housing | (0, +5.90) and (+5.00, +3.80), 1.0 x 0.5; tips 2.928 below the housing | the GLB is the STEP turned 180 degrees about Z |
| Latch tabs below the flange | x 7.25..7.34, y +/-6.0, z -1.648..0 | not modelled | |
| Housing body below the flange | 13.8 x 13.8 (+/-6.9) | 13.8 x 13.8 | the cutout figure [SHEET] agrees |

The origin conventions: the GLB has its origin at the plate seating plane, so the housing bottom sits 2.2 mm below it and the stem peak 5.8 mm above it; the STEP has its origin at the PCB top. The GLB's lowest pin tip is 0.07 mm deeper than the STEP's, the only disagreement between the two models beyond the pin orientation.
