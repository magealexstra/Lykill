# Engineering Datasheet: Kailh Choc v1 (PG1350 Series)

Every figure carries its source. `[SHEET]` is a figure from a manufacturer sheet; the only sheet held is skemma's
thin one for this part (cutout, plate, stem prong pitch, travel). `[MODEL]` is a figure measured from the folder's
STEP or GLB and from nothing else. A figure
with no tag is not here: it is under "Not yet sourced" at the end.

Heights are given from the plate seating plane (the underside of the 15 x 15 flange, which rests on the plate top),
with the PCB-top figure beside it where the sheet's reading is from the PCB. The GLB's origin is the seating plane;
the STEP's origin is the PCB top, 2.2 mm below it.

## 1. Manufacturer & Document Identification
- Manufacturer: Dongguan City Kaihua Electronics Co., Ltd. (Kailh) [SHEET]
- Product Family: Kailh Low Profile Switch v1 (Choc V1, PG1350) [SHEET]
- Series Number: CPG1350 [SHEET]
- References held: skemma `kailh_choc_v1_pg1350_datasheet.md` (the thin sheet quoted above); the crkbd and Cosmos CAD
  that the STEP and GLB come from
- Reference NOT held: Kailh's PG1350 technical drawing. The figures marked "Not yet sourced" wait on it.

---

## 2. Dimensional Blueprint & Mounting Cutout

```text
               +-----------------------------------+
               |         15.00 mm [MODEL]          |  <-- Upper flange, 0.80 thick
        +------+-----------------------------------+------+
        |      |                                   |      |
        |      |    13.80 mm (+0.05 / -0.00)       |      |
        |      |<--------------------------------->|      |
        |      |            [SHEET]                |      |  Plate Thickness:
  ======+======+                                   +======+======  1.30 mm (+/-0.10) [SHEET]
        |  ^                                           ^  |
        |  | 0.90 mm Air Gap (2.20 less 1.30)          |  |
        |  v                                           |  |
  ------+----------------------------------------------+------  PCB Top Surface
        |                      |                       |
        |                      |<-- 2.20 mm Gap -------+
        |                      |    Plate Top to PCB Top [MODEL]
```

### Critical Tolerances & Geometry:
* Plate Cutout Width (X): 13.80 mm (+0.05 mm / -0.00 mm) [SHEET]
* Plate Cutout Length (Y): 13.80 mm (+0.05 mm / -0.00 mm) [SHEET]
* Housing body below the flange: 13.80 mm x 13.80 mm (+/-6.90 in both axes) [MODEL] (agrees with the cutout)
* Cutout Corner Radii: not yet sourced
* Side Retention Mechanism: two latch tabs on the left/right (X) walls, standing at x +/-7.25 to 7.34 (about 14.5 mm
  across the pair), y +/-6.0, z -1.648 to 0 (GLB only; the STEP does not model them) [MODEL]
* Recommended Plate Thickness: 1.30 mm (+0.10 mm / -0.10 mm; range 1.20 mm to 1.40 mm) [SHEET]
* Plate-to-PCB Standoff Gap (Plate Top to PCB Top): 2.20 mm [MODEL] (STEP: flange underside z 2.200 over a housing
  bottom at z 0.000; GLB: housing bottom z -2.196)
* Clearance Air Gap (Plate Bottom to PCB Top): 0.90 mm, derived: 2.20 [MODEL] less 1.30 [SHEET]
* Housing Bottom Offset below Plate Seating Flange: 2.20 mm [MODEL]
* Outer Bezel / Flange Envelope: 15.00 mm (X) x 15.00 mm (Y) [MODEL]
* Flange Step Height: 0.80 mm (z 2.20 to 3.00 above the PCB) [MODEL]

---

## 3. Kinematics & Stem Travel
* Stem Type: Dual horizontal prongs, two posts 1.20 mm (X) by 3.00 mm (Y) at x +/-2.85, a pitch of 5.70 mm [SHEET for the
  pitch and type; the post size [MODEL] from the STEP]. An MX cross-stem cap does not fit it.
* Upper Housing Top above Plate Seating Plane: 2.80 mm (5.00 mm above the PCB top), a 12.8 x 12.8 mm face [MODEL]
  (STEP z 5.000 over the PCB top; GLB z 2.800)
* Second ledge above the seating plane: 3.30 mm (5.50 mm above the PCB top), 12.4 x 5.4 mm [MODEL]
* Stem Peak Height at Rest above the Seating Plane: 5.80 mm (8.00 mm above the PCB top) [MODEL] (STEP 8.000; GLB 5.800)
* Total Height above the PCB: 8.00 mm [MODEL]
* Total Travel Distance: 3.00 mm [SHEET]
* Pre-Travel / Actuation Point: not yet sourced
* Keycap Resting Datum above the Seating Plane: not yet sourced

---

## 4. Electrical Pinout & PCB Footprint Specification

```text
        Top View, STEP frame (switch centre at 0,0; the GLB is this turned 180 degrees about Z)
                              +-----------------+
                              |                 |
                   (-5.5, 0)[Peg]               |
                              |  (0,0) [Post 3.2]|   (+5.5, 0) [Peg]
                              |                 |
                   (0, +5.90) [Pin 2]           |  (+5.00, +3.80) [Pin 1]
                              +-----------------+
```

### Pin Definitions & Penetration Depths (below the housing bottom):
1. Center Locating Post:
   - Diameter: 3.20 mm [MODEL] (tapering to 2.70 at the tip in the STEP, 2.20 in the GLB)
   - Penetration Depth below Housing Base: 2.65 mm [MODEL] (STEP 2.650; GLB 2.654)
2. Mechanical Alignment Pegs (two, symmetric):
   - Location: (-5.50 mm, 0) and (+5.50 mm, 0) [MODEL] (GLB centres at +/-5.51)
   - Size: 1.80 mm diameter at the base, tapering to 0.80 mm at the tip [MODEL, STEP] (GLB: 1.65 x 1.61 widest, tip 0.69)
   - Penetration Depth below Housing Base: 2.65 mm [MODEL]
3. Electrical Solder Terminals (flat blades):
   - Terminal 1: (+5.00 mm, +3.80 mm) in the STEP frame; (-5.00, -3.86) in the GLB frame [MODEL]
   - Terminal 2: (0.00 mm, +5.90 mm) in the STEP frame; (0.00, -5.87) in the GLB frame [MODEL]
   - Blade size: 1.00 x 0.50 mm (STEP); 0.99 x 0.18 and 0.81 x 0.41 (GLB) [MODEL]
   - Penetration Depth below Housing Base: 3.00 mm [MODEL] (GLB 3.001; STEP 2.928)
   - PCB Drill: not yet sourced
4. Hotswap socket: see `sockets/choc_v1/kailh_choc_v1_hotswap/`. The underside depth below the PCB is not yet sourced.

---

## 5. Notes on the two models
* The GLB and the STEP agree to 0.07 mm on every height; they differ in orientation: the GLB is the STEP rotated 180 degrees
  about Z, so its pins sit at (-5.0, -3.86) and (0, -5.87) where the STEP has (5.0, 3.8) and (0, 5.9).
* The app's housing-bottom rule (the centre-column rule, |x| over 6.0 mm, or the radius derived from the cutout, 5.9 mm)
  reads a side peg's tip in both models (GLB -4.145 and -4.850; STEP -2.450 and -2.550), because the pegs reach
  |x| 6.33 to 6.40. At |x| over 6.4 the STEP reads its housing bottom (0.000) and the GLB reads -2.054, 0.14 mm shy of
  its true -2.196.

## 6. Not yet sourced (for Mage, from Kailh's PG1350 drawing)
Pre-travel (1.5 mm is recorded, unsourced); the keycap resting datum above the plate; the cutout corner radii and
whether side notches are required; the solder pin and side peg PCB drills and sizes (recorded, unsourced: 1.9 mm pegs and a
3.4 mm centre post; the models give 1.8 and 3.2); the hotswap socket's depth below the PCB; the travel tolerance; Kailh's
own total height and plate-to-PCB figures (the models give 8.0 and 2.2).
