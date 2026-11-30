# Engineering Datasheet: Cherry MX Plate-Mount Stabilizer (7u)

## 1. Mechanical Overview & Blueprint Specifications

The Cherry MX plate-mounted 7u stabilizer assembly consists of two outer polymer guide housings with snap-in plate retention clips, two inner cross-stem sliders with cruciform MX mounts, and a 1.6mm tempered spring steel wire bar with right-angle torque legs.

---

## 2. Dimensional Blueprint & Plate Cutout Specs



### Critical Tolerances:
* **Left & Right Housing Cutout Width (X):** 6.75 +/- 0.05 mm
* **Left & Right Housing Cutout Length (Y):** 12.30 +/- 0.05 mm
* **Front Snap-Clip Retention Notch:** 3.05 x 0.80 mm
* **Center-to-Center Spacing (7u):** 114.30 mm
* **Total Outer Span:** 121.05 mm
* **Stabilizer Wire Diameter:** 1.60 mm spring steel
* **Mounting Depth Below Plate Surface:** 12.50 mm
* **Standard Plate Thickness:** 1.50 mm (Range: 1.40 - 1.60 mm)

---

## 3. Plate Cutout CSG Subtraction Logic

When punching the stabilizer mounting holes into a switch plate solid:
1. Two rectangular subtraction solids (6.75 x 12.30 x T) are positioned at offsets (+/- 57.15 mm, Y, Z).
2. Two snap-latch notch cutouts (3.05 x 0.80 x T) are unioned with the front side of each pocket.
3. A wire relief clearance channel is carved on the underside of the plate between the housings if the plate thickness exceeds 1.60 mm.
