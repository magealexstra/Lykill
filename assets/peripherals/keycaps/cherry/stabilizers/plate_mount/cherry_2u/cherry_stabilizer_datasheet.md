# Engineering Datasheet: Cherry MX Plate-Mount Stabilizer (2u)

## 1. Mechanical Overview & Blueprint Specifications

The Cherry MX plate-mounted stabilizer assembly consists of two outer polymer guide housings with snap-in plate retention clips, two inner cross-stem sliders with cruciform MX mounts, and a 1.6mm tempered spring steel wire bar with right-angle torque legs.

---

## 2. Dimensional Blueprint & Plate Cutout Specs

```text
       [ Top Switch Plate - 1.50mm Thickness ]
             
      |<-- 6.75mm -->|         23.88mm C-to-C         |<-- 6.75mm -->|
      +--------------+-------------------------------+--------------+
      |  Left Pocket |           Wire Gap            | Right Pocket |
  12.30mm            |                               |              |
      |  +--------+  |                               |  +--------+  |
      +--+        +--+-------------------------------+--+        +--+
         |  Snap  |                                      |  Snap  |
         +--------+                                      +--------+
         (3.05 x 0.80mm)                                (3.05 x 0.80mm)
```

### Critical Tolerances:
* **Left & Right Housing Cutout Width (X):** $6.75 \pm 0.05\,\text{mm}$
* **Left & Right Housing Cutout Length (Y):** $12.30 \pm 0.05\,\text{mm}$
* **Front Snap-Clip Retention Notch:** $3.05 \times 0.80\,\text{mm}$
* **Center-to-Center Spacing ($2u$):** $23.88\,\text{mm}$ ($0.940\,\text{in}$)
* **Total Outer Span:** $30.63\,\text{mm}$
* **Stabilizer Wire Diameter:** $1.60\,\text{mm}$ spring steel
* **Mounting Depth Below Plate Surface:** $12.50\,\text{mm}$
* **Standard Plate Thickness:** $1.50\,\text{mm}$ (Range: $1.40\text{--}1.60\,\text{mm}$)

---

## 3. Plate Cutout CSG Subtraction Logic

When punching the stabilizer mounting holes into a switch plate solid:
1. Two rectangular subtraction solids ($6.75 \times 12.30 \times T$) are positioned at offsets $(\pm 11.94\,\text{mm}, Y, Z)$.
2. Two snap-latch notch cutouts ($3.05 \times 0.80 \times T$) are unioned with the front side of each pocket.
3. A wire relief clearance channel is carved on the underside of the plate between the housings if the plate thickness exceeds $1.60\,\text{mm}$.
