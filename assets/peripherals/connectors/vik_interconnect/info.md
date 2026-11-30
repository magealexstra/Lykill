# VIK Data Interconnect Specification & Connector Hardware

- **Author / Maintainer:** Mage (the breakout mount `VIK_breakout_mount_NV2` and the VIK board model `VIK_board_NV1`); the VIK standard: Sadek Baroudi / VIK Standard Working Group
- **License:** MIT (Mage's mount and board model); the VIK specification: CERN-OHL-P-2.0 (CERN Open Hardware Licence Version 2 - Permissive)
- **Repository URL:** https://github.com/sadekbaroudi/vik
- **Manufacturer (Connector):** Shenzhen Huade Co-Create Technology Co., Ltd.
- **Manufacturer Part Number (MPN):** HDGC0513-xxCL-GF (12-pin variant)
- **LCSC Part Number:** C2919479
- **Asset Origin:** Mount and board model: own design (Mage's STLs, GLBs converted). Standard and datasheet: sourced (upstream VIK repository, Huade drawings)
- **Source:** Mage's own mount and board model (STLs); the VIK specification and drawings: https://github.com/sadekbaroudi/vik and the Huade factory drawings in `vik_interconnect_datasheet.pdf`

## Description
VIK (Very Interconnect Keyboard) is an open-source, standardized peripheral interface bus and mechanical specification for ergonomic and split keyboards. It establishes a unified physical footprint, 12-pin 0.5mm-pitch FFC/FPC interconnect, and electrical pinout to interface modular input devices (optical trackballs, trackpads, rotary encoders, OLED/LCD displays, haptic drivers, and analog joysticks) with host keyboard controllers.

## Technical Specifications
- **Connector Type:** 12-Pin 0.50mm Pitch FFC/FPC Surface Mount, Horizontal Clamshell (Bottom Contact)
- **Profile Height:** 1.35 mm above PCB (1.45 mm maximum with latch engaged)
- **Connector Footprint (Keepout):** 8.50 mm (Width) x 7.85 mm (Depth) x 2.50 mm (Vertical Clearance)
- **Cable Specification:** 12-conductor 0.50mm pitch flat flexible cable, 0.30 mm thickness with stiffener
- **Logic Level:** 3.3V DC standard
- **Electrical Ratings:** 50V AC/DC, 0.5A per contact, dielectric withstanding 200V AC/min
- **Module Physical Envelopes:**
  - Standard Small Module: 22.00 x 22.00 mm (M2 screw mounting holes at 18.00 x 18.00 mm spacing)
  - Standard Large Module: 32.00 x 32.00 mm (M2 screw mounting holes at 28.00 x 28.00 mm spacing)

## Bundled Files
- `README.md`: Official upstream VIK standard documentation and hardware specification.
- `VIK_breakout_mount_NV2.stl`: Mage's mount for the VIK breakout, as delivered (Y up, 24 x 24 mm, y -1 to 7; the rear bar at +z, the front arms the ribbon cable passes between at -z, four 3 x 3 mm side pads, three bottom pads 1 mm proud of its underside with wire channels between them; the floor's top at y 2).
- `VIK_board_NV1.stl`: Mage's model of the VIK breakout board the mount holds, as delivered (17.8 x 20.0 mm, 3.65 mm tall in y, in the mount STL's frame with its underside at y 0: it sits on the floor 2 mm up).
- `VIK_breakout_mount_NV2_rear.glb`, `VIK_board_NV1_rear.glb`: the part's Rear face variant, made by `.venv/bin/python -m Scripts.part_convert.part_convert_run` with `--keep-axes` (the mount `--shift-y-mm 1`): geometry and flat normals only.
- `VIK_breakout_mount_NV2_bottom.glb`, `VIK_board_NV1_bottom.glb`: the part's Bottom face variant, made by the same converter with its own quarter turn about x (the mount `--top-at -1 --shift-y-mm 12`, the board `--top-at 0 --shift-y-mm 12`): geometry and flat normals only.
- `*.thumb.png`: the picker's thumbnails of the four GLBs (`npm run parts:thumbs`).
- `vik_interconnect_datasheet.pdf`: Comprehensive 3-page engineering document comprising the VIK standard pinout, interface logic, and footprint layout (Page 1) and official Shenzhen Huade factory mechanical drawings (Pages 2-3).
- `dimensions.json`: Machine-readable parametric schema defining physical dimensions, electrical limits, pinout mappings, and module keepout envelopes.
- `info.md`: Component provenance and provenance metadata manifest.
