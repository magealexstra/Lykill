# Component: nice!nano v2 (nRF52840 BLE) Microcontroller

- **Category:** Microcontrollers -> nice!nano
- **Asset Origin:** Mage's own design (the board model `nicenano.glb`, moved here from the Pro Micro folder, and the wall mount)
- **Author / Maintainer:** Mage (the board model `nicenano.glb` and the wall mount `nice-nano_mount_NV1`)
- **License:** MIT (Mage's own design)
- **Source:** Mage
- **Footprint:** 24-Pin DIP Through-Hole Header (2.54 mm pitch, 15.24 mm row spacing), the Pro Micro's

## Mechanical Overview
The nice!nano v2 is a Nordic nRF52840 Bluetooth Low Energy controller on the Pro Micro's 24-pin footprint, with an integrated LiPo charger. It is its own part: the footprint figures (pin holes, port, keep-out box) are the Pro Micro's. It has its own wall mount, `nice-nano_mount_NV1` (the Pro Micro's mount does not fit it), recorded in `dimensions.json` under `part.mount`.

## Included Files
- `nicenano.glb`: Viewer model (Z-up, mm, board centred on X and Y, USB end on +Y).
- `nice-nano_mount_NV1.glb`, `nice-nano_mount_NV1.stl`: The wall mount (24.0 x 10.0 x 41.24 mm), its GLB flat-normal.
- `dimensions.json`: The part record (with its mount) and the footprint figures.
