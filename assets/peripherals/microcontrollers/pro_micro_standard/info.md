# Component: SparkFun Pro Micro 5V/16MHz ATmega32U4 Microcontroller

- **Author / Maintainer:** SparkFun Electronics (the board design and datasheet); foostan (`pro_micro_standard.step`, from foostan/kbd kicad-packages3D); Mage (`ProMicro.stl`, `promicro.glb` and the wall mount `pro-micro_mount_NV6`)
- **Manufacturer:** SparkFun Electronics
- **Manufacturer Part Number (MPN):** DEV-12640 (5V/16MHz) / DEV-12587 (3.3V/8MHz)
- **Category:** Microcontrollers -> Pro Micro Standard
- **Asset Origin:** Sourced (SparkFun's schematic and foostan's STEP); `ProMicro.stl` and `promicro.glb` (2026-09-30) and the mount are Mage's own design
- **License:** CC-BY-SA 4.0 (SparkFun's design files); the STEP's own licence is not recorded; MIT (Mage's STL, GLB and mount)
- **Source:** SparkFun's Pro Micro schematic PDF; the STEP is foostan's `ProMicro.step` (its header names `foostan/kbd/kicad-packages3D`); the STL, the GLB and the mount are Mage's
- **Footprint:** 24-Pin DIP Through-Hole Header (2.54 mm pitch, 15.24 mm / 0.600 in row spacing)
- **Logic Voltage:** 5.0V DC (3.3V on 8MHz variant)

## Mechanical Overview
The Pro Micro is an ATmega32U4-based microcontroller development board originally created by SparkFun Electronics. Featuring on-board USB transceiver hardware inside the ATmega32U4, it became the ubiquitous open-source standard for custom DIY keyboards (Corne, Lily58, Iris, Sofle, Kyria). The board measures 33.02 x 17.78 mm (1.30 x 0.70 inches) with 24 through-hole pins arranged in two parallel 12-pin rows spaced at 15.24 mm (0.600 inches) center-to-center.

## Specifications
- **Dimensions:** 33.02 mm (Length) x 17.78 mm (Width) x 1.60 mm (PCB Thickness)
- **Assembly Height:** 5.50 mm (top of USB connector to bottom of PCB)
- **Pin Count:** 24 DIP through-hole pins (2 rows of 12)
- **DIP Spacing:** 2.54 mm (0.100 in) pin pitch, 15.24 mm (0.600 in) row-to-row spacing
- **Edge Offsets:** Pins centered 1.27 mm from side edges, 2.54 mm from bottom edge
- **Processor:** Microchip ATmega32U4 8-bit AVR RISC microcontroller at 16 MHz
- **Memory:** 32 KB Flash (4 KB bootloader), 2.5 KB SRAM, 1 KB EEPROM
- **Operating Voltage:** 5.0V DC logic (RAW pin accepts 5.0V to 12.0V DC unregulated input)

## Included Files
- `pro_micro_standard.step`: Authoritative AP214 B-Rep solid CAD model.
- `ProMicro.stl`: Tessellated surface mesh (Y-up, mm, length-centred; replaced 2026-09-30).
- `promicro.glb`: Viewer model converted from `ProMicro.stl` (Z-up, mm, PCB bottom at z 0, board centred on X and Y, USB end on +Y). glTF units are metres by spec; this storehouse stores millimetres raw, so CAD tools read it 1000x large. Use the STEP in CAD.
- `pro_micro_standard_datasheet.pdf`: Official SparkFun Pro Micro v1.3b engineering schematic PDF.
- `dimensions.json`: Machine-readable parametric schema defining pinout, keepout envelope, and compatible variants.
- `README.md`: Component documentation, pinout table, and socket mounting guide.
