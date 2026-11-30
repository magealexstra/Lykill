# Official Engineering Datasheet: Kailh Choc v2 (PG1353 Series)

## 1. Manufacturer & Document Identification
- Manufacturer: Dongguan City Kaihua Electronics Co., Ltd., Guangdong, China
- Product Family: Kailh Low Profile Switch v2 (Choc V2)
- Series Number: CPG135301Dxx (e.g., CPG135301D01 Red Linear, CPG135301D02 Brown Tactile, CPG135301D03 Blue Clicky)
- Authoritative References:
  * Kaihua Electronics Specification: "CPG135301D Product Specification - PG1353 Push Switch"
  * Kailh PG1353 Technical Drawing (Drawing No. CPG135301D)
  * Kailh Choc v2 Hotswap Socket Specification (Doc No. CPG135001S30-1)
  * ai03 MX_V2 Kailh PG1353 Footprint Blueprint

---

## 2. Dimensional Blueprint & Mounting Cutout

```text
               +-----------------------------------+
               |             15.00 mm              |  <-- Outer Upper Flange
        +------+-----------------------------------+------+
        |      |                                   |      |
        |      |       14.00 mm (+0.05 / -0.00)    |      |
        |      |<--------------------------------->|      |
        |      |                                   |      |  Plate Thickness:
  ======+======+                                   +======+======  1.30 mm (+0.10 / -0.10)
        |  ^                                           ^  |
        |  | 1.20 mm Air Gap                           |  |
        |  v                                           |  |
  ------+----------------------------------------------+------  PCB Top Surface
        |                      |                       |
        |                      |<-- 2.50 mm Gap -------+
        |                      |    Plate Top to PCB
```

### Critical Tolerances & Geometry:
* Plate Cutout Width (X): 14.00 mm (+0.05 mm / -0.00 mm) (Uses standard 14.0 mm square cutout)
* Plate Cutout Length (Y): 14.00 mm (+0.05 mm / -0.00 mm)
* Cutout Corner Radii: R 0.30 mm maximum
* Side Retention Mechanism: Dual snap clips on left/right (X-axis) locking under plate
* Recommended Plate Thickness: 1.30 mm (+0.10 mm / -0.10 mm; range 1.20 mm to 1.40 mm, max 1.50 mm)
* Plate-to-PCB Standoff Gap (Plate Top to PCB Top): 2.50 mm (+/- 0.10 mm)
* Clearance Air Gap (Plate Bottom to PCB Top): 1.20 mm (+/- 0.10 mm)
* Housing Bottom Offset below Plate Seating Flange: 2.50 mm (Base rests flush on PCB surface)
* Outer Bezel / Flange Envelope: 15.00 mm (X) x 15.00 mm (Y)
* Flange Step Height: 1.10 mm (Z = 2.50 mm to 3.60 mm above PCB)

---

## 3. Kinematics & Stem Travel
* Stem Type: Low-Profile MX-Compatible Cross Stem (fits standard MX keycaps with perimeter stem wall)
* Upper Housing Top Bezel Height above Plate Top: 1.10 mm (3.60 mm above PCB)
* Stem Peak Height at Rest above Plate Top: 6.00 mm above seating flange (8.50 mm total height above PCB surface)
* Keycap Resting Shoulder Datum above Plate Top: 4.20 mm above seating flange (6.70 mm above PCB surface)
* Total Travel Distance: 3.20 mm (+/- 0.25 mm)
* Pre-Travel / Actuation Point: 1.30 mm (+/- 0.30 mm)

---

## 4. Electrical Pinout & PCB Footprint Specification

```text
                        Top View (Switch Center at 0,0)
                              +-----------------+
                              |                 |
                   (-5.0, 5.15)[Peg]            |
                              |        (0,0)    |
                              |    (Center Boss)|
                              |      [ 5.0 mm ] |
                              |                 |
                   (0, -6.00) [Pin 2]           |  (5.00, -3.80) [Pin 1]
                              +-----------------+
```

### Pin Definitions & Penetration Depths:
1. Center Locating Boss:
   - Diameter: 4.95 mm (+/- 0.05 mm) -> PCB Drill: 5.10 mm circular
   - Penetration Depth below Housing Base (PCB Top): 2.50 mm
2. Mechanical Alignment Peg:
   - Location: (-5.00 mm, +5.15 mm) (Single offset peg)
   - Size: 1.50 mm x 2.00 mm oval -> PCB Drill: 1.50 mm x 2.00 mm oval or 1.80 mm circular
   - Penetration Depth below Housing Base (PCB Top): 2.00 mm
3. Electrical Solder Terminals:
   - Terminal 1 (East Net): (+5.00 mm, -3.80 mm) -> PCB Drill: 1.45 mm
   - Terminal 2 (Center-South Net): (0.00 mm, -6.00 mm) -> PCB Drill: 1.45 mm
   - Penetration Depth below Housing Base: 3.00 mm
4. Kailh Choc v2 Hotswap Socket (CPG135001S30-1) Underside Envelope:
   - Depth below PCB underside: 2.10 mm (+/- 0.10 mm)
   - Total depth from PCB top surface (1.6 mm PCB): 3.70 mm
