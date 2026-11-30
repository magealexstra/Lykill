# Lykill: Parametric Keyboard Generator

**Hosted:** [https://lykill.thefactionllc.com](https://lykill.thefactionllc.com)  
**Status:** Active Development

Lykill is made for a desktop screen with a mouse; it runs on a phone, with a cramped layout.

---

## 1. Overview

**Lykill** is a parametric keyboard generator that runs in your browser. Shape a split or one-body ergonomic keyboard to your hands, flat or with contoured key wells, hand-wired or around a PCB, then place its controller and parts and export its case for 3D printing.

Everything happens in the page: the app is TypeScript, Three.js and the Manifold geometry kernel compiled to WebAssembly, with no server behind it. Nothing you design is uploaded; your work leaves as files you keep. Each case is built as a watertight solid and checked for collisions and thin walls before it is exported as STL. A desktop build (a Tauri v2 wrapper round the same app) is planned; its configuration is in `src-tauri/` and it is not released yet.

![Astvaldr, a welled split board, in Lykill's studio](docs/pictures/astvaldr.png)

| | |
| :-- | :-- |
| ![The Edit menu open on a selected key](docs/pictures/astvaldr-edit-menu.png) | ![The part picker: a switch, its socket and its figures](docs/pictures/part-picker.png) |
| The Edit menu: a selected key's place, nudged in six axes. | The part picker: every part, with its socket, cap and figures. |

![Kappleikr, a one-handed welled board](docs/pictures/kappleikr.png)

### PCB board cases are untested

No case Lykill makes for a PCB board has yet been printed and tested with its PCB. Each one is built from the
board's published design files, and its fit to the real board (the PCB's seat, the screw positions, the switch
and connector openings, the clearances under the board) has not been checked on a print.

Expect to change or alter a PCB board's case before it fits. Print and test-fit it with your own PCB before you
rely on it, and treat the first print as a trial.

---

## 2. Architecture & Tech Stack

```text
lykill/
|-- ui/                     # Pure client-side CAD engine and web studio application
|   |-- src/
|   |   |-- components/     # 3D viewport, procedural CAD lofters, solid modeling, UI controls
|   |   |   \-- viewport/   # Three.js canvas, Manifold WASM solid CSG, procedural meshers
|   |   |-- data/           # Anthropometric hand biometrics, layouts, PCB presets
|   |   |-- stores/         # Zustand global reactive state slices
|   |   \-- types/          # Strict TypeScript CAD and hardware definitions
|   \-- public/             # The site's own files: the 404 page, robots.txt, the sitemap, the .htaccess
|-- assets/                 # Authentic 3D models (switches, sockets, MCUs, peripherals)
|-- docs/                   # Pictures of the app
|-- Scripts/                # Python tools: board import, part conversion
\-- src-tauri/              # Tauri v2 desktop wrapper configuration (planned, not released)
```

* **Kinematics & Spatial Math:** TypeScript SE(3) homogeneous matrix algebra, Z-up coordinate standard, anthropometric hand biometric solvers.
* **Solid CAD Modeling:** Google Manifold WASM (C++ compiled to WebAssembly for guaranteed watertight 2-manifold CSG boolean operations, STL generation).
* **Viewport & 3D Rendering:** Three.js, React Three Fiber (R3F), WebGL.
* **Studio UI:** React 18, TypeScript, Tailwind CSS, Zustand.
* **Desktop Application (planned):** Tauri v2.

---

## 3. Development Setup

### Prerequisites
* Node.js 18+
* npm

### Installation & Launch
```bash
# Clone the repository
git clone https://github.com/magealexstra/lykill.git
cd lykill

# Install dependencies and start the dev server
cd ui
npm install
npm run dev
```

The application will be available at [http://localhost:5174/](http://localhost:5174/).
See the complete developer guide in [RUN_DEV.md](RUN_DEV.md).

### Checks
```bash
cd ui
npm run gate    # typecheck (the app, the Vite files, the scripts) and lint
```

### The two versions
Lykill is one codebase built as two versions, used the same way:

* **The repository version** is what runs from this repository: the dev server (`npm run dev`) and the plain build
  (`npm run build`). It adds the writers: the header's Save and Save As write the board into
  `assets/keyboards/`, and the craft panel's Save, the hand measurement window's Save, Save As Thumb Cluster and the
  Part fit card's Save write into `assets/` beside it. Writing needs the dev server, which serves them.
* **The site version** (`npm run build:site`, a `vite build --mode site`) is the hosted copy: static files, no
  server, no save. The header carries Load alone. Your work stays in the browser for the session; it leaves as files.

In both, everything leaves from the Export tab (Export board file, Export craft file, Export hand profile) and comes
back through the header's Load, several files at once; a board, craft or hand profile whose name the app already has
loads beside it under the next free name (`astvaldr-2`).

### Compiling Production Build
```bash
cd ui
npm run build        # the repository version
npm run build:site   # the site version
```

### Tools for editing the code
The scripts the project is worked with are under `ui/scripts/` and run from `ui/`:

| Job | Command |
| :-- | :-- |
| Typecheck and lint | `npm run gate` |
| Check a board file against the schema | `npm run board:validate -- <lykill-board.json>` |
| Build a board headlessly and measure it | `npm run plate:check` |
| Check the DXF reader (a craft panel's Import DXF) | `npm run dxf:check` |
| Who depends on a file | `npm run graph -- <file>` |
| Who uses a symbol | `npm run morph:refs -- <name>` |
| Rename a symbol everywhere | `npm run morph:rename -- <file-or-folder> <name> <newName>` |
| Split a long file, or move declarations to a sibling | `npm run morph:split`, `npm run morph:extract` |
| Find code nothing uses | `npm run dead` |
| Measure the socket models, redraw the part pictures | `npm run sockets:measure`, `npm run parts:thumbs` |

`ui/scripts/morph/morph.README.md` describes the rename, split and move commands. `plate:check`, `parts:thumbs` and
the `looks:` scripts drive a headless Chromium through Playwright. The Python tools that import a board and convert a
part model are in `Scripts/` ([Scripts/README.md](Scripts/README.md)).

---

## 4. Contributing

This repository is written from the project's working repository, one commit per release, and that commit is the
source of the hosted copy of the same release. Nothing is committed here directly. The hosted copy is built with one
input this repository does not hold: the address its Support button opens (`VITE_SUPPORT_URL`, read from an untracked
`ui/.env.site.local`). A site build without it has no Support button and is otherwise the same.

A change is welcome as an issue or a pull request. A pull request is read here and applied by hand in the working
repository; it comes back in the next release rather than being merged, so it will be closed, not merged, when it
lands. Say in it what you changed and why, and run `npm run gate` first.

---

## 5. Where the boards and parts come from

Every board under `assets/keyboards/` and every part under `assets/peripherals/` carries its own record: a board's
`catalog` block in its `lykill-board.json`, and an `info.md` where the board has one; a part's `info.md` and
`dimensions.json`. The record
names the author, the source and the license, and the license file sits in the folder beside the files it covers.
The app lists them all under Credits in its header.

The records speak of "skemma". Skemma is the project's store of source files: the upstream repositories, the CAD
files the models were made from, the firmware files a board's keys were read from. It is not published. This
repository holds only what the app reads, so where a record says a file is "in skemma" or "kept in the sources
store", that file is not here; the record names where it came from.

---

## 6. Guides

* [Desktop Application & Tauri v2 Packaging Guide](DESKTOP_TAURI_GUIDE.md) (planned, not released)
* [Quickstart & Running Dev Guide](RUN_DEV.md)
* [The Python tools](Scripts/README.md)

---

## 7. License
Lykill is licensed under the GNU Affero General Public License, Version 3 (AGPLv3): see [LICENSE](LICENSE).

The boards, part models and fonts under `assets/` are other people's work where their records say so, each under its
own license: the license file sits in the folder beside the files it covers, and the app lists them under Credits, with
the notices of the libraries it is built with (`third-party-notices.txt` in a build).
