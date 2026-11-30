# Lemon Controller Board (Wired RP2040 & Wireless nRF52840)

## Overview
The Lemon Controller Board family is an open-source hardware microcontroller system created by rianadon for the Cosmos Keyboard Project and custom ergonomic split keyboards. Specifically engineered for 3D contoured enclosures, the Lemon architecture eliminates the limitations of legacy Pro Micro controllers by providing native support for flexible printed circuit (FPC) key matrix ribbons (Pumpkin Patch and Pumpkin Vine), integrated VIK sensor interconnects, hardware RGB level shifting, and robust enclosure mounting rails without mounting screw penetrations through the PCB.

The platform is available in two specialized variants:
1. **Lemon Wired:** Powered by the Raspberry Pi RP2040 Dual ARM Cortex-M0+ processor at 133 MHz with 16MB QSPI Flash, featuring dual USB Type-C receptacles for single-cable half-to-half interconnect.
2. **Lemon Wireless:** Powered by the Nordic Semiconductor nRF52840 SoC (Bluetooth Low Energy 5.0 / 2.4 GHz) with integrated LiPo charging, low-power sleep management, an on-board hardware power switch, and single USB Type-C.

## Mechanical Blueprints & Dimensions

### Lemon Wired (RP2040)
- **Substrate Width (X):** 31.94 mm
- **Substrate Length (Y):** 36.00 mm
- **Substrate Thickness:** 1.60 mm
- **Total Assembly Height (Z):** 4.90 mm (bottom PCB plane to highest USB-C point)
- **Port Overhang:** 1.33 mm forward past front PCB edge (overall Y dimension: 37.33 mm)
- **Dual USB-C Locations:** Receptacles centered at X = -7.00 mm and X = +7.00 mm
- **Center Relief Pocket:** 11.0 mm x 11.0 mm cutout centered at X = 0.00 mm, Y = -16.00 mm
- **Mounting Style:** Sliding enclosure guide rails and rear backstop (zero screw holes)

### Lemon Wireless (nRF52840)
- **Substrate Width (X):** 29.90 mm
- **Substrate Length (Y):** 42.00 mm
- **Substrate Thickness:** 1.60 mm
- **Total Assembly Height (Z):** 7.09 mm (bottom PCB plane to top of battery JST/switch)
- **Port Overhang:** 1.32 mm forward past front PCB edge (overall Y dimension: 43.32 mm)
- **Connectors:** Single USB-C at X = +6.00 mm, power slide switch at X = -8.80 mm
- **Center Relief Pocket:** 9.0 mm x 9.0 mm cutout centered at X = -3.60 mm, Y = -31.10 mm
- **Battery Connection:** 2-pin JST-PH 2.0mm connector on rear edge

## Pinout Tables

### Lemon Wired (RP2040) Pinout

From rianadon's v0.4 pinout. Rows marked "tested" were confirmed on Astvaldr's two boards.

#### Left Header
| Label | RP2040 | Function |
|---|---|---|
| VRGB | switched 5V | LED supply, switched by GPIO11 |
| GND | GND | Ground |
| RGB | GPIO2, shifted to 5V | LED data (tested) |
| R1 to R7 | GPIO3 to GPIO9 | Matrix rows (tested) |
| C7 | GPIO10 | Matrix column 7 (tested) |

#### Right Header
| Label | RP2040 | Function |
|---|---|---|
| 5V | VBUS | USB 5V |
| 3.3V | 3V3 | Regulated 3.3V |
| GND | GND | Ground |
| A0 | GPIO29 | Analog or digital |
| A1 | GPIO28 | Analog or digital |
| GP2 | GPIO27 | VIK GPIO 2 (tested) |
| GP1 | GPIO26 | VIK GPIO 1 (tested) |
| C1 to C6 | GPIO25 down to GPIO20 | Matrix columns (tested) |
| RESET | RUN | Reset |

#### VIK Connector (keyboard side, in the upstream order)
| Pin | Signal | RP2040 |
|---|---|---|
| 1 | 3.3V | 3V3 |
| 2 | GND | GND |
| 3 | SDA | GPIO18 |
| 4 | SCL | GPIO19 |
| 5 | RGB | GPIO2 |
| 6 | 5V | VBUS |
| 7 | GPIO 1 | GPIO26 |
| 8 | MOSI | GPIO15 |
| 9 | GPIO 2 | GPIO27 |
| 10 | CS | GPIO13 (tested as a plain input) |
| 11 | MISO | GPIO12 |
| 12 | SCK | GPIO14 |

#### Not on a header
| RP2040 | Function |
|---|---|
| GPIO0, GPIO1 | The "Link Only" USB-C port's data lines (tested) |
| GPIO11 | Switches the LED supply. HIGH is on (tested). rianadon's notes say active low. |
| GPIO17 | Onboard NeoPixel |

#### Firmware notes (QMK)
- The link between halves is full-duplex serial on GPIO0 (TX) and GPIO1 (RX) with the pins swapped on one side, over a
  USB-C cable between the two "Link Only" ports. Half-duplex does not work on this board.
- A Pumpkin Patch is wired ROW2COL.
- The LEDs only show data sent while they are powered: set GPIO11 before the lighting starts.
- An uncut Pumpkin Patch keeps its LEDs on the pumpkins that hold no switch: the chain is 42 on the Patch plus the
  Vine's, whatever the key count. Count them all or the chain stops short.
- With GPIO13 used as a plain input, no SPI driver may be enabled on that half.

---

### Lemon Wireless (nRF52840) Pinout

#### Left Perimeter Header (7 Pins)
| Pin # | Label | Type | Description |
|---|---|---|---|
| L1 | C1 | Input | Matrix Column 1 (Pumpkin Patch Flex) |
| L2 | C2 | Input | Matrix Column 2 (Pumpkin Patch Flex) |
| L3 | C3 | Input | Matrix Column 3 (Pumpkin Patch Flex) |
| L4 | C4 | Input | Matrix Column 4 (Pumpkin Patch Flex) |
| L5 | C5 | Input | Matrix Column 5 (Pumpkin Patch Flex) |
| L6 | C6 | Input | Matrix Column 6 (Pumpkin Patch Flex) |
| L7 | C7 | Input | Matrix Column 7 (Pumpkin Patch Flex) |

#### Right Perimeter Header (10 Pins)
| Pin # | Label | Type | Description |
|---|---|---|---|
| R1 | GP2 | GPIO | General purpose digital I/O |
| R2 | GP1 | GPIO | General purpose digital I/O |
| R3 | R7 | Input | Matrix Row 7 (Pumpkin Vine Flex) |
| R4 | R4 | Input | Matrix Row 4 (Pumpkin Patch Flex) |
| R5 | R6 | Input | Matrix Row 6 (Pumpkin Patch Flex) |
| R6 | R2 | Input | Matrix Row 2 (Pumpkin Patch Flex) |
| R7 | R3 | Input | Matrix Row 3 (Pumpkin Patch Flex) |
| R8 | R5 | Input | Matrix Row 5 (Pumpkin Patch Flex) |
| R9 | R1 | Input | Matrix Row 1 (Pumpkin Patch Flex) |
| R10 | RESET | Input | Active-low hardware reset / DFU mode |

#### Wireless VIK / Sensor Interconnect Header
| Pin # | Signal | nRF52840 Pin | Function |
|---|---|---|---|
| 1 | SDA | P0.17 | I2C Data line |
| 2 | SCL | P0.20 | I2C Clock line |
| 3 | RGB | P0.26 | 5V Level-shifted addressable RGB LED data |
| 4 | MOSI | P0.13 | SPI Master Out Slave In |
| 5 | CS | P0.24 | SPI Chip Select |
| 6 | MISO | P0.15 | SPI Master In Slave Out |
| 7 | SCK | P0.22 | SPI Serial Clock |

## Flex Matrix & Sensor Integration
1. **Pumpkin Patch & Vine FPC Connections:** Solder-free 21-pin 0.3mm pitch flex cable attaches directly to the FPC connector on the bottom plane of the PCB. Flip open the black latch, insert the flex ribbon contact-side down, and press the latch closed.
2. **VIK Standard Sensor Bus:** Optical trackballs (such as the PixArt PMW3610), OLED displays (SSD1306), and Cirque trackpads connect directly via a 12-pin 0.5mm pitch FPC cable adhering to the VIK standard.

## Power Management & Battery Operation (Wireless)
- **Battery Compatibility:** Requires a 3.7V / 4.2V rechargeable Lithium Polymer (LiPo) battery with standard 2-pin JST-PH connector.
- **Polarity Caution:** Verify battery polarity before insertion: Red wire must connect to Positive (+), Black wire must connect to Ground (-). Reversing battery polarity will damage the charge management IC.
- **Charging Current:** Factory default charging rate is 100 mA. For batteries with capacity >= 500 mAh, bridging the "0.5A CHG" solder jumper on the underside increases charging current to 500 mA.

## Enclosure Mounting Guidelines
1. **No Screw Penetrations:** The Lemon PCB design deliberately avoids mounting holes to maximize routing area and component density.
2. **Cradle Fitment:** In 3D printed cases generated by Cosmos, the controller slides into molded side rails (1.50 mm rail width, 0.75 mm retention lip) with a 2.0 mm rear stopper.
3. **Cutout Envelopes:** Enclosure wall cutouts require:
   - Wired: Two 11.50 mm x 7.00 mm openings centered at X = -7.00 mm and X = +7.00 mm.
   - Wireless: One 11.50 mm x 7.00 mm opening at X = +6.00 mm, and one 7.00 mm x 4.00 mm switch slot at X = -8.80 mm.
