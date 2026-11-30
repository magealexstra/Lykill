# Component: 0.91 Inch OLED I2C 128x32 Adafruit Display Module

- **Author / Maintainer:** Adafruit Industries (the model in the folder is Adafruit's own SolidWorks export of product 684)
- **Manufacturer:** Adafruit Industries
- **Manufacturer Part Number (MPN):** 4440 / 3527 / 0.91-OLED-128x32
- **Category:** Displays -> OLED 0.91 Inch
- **Asset Origin:** Sourced (Adafruit's `OLED Breakout Board 684.STEP`, SolidWorks 2017, with its SolidWorks snapshot folder); the generated 0.91 in STEP and STL this page once described are gone (Mage 2026-10-20: not Mage's)
- **License:** not recorded for the STEP (Adafruit's CAD files are published under CC-BY-SA, but no licence file came with this one)
- **Footprint:** 4-pin 2.54 mm pitch through-hole header & dual STEMMA QT / Qwiic JST-SH 1.0 mm ports
- **Fastening / Mounting:** 2x M2 mounting holes (34.00 mm center-to-center along length)

## Mechanical Overview
The Adafruit 0.91-inch 128x32 I2C OLED display module is the standard low-profile display breakout for split mechanical keyboards (such as Corne, Lily58, Sofle, and Kyria) and handheld embedded devices. It features a slender 38.00 x 12.00 mm PCB footprint with two M2 mounting holes spaced 34.00 mm apart, driven by the Solomon Systech SSD1306 controller. It includes an onboard 3.3V regulator, level shifting, and dual STEMMA QT / SparkFun Qwiic JST-SH connectors for chainable plug-and-play wiring.

## Key Specifications
- **PCB Dimensions:** 38.00 mm (Length X) x 12.00 mm (Width Y) x 1.60 mm (Thickness Z)
- **Total Depth:** 4.00 mm (glass surface to bottom passives; 12.50 mm with straight pins)
- **Display Resolution:** 128 x 32 pixels (monochrome)
- **Active Viewing Area:** 22.38 mm (Width) x 5.58 mm (Height), 0.91 inch diagonal
- **Glass Panel:** 30.00 mm (Length) x 11.50 mm (Width) x 1.40 mm (Thickness)
- **Mounting Holes:** 2x M2 through-holes (dia 2.20 mm) spaced 34.00 mm center-to-center
- **Connector Options:** 4-pin 2.54 mm pitch header (GND, VIN, SCL, SDA) and dual 4-pin JST SH 1.0 mm STEMMA QT ports
- **Supply Voltage:** 3.3V to 5.0V DC (power via VIN pin or 3.3V via STEMMA QT)
- **Logic Level:** 3.3V and 5.0V safe

## Included Files
- `OLED Breakout Board 684.STEP`: Adafruit's model of product 684, the 0.96 in 16-bit colour OLED breakout with a microSD holder, NOT the 0.91 in 128x32 module the specs above describe; the viewport has no GLB or STL for this part.
- `adafruit-oled-breakout-board-16-bit-color-0-96-wmicrosd-holder-1.snapshot.4/`: the SolidWorks parts, assembly, IGES and two photos the STEP came with.
- `oled_091in_adafruit_datasheet.pdf`: Official Adafruit monochrome OLED breakouts documentation and engineering guide.
- `dimensions.json`: Machine-readable parametric schema for Lykill plate cutout and keepout engine.
- `README.md`: Component documentation, pinout table, keepouts, and keyboard integration guide.
