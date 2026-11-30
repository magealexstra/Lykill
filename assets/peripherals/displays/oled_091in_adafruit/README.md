# 0.91 Inch OLED I2C 128x32 Adafruit Display Module

## Overview
The 0.91-inch 128x32 I2C OLED display module is the universally adopted display for ergonomic split mechanical keyboards (Corne, Lily58, Sofle, Kyria, Helix) and compact handheld consoles. Its elongated 38.00 x 12.00 mm rectangular form factor allows it to nestle cleanly between keyboard switch columns or beside microcontroller sockets. Driven by the SSD1306 IC, it renders dynamic layer indicators, WPM counters, battery status, and bongo-cat animations with razor-sharp contrast and negligible power draw.

## Hardware Specifications
- **Display Controller:** Solomon Systech SSD1306
- **Pixel Resolution:** 128 x 32 pixels
- **Visual Color:** Monochrome White / Blue
- **Diagonal Screen Size:** 0.91 inch (23.11 mm)
- **Active Pixel Area:** 22.38 mm (Length) x 5.58 mm (Width)
- **Glass Dimensions:** 30.00 mm (Length) x 11.50 mm (Width) x 1.40 mm (Thickness)
- **PCB Dimensions:** 38.00 mm (Length X) x 12.00 mm (Width Y) x 1.60 mm (Thickness Z)
- **Assembly Height:** 4.00 mm (glass top to bottom components)
- **Mounting Holes:** 2x M2 through-holes (2.20 mm diameter) spaced 34.00 mm center-to-center
- **Connector Interface:** 4-pin 2.54 mm through-hole pads / pins and dual STEMMA QT / Qwiic JST SH 4-pin receptacles
- **Logic Level Compatibility:** 3.3V and 5.0V DC
- **Operating Current:** 10 mA - 15 mA typical
- **Communication Bus:** I2C (address 0x3C standard)

## Mechanical Blueprint & Plate Cutouts
- **PCB Envelope:** 38.00 x 12.00 mm with 1.00 mm corner fillet radius.
- **Mounting Holes:** Two 2.20 mm diameter holes at X = +/-17.00 mm, Y = 0.00 mm.
- **Top Plate Bezel Cutout:** Recommended viewport cutout is 24.00 mm (X) x 7.00 mm (Y) centered over the active display area.
- **Clear Acrylic Protective Cover:** Split keyboards frequently mount a clear laser-cut acrylic cover plate supported by two M2 x 6 mm standoffs screwed into the 34.00 mm spaced mounting holes.
- **Clearance Keepouts:** Provide 1.50 mm clearance beneath the module for SMT capacitors, resistors, and SSD1306 silicon passives.

## Pinout Assignment Table
| Pin Number | Symbol | Function | Voltage Level | Description |
|---|---|---|---|---|
| Pin 1 | GND | Power Ground | 0V | Common system ground return |
| Pin 2 | VIN / VCC | Power Input | 3.3V - 5.0V DC | Positive DC supply input |
| Pin 3 | SCL | I2C Clock | 3.3V / 5V Logic | I2C serial clock line |
| Pin 4 | SDA | I2C Data | 3.3V / 5V Logic | I2C bidirectional serial data line |

## Keyboard and Enclosure Integration Guidelines
1. **Corne / Sofle Keyboard Mounting:** Install a 4-pin 2.54 mm female socket header on the keyboard PCB and solder a 4-pin male pin strip to the display. This allows toolless module replacement if the glass cracks.
2. **Acrylic Guard Plate:** Fasten a clear 2.0 mm or 3.0 mm acrylic cover using two M2 screws and brass standoffs to shield the delicate OLED glass from keycap impact.
3. **STEMMA QT Daisy-Chaining:** In flight-sim button boxes and macropads, connect via 4-wire JST-SH STEMMA QT cables without soldering.
4. **Orientation Inversion:** Firmware (QMK/ZMK) supports 180-degree display rotation in software to match left-hand and right-hand keyboard halves.
