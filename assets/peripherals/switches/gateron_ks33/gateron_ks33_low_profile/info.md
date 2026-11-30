# Gateron KS-33 Low Profile 2.0 Mechanical Switch

- **Author / Maintainer:** Gateron (the STEP `KS33-20230109.stp`, a Siemens NX 8.0 export of the KS-33; its header names no author); Mage (the calipers recorded in `dimensions.json`)
- **License:** Gateron's official 3D model, offered for download on its own site (https://www.gateron.com/pages/3d); used with credit to Gateron. The page states no other terms
- **Model in the app:** none. Gateron's download page states no terms for passing the model on, so it is kept outside the repository; the switch is not drawn, and its figures give its cuts.
- **Source:** Gateron's 3D download page, the file `KS-33 Low Profile 2.0 KS33-20230109 (KS-33-Y31)` (its header: `KS33-20230109.stp`, 2023-01-09); the same file, line endings aside, is in skemma `switches/gateron_ks33/gateron_ks33_low_profile` with the datasheet
- **Asset Origin:** Sourced (the STEP); the GLB is converted from it

The Gateron KS-33 (Low Profile 2.0) is an ultra-slim mechanical keyboard switch engineered for low-profile ergonomic and compact keyboards. It features an MX-compatible stem allowing standard cross-mount keycaps, but utilizes a 5.0 mm diameter center locating boss and specialized 3-pin electrical footprint distinct from standard MX and Kailh Choc switches.

## Key Properties:
- Plate Cutout: 14.0 mm x 14.0 mm
- Plate Thickness: 1.20 mm nominal (1.20 - 1.50 mm)
- Plate-to-PCB Standoff Gap: 2.40 mm
- Clearance Air Gap: 1.20 mm
- Travel Distance: 3.00 mm (Pre-travel: 1.70 mm)
- Total Height: 12.20 mm

## Curation
- Curated into the project from skemma (`lykill_skemma/assets/peripherals/switches/gateron_ks33/gateron_ks33_low_profile/`): the STEP, `switch-gateron-ks33.glb`, the datasheet, `dimensions.json`, this page.
- `dimensions.json` carries Mage's calipers (2026-10-07, a KS-33 in hand), which beat the sheet; the sheet's figures are in its `sheet` block. Flange 15 by 15, 1.0 thick; body 14 by 14, bottom 2.5 below the plate; housing top 3.0 and stem top 6.0 above it; centre post 5.0 round, foot at -6.0; the XDA cap rests level with the housing top and travels 2.0.
- The GLB's origin is not the plate seating plane (flange underside at z +2.2 in the file; housing bottom z 0.0, stem peak z 8.6, post foot z -3.55); the model's own figures differ from the calipers (flange 0.8 thick, housing 2.2 deep, stem 6.4 above the flange).
