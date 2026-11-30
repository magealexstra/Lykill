# Peripheral Hardware Storehouse Architecture & Taxonomy

**Status:** Authoritative Standard  
**Target Domain:** `assets/peripherals/`  
**Governing Principles:** Zero Emojis, Strict ASCII Naming, Single-Directory Component Bundles, On-Demand Directory Creation, Universal Plate & Enclosure Support  

---

## 1. Executive Taxonomy: Subsystems & Physical Standards

Hardware components in this storehouse are organized by **functional subsystem, mechanical mounting geometry, and physical compatibility**:

* **Keycaps & Stabilizers (`keycaps/`):** Stabilizers exist specifically to balance and support wide keycaps ($2u+$). Organized by keycap profile family (e.g. `keycaps/cherry/stabilizers/`).
* **Switches (`switches/`):** Switch models and dimensional blueprints organized by standard form factor (`mx/`, `choc_v2/`).
* **Sockets (`sockets/`):** Hotswap PCB socket models and routing clearance envelopes (`mx/`).
* **Buttons & Panel Controls (`buttons/`):** Standardized panel-mounted controls across keyboard macropads, fightsticks, sim-racing button boxes, flight-sim pods, and vehicle/marine consoles:
  * `round/`: Standard circular hole diameters ($\varnothing 6, 8, 10, 12, 16, 19, 20, 22, 24, 28, 29, 30\,\text{mm}$) in `snap_in` and `screw_on` styles.
  * `rectangular/`: Universal rocker and console cutouts (Carling $21 \times 37\,\text{mm}$, KCD1 $13 \times 19\,\text{mm}$, KCD4 $22 \times 28\,\text{mm}$, SDVX $50 \times 33\,\text{mm}$).
  * `square/`: Standard square pushbutton pockets ($19 \times 19\,\text{mm}$, $24 \times 24\,\text{mm}$, $33 \times 33\,\text{mm}$).
* **Connectors & Testbench Hardware (`connectors/`):**
  * `xt_power/`: High-current DC connectors (XT30E, XT60E-M, XT90E-M panel-mounts).
  * `banana_jacks/`: 4mm Safety Banana Sockets and dual $19.05\,\text{mm}$ pitch test posts.
  * `aviation_gx/`: Threaded GX12, GX16, GX20 connectors (soldering handles, spot welders, CNC).
  * `dc_barrel/`: 5.5x2.1mm and 5.5x2.5mm threaded DC power barrel jacks.
  * `audio_jacks/`: 1/4" (6.35mm) instrument phone jacks and 3.5mm TRRS jacks.
  * `c14_power_inlet/`: C14 mains inlets, plain and fused switched, each with its wall mount (two variants).
* **Power Management (`power/`):**
  * `iec_inlets/`: Fused IEC 320 C14 AC power entry modules with switches.
  * `battery_studs/`: M6 & M8 high-current copper pass-through binding posts.
  * `battery_holders/`: 18650/21700 cell holders and LiPo JST connections.
* **Auxiliary Peripherals:** Dedicated domains for analog joysticks, rotary encoders, linear faders, OLED displays, microcontrollers, and fasteners.

---

## 2. Directory Hierarchy Blueprint

To prevent directory clutter, **directories are created only on demand when physical assets are staged** (no empty placeholder folders). The authoritative structural tree is defined below:

```text
peripherals/
├── structure.md                   # This Authoritative Architecture Guide
│
├── keycaps/                       # Keycap Profiles & Matching Stabilizer Hardware
│   ├── cherry/                    # Sculpted Cherry Profile
│   │   ├── caps/                  # Cherry profile 3D keycap meshes
│   │   └── stabilizers/           # Cherry-spec stabilizer assemblies (plate_mount, costar)
│   ├── oem/                       # Standard OEM Profile
│   ├── xda/                       # Uniform Flat XDA Profile
│   ├── dsa/                       # Uniform Spherical DSA Profile
│   ├── sa/                        # High-Profile Spherical SA Profile
│   ├── mt3/                       # Deep Dish Sculpted MT3 Profile
│   └── choc_v1/                   # Kailh Choc v1 Low-Profile Caps & Wire Stabs
│
├── switches/                      # Switch CAD Models & Pinout Blueprints
│   ├── mx/                        # MX-footprint switches (Mechanical, Hall Effect, Optical)
│   └── choc_v2/                   # Kailh Choc v2 low-profile switches
│
├── sockets/                       # Hotswap PCB Sockets & Clearance Pockets
│   └── mx/                        # Kailh / Gateron MX hotswap sockets
│
├── buttons/                       # Panel-Mount Buttons & Console Controls
│   ├── round/                     # Circular Hole Cutouts (6mm through 30mm)
│   ├── rectangular/               # Rectangular Rockers (Carling, KCD1, KCD4, SDVX)
│   └── square/                    # Square Pushbuttons (19mm, 24mm, 33mm)
│
├── connectors/                    # Panel Connectors & Instrument Jacks
│   ├── xt_power/                  # XT30E, XT60E-M, XT90E-M high-current DC
│   ├── banana_jacks/              # 4mm banana sockets & dual 19.05mm binding posts
│   ├── aviation_gx/               # GX12, GX16, GX20 threaded aviation connectors
│   ├── dc_barrel/                 # 5.5x2.1mm & 5.5x2.5mm DC barrel power jacks
│   ├── audio_jacks/               # 1/4 inch (6.35mm) & 3.5mm TRRS audio jacks
│   └── c14_power_inlet/           # C14 mains inlets, plain & fused switched, with their wall mounts
│
├── power/                         # AC Inlets & High-Current Distribution
│   ├── iec_inlets/                # Fused IEC C14 power entry modules with switches
│   └── battery_studs/             # M6 & M8 copper high-current pass-through studs
│
├── joysticks/                     # Levers and analog thumbsticks
│   ├── arcade_levers/             # Full arcade joysticks (Sanwa JLF-TP-8YT, Seimitsu LS-32)
│   └── analog_thumbsticks/        # 2-axis analog thumbsticks (ALPS RKJXV, Hall Effect sticks)
│
├── encoders/                      # Rotary encoders and roller wheels (EC11)
├── faders/                        # Linear slide potentiometers (60mm, 100mm)
├── displays/                      # OLEDs (0.91in, 0.96in, 1.3in), Nice!View, IPS mini displays
├── microcontrollers/              # Pro Micro, Seeed XIAO, RP2040-Zero, Raspberry Pi Pico
└── fasteners/                     # M2/M3 heat-set brass inserts, standoffs, rubber feet
```

---

## 3. Standard 4-File Component Bundle Contract

Every single physical part staged in this storehouse must reside in its own dedicated, isolated directory containing four standard files:

1. **`model.step` / `model.stl`:** Authoritative 3D CAD B-Rep solid (`.step`) and tessellated surface mesh (`.stl`).
   * If the model is procedurally generated from a datasheet, its filename must carry a capital `G_` prefix (e.g. `G_model.step`).
   * The `.glb` beside each STL is GEOMETRY AND FLAT NORMALS ONLY: no material, no vertex colour, never simplified. The viewport gives every model its colour from the theme; a GLB that carries a colour draws black (Mage's look, 2026-10-24, the fourth time). Check the file's header before committing it: three accessors (indices, positions, normals) and no `materials`.
2. **`datasheet_reference.*`:** Official manufacturer engineering drawing, mechanical blueprint, or technical specification sheet (`.png`, `.pdf`, or `.md`).
3. **`dimensions.json`:** Machine-readable parametric schema defining critical cutout dimensions, hole spacings, lip heights, panel thickness limits, and keepout clearance envelopes.
4. **`info.md`:** Provenance manifest documenting author, manufacturer, upstream repository URL, license (MIT, CC-BY, Public Domain), and explicit asset origin (`- **Asset Origin:** Sourced` or `- **Asset Origin:** Procedurally Generated`).
