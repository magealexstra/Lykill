# Scripts

Four Python commands, each run from the repo root with the project's venv. Neither prints more than a short
account of what it wrote.

```
python3 -m venv .venv
.venv/bin/pip install -r Scripts/requirements.txt
```

`kicad-cli` (KiCad 9) must be on the machine; a PCB board needs it. `Scripts/requirements.txt` lists the packages
the scripts import, and `pycodestyle`.

## Importing a new board

```
.venv/bin/python -m Scripts.board_import.board_import_run --board-dir assets/keyboards/pcbs/unibody/contra
```

Job: take a board's folder and write its first draft. A folder holding a `.kicad_pcb` is a PCB board; any other
folder is a layout board.

- PCB board: writes `<id>-<body>.step` and `<id>-<body>.glb` for each half (a reversible board's other half is
  the first mirrored), then `lykill-board.json`. The draft names a half's GLB because the file is there.
  Beside it, `lykill-njosn.json`: the PCB as the KiCad file has it (the outline and cut-outs, every footprint,
  every drilled hole and the footprint that owns it, the pads of controllers and jacks, the key matrix, and what
  the import concluded of each). The board file carries no outline; it names the njosn item each key,
  controller, part and used hole was picked from. Until the app reads the njosn, the validator at the end of the
  run fails such a draft on its missing outline. The controller bay is read from the PCB's pin rows alone (two
  facing rows of header-pitch holes, 14 to 30 mm apart); no footprint name makes a controller. The record
  carries the rows' middle, the bay's rows, and a `rotationDeg` that turns the USB end toward the nearest
  outline edge along the rows' axis; its `hint` is the owner footprint's value. Where that value names a module
  of an MCU part folder (`part.mcu.footprintNames` in its `dimensions.json`, which the app reads too), the board file also gets that MCU's part
  record; any other value is the `hint` alone and the app asks for the pick. That part record's `footprint` is the njosn id of the
  first bay the drawn half lists for the module (the bay the designer drew it in), the same on every half; a module
  with no one bay on every half it serves names none.
- Layout board: writes `lykill-board.json`.

Files go into the board's folder, or into `--out-dir` when given (the only other option). The command ends by
running the app's validator on the board file and prints `PASS` or `FAIL` with the loader's message; its exit
code is the validator's. A board declared `excluded` is refused with its reason.

### What the folder must hold

The folder goes at `assets/keyboards/pcbs/<category>/<id>/` (a PCB) or `assets/keyboards/layouts/<category>/<id>/`
(a layout), where the category is `split`, `unibody` or `gamepad`. The folder's name is the board's id.

The source:

- PCB board: exactly one `.kicad_pcb` file.
- Layout board: a Via JSON, a QMK `keyboard.json` / `info.json`, or a KLE JSON. With more than one, Via is
  taken before QMK and QMK before KLE.

`info.md`, always. It declares the board in `- **Field Name:** value` lines; nothing is guessed, and a missing
required field refuses the board naming the field.

| Field | Required | Values |
| :-- | :-- | :-- |
| Author / Maintainer | yes | text |
| Repository URL | yes | text |
| Commit SHA | yes | text |
| Branch | yes | text |
| License | yes | text |
| Staged Category | yes | `split`, `unibody`, `gamepad`, `macropad`, `plate`, `panelized` |
| Staged Date | yes | text |
| Bodies | yes | `unibody` or `split` |
| Native Hand | yes | `left`, `right` or `none` |
| Source Halves | yes | `one` or `both` |
| Ingestion Status | yes | `supported` or `excluded` |
| Exclusion Reason | when excluded | text |
| Total Keys | no | a number; a warning is printed when the PCB carries another count |
| Keymap Source | no | path of a QMK `keymap.c` inside the folder, in backticks or plain |
| Switch Compatibility | no | `MX`, `Choc_v1`, `Choc_v2`, comma-separated, in order: the board file's list, the first the default; absent, the drill decides |

`Bodies`, `Native Hand` and `Source Halves` must form one of six shapes: unibody with `none`, `left` or `right`
and `both`; split with `left` or `right` and `one` (the other half is the first mirrored); split with `none` and
`both`.

Optional headed blocks of `info.md`, each a list of switch ids as the source names them:

- `## Anatomical Columns`, one `### left` / `### right` (or `### center`) part per side, lines `- col 4: po`
  or `- po: L_SW2, L_SW6`. Names: the column codes `pi`, `ri`, `mi`, `po`; `xpi`, `xpo` the first extended pinky and
  pointer columns; `xpi1`, `xpo1` and on beyond them.
- `## Thumb Cluster`: `- left: L_M4C0, L_M4C1`, and `- primary left: L_M4C0` for the primary thumb.
- `## Encoders`: `- left: L_M4C5`, with the part it holds when it names one: `- left: L_M4C5 -- part: ec11_rotary`
  (no part is written otherwise).
- `## Unclaimed Positions`: `- left: L_M0C5 -- reason`.
- `## Alternate Footprints` (PCB): `- C_SW43 -- reason`; the footprint is left out of the switches. Without it, the
  import finds the alternate positions itself: the layout the board's declared keymap is written for is paired to the
  key footprints by place, and the footprints it places no key on are alternate positions (kept in the njosn as keys
  with `why: an alternate position`, left out of the board file). A declaration overrides.

A small complete example:

```
# Keyboard: planck

- **Author / Maintainer:** jackhumbert
- **Repository URL:** https://github.com/qmk/qmk_firmware
- **Commit SHA:** 08c662f286ddfd12a985f57b584b02eca5af0ae6
- **Branch:** master
- **License:** GPL-2.0-or-later
- **Staged Category:** unibody
- **Staged Date:** 2026-09-01
- **Bodies:** unibody
- **Native Hand:** none
- **Source Halves:** both
- **Ingestion Status:** supported
- **Total Keys:** 47
- **Keymap Source:** `qmk/keymaps/default_planck_mit/keymap.c`
```

### The optional `qmk/` folder

A `qmk/` folder holds the board's QMK keymap: `qmk/keymaps/<name>/keymap.c`, with the `keyboard.json` (or
`info.json`) of the keyboard above it. Naming the keymap (`keymap.c` or QMK's `keymap.json`) in `Keymap Source` gives the draft its `keymap`
block: the layers and each switch's binding, matched to the switches by matrix position, or by where the keys sit
when the firmware's matrix is its own. When the file cannot be matched soundly, the block is left out with a
warning; no binding is guessed.

### What the import does not do

It never writes over a LAYOUT board's file: when `lykill-board.json` already exists in the folder it writes to, it
stops before any work and names the file. There is no force option; the existing file holds work saved in the app.
The seats (MCU, TRRS), the welled layout and the pose are made in the app; the draft is a first draft.

### Writing the keymap into a layout board's existing file

```
.venv/bin/python -m Scripts.board_import.board_import_run --board-dir <the folder holding its QMK files, in skemma> --out-dir assets/keyboards/layouts/split/corne --keymap
```

The one named exception to "never written over": `--keymap` reads the board's `keymap` block for the switches as
the file has them, places it in the existing `lykill-board.json`, and touches nothing else in the file
(`board_import_keymap_update.py`). A board with an `info.md` has its QMK files placed and declared as a draft's
are; a board made in the app (no `info.md`) has them read where they lie and nothing placed. No keymap read, no
write.

### Picking up a board's QMK files

`--sources-dir <folder>` names the board's folder in the sources store, a PCB board's or a layout board's. When the board's `info.md` names no
keymap, the import reads the `qmk-reference` in that folder (`board_import_keymap_pickup.py`): it tries each
default keymap against each keyboard definition of the same keyboard, keeps the one whose key order fits the
board best, and says so (a tie is named, not hidden). Writing into the board's own folder, it places the two
files in `qmk/` and adds the `Keymap Source` and `QMK Reference` lines to `info.md`, so every later run reads
them as declared and needs no option. Writing into another folder (a scratch run), it reads them where they lie
and places nothing.

### Redrafting a PCB board

Run on a PCB board whose folder already holds a `lykill-board.json`, the same command REDRAFTS it
(`board_import_redraft.py`). The njosn is written again whole. The board file takes what comes from the PCB afresh
and keeps the work it holds: the finger assignment, the welled layout, the pose defaults and the
flat-only mark; any list of controllers, peripherals or used holes in which a record is confirmed or decided by the
user, whole; the part and socket chosen for a key; any switch the PCB does not have, except one on an alternate
position; any block the import does not write. The parts list is always the import's. A switch whose place in the file
and on the PCB differ stops the redraft and nothing is
written. The file as it was is copied to `_temp_trash/redrafted/<id>-<time>/` first. The models are written again
only when a half's GLB is missing or the `.kicad_pcb` is not the one the njosn was read from.

## Drafting a board from its printed shell

```
.venv/bin/python -m Scripts.shell_read.shell_read_run --board-dir assets/keyboards/layouts/split/<board>
```

Job: a sculpted board with no PCB and no layout file has its switch positions in its printed shell alone, and a
flat board whose PCB is a panel has them in its switch plate. The
command finds every switch hole in the shell's STL, and every round opening of the plate (a trackball's, an
encoder's), and writes each as a posed switch into a draft
`lykill-board.json`: the file sets the pose (`posedBy: "file"`) and the geometry source is `generator`, the
designation the sculpted engine builds a case for. It assigns no
finger, row or thumb; that is done in the app, where a round opening's place is given to neither. The command
lists each round opening's id and diameter. A switch's `col` is its place along the half and its `row` is 0.

A flat plate (every hole opening along one line) is drafted as a layout board instead: the switches are seats on
z 0 with no tilt, and the app poses the board (`posedBy: "ergonomics"`). Its spacing names its switch standard: when most
keys sit 17 mm from the next of their column the board is written as `ChocV1`
(`hardware.switchCompatibility`), at 19.05 mm as `MX`, and the command prints which. The spacing does not tell
Choc V1 from Choc V2; Choc V1 is written because Choc V2 takes the XDA cap, which is wider than a 17 mm step.

The folder holds `info.md`, declared as for an import (a split board only), and the model:

- `Source Halves: one`: exactly one `.stl`, the hand `Native Hand` names. The other half is its mirror. A model
  that holds the pair laid out for making (its openings part at the widest gap into two groups of one shape) is
  read for the named hand's group alone, the left toward the lower x.
- `Source Halves: both`: one `.stl` holding the two halves side by side, parted at the widest gap along x, or two
  `.stl` files, one with `left` and one with `right` in its name. Each half is read as drawn.

What it reads from the mesh, and what it cannot:

- A round opening is a ring of wall faces round one axis, 6.5 mm across or more (smaller ones are screw holes),
  facing up out of the plate; one in a wall (a jack's, a port's) is left out.
- A hole is two pairs of opposed flat walls at right angles, each pair one MX hole width apart (14 mm, 0.4 mm of
  room either side). A Choc hole of the same opening is found the same way and is not told apart.
- The shell's up is the axis the holes open along, away from the flat rim the shell stands on. A shell with no
  flat rim, or one drawn on its side, is refused.
- A square hole reads the same every quarter turn, so a key's turn about its own axis is the wall direction
  nearest the frame's x.
- A mesh does not say which way its board faces. `--turn-deg <degrees>` turns the model about its up,
  counter-clockwise from above, to bring the board's far side to +y. Look at the draft, then run again.
- A flat plate reads the same from either side but for its hand, so it is taken as drawn: its top toward the
  positive end of the axis its holes open along. `--flip` reads a plate drawn top down.
- A hole whose walls are chamfered or cut by clip notches is not found.
- The half is centred on its switches and stands on z 0. A switch's position is 4 mm under the plate's top along
  the key's own up, where the app takes a file-posed switch to be.

Like the import, it refuses to write over a `lykill-board.json`, and it ends with the app's validator.

## Converting a part's model

```
.venv/bin/python -m Scripts.part_convert.part_convert_run part.stl part.glb --top-at 0 --shift-z-mm -5.0
```

Job: turn a part's STL or STEP into the GLB the app draws: millimetres, Z up, flat normals, no colour. An STL is
a Y-up CAD export and is turned to Z up, with its highest point (or `--top-at`) at z 0. A STEP keeps its own axes.
Options, applied in this order: `--y-up` (a STEP drawn Y up) or `--keep-axes` (no turn: Y stays up, as in the
app's seated mount frame, the yaw is about Y and nothing is lowered without `--top-at`), `--yaw-deg`, `--top-at`,
`--shift-x-mm`, `--shift-y-mm`, `--shift-z-mm`, and `--drop-solid <n>` (repeatable) to leave a STEP's solid out. It
writes the GLB and nothing else.

## Checks

- The app's validator: from `ui/`, `npm run board:validate -- <path to a lykill-board.json>` runs the loader's own
  validation on one board file and prints `PASS` or `FAIL`. The import runs it itself.
- Style: `.venv/bin/python -m pycodestyle --max-line-length=99 Scripts` prints nothing when the files conform.

## Reading an MCU's pin holes

```
.venv/bin/python -m Scripts.mcu_read.mcu_read_run --mcu-dir assets/peripherals/microcontrollers/seeed_xiao
```

Job: write an MCU board's pin holes, read from its own model, into its `dimensions.json` as `pinHolesMm`. Repeat
`--mcu-dir` for several folders.

- The model is the STL the facts name (`mesh_model`, `board_mesh_model`), else the folder's only STL that is not a
  mount. A file with `variants` is read once per variant, each from its own STL, and each variant carries its own
  `pinHolesMm`; any other file carries one.
- A pin hole is a round opening of pin size (0.7 to 1.4 mm) along the board's thin axis, in a straight row of at
  least four holes at one pitch, and not cut in half by the board's edge (a castellation).
- `pinHolesMm` is `[[x, y], ...]` in the MCU's own frame: origin the board's middle, x across the width, y along the
  length with +y toward the USB end, z up toward the component side, right-handed, millimetres, three decimals,
  sorted by y then x. The USB end is the end where the model reaches past the board's bottom plane; a model with
  no such overhang at one end is refused.
- `componentHeightMm` is the tallest component's height over the board's top: the model's whole stack from its
  bottom plane less the board's thickness (`pcb_thickness_mm` where typed, else 1.6). The app stands an MCU
  whose face is toward the PCB off by it plus 0.5 mm, and the keep-out box over an MCU reaches that far too.
- Where the file types `row_spacing_mm` and `pins_per_row`, the app fits the MCU by those rows and keeps the
  model's holes as read (a castellated board's hole centres read off: the RP2040-Zero, the XIAO).
- Nothing else in `dimensions.json` changes. The typed `pin_count` and the rest are left as they are.
