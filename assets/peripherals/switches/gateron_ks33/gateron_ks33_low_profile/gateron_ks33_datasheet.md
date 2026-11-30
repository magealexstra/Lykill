# Official Engineering Datasheet: Gateron KS-33 (Low Profile 2.0 Series)

## 1. Manufacturer & Document Identification
- Manufacturer: Huizhou Gateron Electronic Technology Co., Ltd., Guangdong, China
- Product Family: Gateron Low Profile Mechanical Switch 2.0 Series
- Series Number: KS-33 Series (e.g., KS-33 Red Linear 50gf, KS-33 Blue Clicky 65gf, KS-33 Brown Tactile 55gf, Banana, Cowberry, Moss)
- Authoritative References:
  * Gateron Engineering Specification: "Gateron KS-33 Low Profile Switch 2.0 Product Specification"
  * Gateron KS-33 Mechanical Drawing & Footprint (Drawing No. KS-33-01)
  * ai03 MX_V2 Gateron KS33 Hotswap & Solderable CAD Specifications

---

## 2. Dimensional Blueprint & Mounting Cutout

```text
               +-----------------------------------+
               |             15.60 mm              |  <-- Outer Upper Flange
        +------+-----------------------------------+------+
        |      |                                   |      |
        |      |       14.00 mm (+0.05 / -0.00)    |      |
        |      |<--------------------------------->|      |
        |      |                                   |      |  Plate Thickness:
  ======+======+                                   +======+======  1.20 - 1.50 mm
        |  ^                                           ^  |
        |  | 1.20 mm Air Gap                           |  |
        |  v                                           |  |
  ------+----------------------------------------------+------  PCB Top Surface
        |                      |                       |
        |                      |<-- 2.40 mm Gap -------+
        |                      |    Plate Top to PCB
```

### Critical Tolerances & Geometry:
* Plate Cutout Width (X): 14.00 mm (+0.05 mm / -0.00 mm) (Standard MX cutout tooling compatible)
* Plate Cutout Length (Y): 14.00 mm (+0.05 mm / -0.00 mm)
* Cutout Corner Radii: R 0.30 mm maximum
* Plate Retention Mechanism: Dual snap wings on North/South edges
* Recommended Plate Thickness: 1.20 mm nominal (Range: 1.20 mm to 1.50 mm; 1.20 mm ensures optimal latch retention)
* Plate-to-PCB Standoff Gap (Plate Top to PCB Top): 2.40 mm (+/- 0.10 mm)
* Clearance Air Gap (Plate Bottom to PCB Top): 1.20 mm (+/- 0.10 mm)
* Housing Bottom Offset below Plate Seating Flange: 2.40 mm (Base rests flush on PCB surface)
* Outer Bezel / Flange Envelope: 15.60 mm (X) x 15.60 mm (Y)
* Flange Step Height: 1.20 mm

---

## 3. Kinematics & Stem Travel
* Stem Type: Low-Profile MX-Compatible Cross Stem (fits MX keycaps with standard cross sockets)
* Upper Housing Top Bezel Height above Plate Top: 2.40 mm (4.80 mm above PCB)
* Stem Peak Height at Rest above Plate Top: 7.40 mm above seating flange (12.20 mm total height above PCB surface)
* Keycap Resting Shoulder Datum above Plate Top: 4.80 mm above seating flange (7.20 mm above PCB surface)
* Total Travel Distance: 3.00 mm (+/- 0.20 mm) (3.20 mm on specialized variants)
* Pre-Travel / Actuation Point: 1.70 mm (+/- 0.40 mm)

---

## 4. Electrical Pinout & PCB Footprint Specification

```text
                        Top View (Switch Center at 0,0)
                              +-----------------+
                              |                 |
                              |        (0,0)    |
                              |    (Center Boss)|
                              |      [ 5.0 mm ] |
                              |                 |
                   (-4.4, 4.7)[Pin 1]           |
                              |      [Pin 2] (2.6, 5.75)
                              +-----------------+
```

### Pin Definitions & Penetration Depths:
1. Center Locating Boss:
   - Diameter: 5.00 mm (+/- 0.05 mm) -> PCB Drill: 5.10 mm circular
     (CRITICAL: Significantly larger than Cherry MX 4.0 mm center hole; standard MX PCBs will NOT fit KS-33 without reaming center hole!)
   - Penetration Depth below Housing Base (PCB Top): 2.80 mm
2. Electrical Solder Terminals (3-pin total):
   - Terminal 1 (West-South Net): (-4.40 mm, +4.70 mm) -> PCB Drill: 1.45 mm
   - Terminal 2 (East-South Net): (+2.60 mm, +5.75 mm) -> PCB Drill: 1.45 mm
   - Penetration Depth below Housing Base: 3.10 mm
3. Gateron KS-33 Hotswap Socket Underside Envelope:
   - Sits on PCB underside ($Z = -1.60\text{ mm}$)
   - Depth below PCB underside: 1.84 mm (+/- 0.10 mm)
   - Total depth from PCB top surface (1.6 mm PCB): 3.44 mm
