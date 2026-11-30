# SparkFun Pro Micro Controller (Standard 24-Pin Form Factor)

## Overview
The SparkFun Pro Micro is an open-source development board powered by the Microchip ATmega32U4 8-bit AVR microcontroller running at 16 MHz with 5V logic (or 8 MHz with 3.3V logic). Because the ATmega32U4 features native USB 2.0 full-speed hardware on-chip, it can act as a USB Human Interface Device (HID) without requiring secondary USB-to-UART bridge chips. This capability made the Pro Micro the foundation and industry-standard form factor for custom DIY mechanical keyboards (e.g., Corne, Lily58, Sofle, Iris, Kyria, Ergodox).

## Technical Specifications
- **Processor:** Microchip ATmega32U4 8-bit AVR RISC microcontroller
- **Clock Speed:** 16 MHz (5V version) / 8 MHz (3.3V version)
- **Flash Memory:** 32 KB total (4 KB allocated to USB bootloader, 28 KB available for firmware)
- **SRAM:** 2.5 KB
- **EEPROM:** 1.0 KB
- **Operating Voltage (VCC):** 5.0V DC (regulated)
- **Input Voltage (RAW):** 5.0V to 12.0V DC (on-board voltage regulator)
- **Logic Level:** 5.0V TTL/CMOS logic (5V version)
- **USB Interface:** Micro-USB Type-B receptacle (USB 2.0 Full Speed 12 Mbps)
- **I/O Capabilities:**
  - 12x Digital I/O pins
  - 5x PWM channels
  - 4x 10-bit ADC analog input channels
  - Hardware UART (Serial1 on TXO/RXI)
  - Hardware I2C (TWI on SDA/SCL)
  - Hardware SPI (MOSI/MISO/SCK)

## Mechanical Blueprint & Dimensions
- **PCB Width (X):** 17.78 mm (0.700 inches)
- **PCB Length (Y):** 33.02 mm (1.300 inches)
- **PCB Thickness:** 1.60 mm (0.063 inches)
- **Overall Assembly Height:** 5.50 mm (from bottom PCB plane to highest component point)
- **Pin Header Configuration:**
  - 2 rows of 12 through-hole pins (24 pins total)
  - Pin Pitch: 2.54 mm (0.100 inches)
  - Row Spacing: 15.24 mm (0.600 inches) center-to-center
  - Side Margin: 1.27 mm (0.050 inches) from pin centerline to board edge
  - Bottom Margin: 2.54 mm (0.100 inches) from pin centerline to bottom board edge
  - Pin Hole Diameter: 1.02 mm (0.040 inches)
  - Solder Pad Diameter: 1.60 mm (0.063 inches)

## 24-Pin DIP Header Pinout Table

### Left Pin Header (Pins 1 to 12, USB pointing upward)
| Pin # | Label | ATmega32U4 Port | Primary Function | Alternate Peripherals |
|---|---|---|---|---|
| 1 | TXO | PD3 (TXD) | UART Transmit | Digital Pin 1 |
| 2 | RXI | PD2 (RXD) | UART Receive | Digital Pin 0 |
| 3 | GND | GND | Power Ground | System Ground Reference |
| 4 | GND | GND | Power Ground | System Ground Reference |
| 5 | 2 | PD1 (SDA) | Digital I/O | I2C Data (SDA) |
| 6 | 3 | PD0 (SCL) | Digital I/O | I2C Clock (SCL), PWM |
| 7 | 4 | PD4 (ADC8) | Digital I/O | Analog In A6 |
| 8 | 5 | PC6 | Digital I/O | Timer 3 PWM (OC3A) |
| 9 | 6 | PD7 (ADC10) | Digital I/O | Timer 4 PWM (OC4D), Analog In A7 |
| 10 | 7 | PE6 (INT6) | Digital I/O | External Interrupt 6 |
| 11 | 8 | PB4 (ADC11) | Digital I/O | Analog In A8, PCINT4 |
| 12 | 9 | PB5 (ADC12) | Digital I/O | Timer 1 PWM (OC1A), Analog In A9 |

### Right Pin Header (Pins 13 to 24, USB pointing upward, top to bottom)
| Pin # | Label | ATmega32U4 Port | Primary Function | Alternate Peripherals |
|---|---|---|---|---|
| 24 | RAW | RAW | Power Input | 5V-12V Unregulated DC Input |
| 23 | GND | GND | Power Ground | System Ground Reference |
| 22 | RST | RESET | Hardware Reset | Active Low System Reset |
| 21 | VCC | VCC | Power Rail | Regulated 5.0V (or 3.3V) Output |
| 20 | A3 | PF4 (ADC4) | Analog In | Digital Pin 21 |
| 19 | A2 | PF5 (ADC5) | Analog In | Digital Pin 20 |
| 18 | A1 | PF6 (ADC6) | Analog In | Digital Pin 19 |
| 17 | A0 | PF7 (ADC7) | Analog In | Digital Pin 18 |
| 16 | 15 | PB1 (SCK) | SPI Clock | Digital Pin 15 |
| 15 | 14 | PB3 (MISO) | SPI Data In | Digital Pin 14 |
| 14 | 16 | PB2 (MOSI) | SPI Data Out | Digital Pin 16 |
| 13 | 10 | PB6 (ADC13) | Digital I/O | Timer 1 PWM (OC1B), Analog In A10 |

## Compatible Form Factor Controllers
Due to the widespread adoption of this pinout, multiple drop-in replacement microcontrollers share the identical 24-pin 0.600 in x 0.100 in DIP footprint:
- **Elite-C (v1-v4):** ATmega32U4 with reinforced mid-mount USB Type-C connector and 5 extra breakout pins.
- **nice!nano (v1/v2):** Nordic nRF52840 BLE wireless controller with integrated LiPo charger.
- **Bit-C / Bit-C PRO:** ATmega32U4 and RP2040 with USB Type-C.
- **Liatris:** Raspberry Pi RP2040 controller with 16MB flash, USB-C, and pin-compatible Pro Micro header.
- **SuperMini NRF52840:** Low-cost wireless nRF52840 module in Pro Micro footprint.
- **Helios:** RP2040 controller with USB-C and RGB LED.

## Mounting & Socketing Guidelines
1. **Hotswap Sockets:** When building split mechanical keyboards, use low-profile Mill-Max receptacle sockets (e.g. Mill-Max 315-43-112-41-003000) and diode legs or Mill-Max 3320/5053 pins to allow controller removal without desoldering.
2. **Component Orientation:** Pay strict attention to whether the PCB specifies "Components Facing Up" or "Components Facing Down". Incorrect mounting flips RAW and TXO, potentially damaging the board.
3. **Resetting for Flashing:** To enter the DFU bootloader on standard ATmega32U4 Pro Micros, short the RST pin to GND twice in rapid succession (within 750 milliseconds).
