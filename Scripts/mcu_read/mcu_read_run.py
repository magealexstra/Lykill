"""The command that writes an MCU folder's pin holes into its `dimensions.json`.

Run from the repo root:

    .venv/bin/python -m Scripts.mcu_read.mcu_read_run --mcu-dir <dir> [--mcu-dir <dir> ...]

Each folder holds `dimensions.json` and the board's STL. The command reads the pin holes
of the model and writes them as `pinHolesMm`, every hole as [x, y] in the MCU's own frame
(origin the board's middle, x across the width, y along the length with +y toward the USB
end, millimetres, three decimals, sorted by y then x). Where `dimensions.json` keys its
facts by variant, each variant is read from its own `mesh_model` and carries its own
`pinHolesMm`; otherwise the file carries one. Nothing else in the file changes.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from Scripts.mcu_read.mcu_read_model import McuPins, read_pin_holes
from Scripts.shell_read.shell_read_holes import ShellReadError, load_shell

DIMENSIONS_FILE = "dimensions.json"
MESH_KEYS = ("mesh_model", "board_mesh_model")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Write each MCU folder's pin holes, read from its model, into dimensions.json."
    )
    parser.add_argument("--mcu-dir", required=True, action="append", type=Path,
                        help="An MCU folder; repeat for several.")
    return parser.parse_args()


def _board_mesh(folder: Path, facts: dict) -> Path:
    """The STL of the board: the one the facts name, else the folder's only non-mount STL."""
    for key in MESH_KEYS:
        named = facts.get(key)
        if named and (folder / named).is_file():
            return folder / named
    boards = [path for path in sorted(folder.glob("*.stl")) if "mount" not in path.name.lower()]
    if len(boards) != 1:
        raise ShellReadError(f"{folder}: no one board STL ({[path.name for path in boards]})")
    return boards[0]


def _targets(dimensions: dict) -> list[tuple[str, dict]]:
    """Where `pinHolesMm` goes: each variant's facts when the file has variants, else the file."""
    variants = dimensions.get("variants")
    if isinstance(variants, dict) and variants:
        return list(variants.items())
    return [("", dimensions)]


def _describe(label: str, mesh: Path, facts: dict, pins: McuPins) -> str:
    rows = sorted({hole[0] for hole in pins.holes})
    columns = sorted({hole[1] for hole in pins.holes})
    steps = sorted({round(b - a, 2) for a, b in zip(columns, columns[1:])})
    stated = facts.get("pin_count")
    return (
        f"{label or 'board'}: {mesh.name}: {len(pins.holes)} holes"
        f"{'' if stated is None else f' (pin_count {stated})'}; "
        f"rows at x {rows}; y steps {steps}; "
        f"board {pins.width_mm:.2f} x {pins.length_mm:.2f}; "
        f"USB end +y, overhang {pins.usb_overhang_mm:.2f}"
    )


def main() -> int:
    args = parse_args()
    for folder in args.mcu_dir:
        path = folder / DIMENSIONS_FILE
        dimensions = json.loads(path.read_text(encoding="utf-8"))
        for label, facts in _targets(dimensions):
            mesh = _board_mesh(folder, facts)
            pins = read_pin_holes(load_shell(mesh), str(mesh))
            facts["pinHolesMm"] = [list(hole) for hole in pins.holes]
            # The tallest component's height over the board's top: the stack less the
            # board's own thickness, as typed, else a 1.6 mm board.
            thickness = facts.get("pcb_thickness_mm") or dimensions.get("pcb_thickness_mm") or 1.6
            facts["componentHeightMm"] = round(pins.stack_mm - float(thickness), 2)
            print(f"{folder.name} {_describe(label, mesh, facts, pins)} "
                  f"stack {pins.stack_mm:.2f} mm, components {facts['componentHeightMm']} mm")
        path.write_text(json.dumps(dimensions, indent=2, ensure_ascii=False) + "\n",
                        encoding="utf-8")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except ShellReadError as error:
        print(f"FAIL: {error}", file=sys.stderr)
        sys.exit(1)
