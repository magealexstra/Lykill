"""The one command that imports a new board from its folder.

Run from the repo root:

    .venv/bin/python -m Scripts.board_import.board_import_run --board-dir <dir> [--out-dir <dir>]
        [--sources-dir <dir>]

A folder holding a `.kicad_pcb` is a PCB board: the GLB of each half is written first, then
`lykill-njosn.json` and the draft `lykill-board.json`, which names a half's GLB because the
file is there. Any other folder is a layout board and gets the draft board file alone.
Everything goes into `--out-dir`, by default the board's own folder. A PCB board's KiCad
files live in skemma, never in the app: `--board-dir` is its skemma folder and `--out-dir`
its folder under `assets/keyboards/`.

A PCB board whose `--out-dir` already holds a `lykill-board.json` is REDRAFTED: what comes
from the PCB is refreshed and the work the file holds is carried across. Its models are
written again only when one is missing or the `.kicad_pcb` has changed since the njosn was
read. A layout board's file is never written over: the command refuses. `--keymap` is the
one exception, named: it places the board's `keymap` block in the existing file, read for
the switches as the file has them, and touches nothing else in it. A board's QMK files
live in skemma too: `--board-dir` is the folder that holds them and `--out-dir` the board's
folder under `assets/keyboards/`, whose `info.md` names the keymap by its path in
`--board-dir`.

`--sources-dir` names the board's folder in the sources store. A board whose `info.md`
names no keymap has its QMK files picked up from the `qmk-reference` there: the variant
whose key order fits the board is placed in the board's folder and named in its `info.md`
(when `--out-dir` is another folder they are read where they lie and nothing is placed).

The command ends by running the app's own validator on the file it wrote, and its exit
code is the validator's.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
import sys
from pathlib import Path

from Scripts.board_import.board_import_declaration_errors import DeclarationError
from Scripts.board_import.board_import_kicad import import_kicad_board
from Scripts.board_import.board_import_kicad_build import (
    NJOSN_FILE, WORKSPACE_ROOT, BoardImportError,
)
from Scripts.board_import.board_import_kicad_cli import KicadCliError
from Scripts.board_import.board_import_kicad_contour import ContourError
from Scripts.board_import.board_import_keymap_update import update_keymap
from Scripts.board_import.board_import_layout import import_layout_board
from Scripts.board_import.board_import_layout_errors import LayoutImportError
from Scripts.board_import.board_import_layout_source import BOARD_FILE_NAME
from Scripts.board_import.board_import_model import export_board_models

UI_DIR = WORKSPACE_ROOT / "ui"


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Import a new board from its folder: its models and its draft board file."
    )
    parser.add_argument("--board-dir", required=True, type=Path,
                        help="Board folder, absolute or relative to the repo root.")
    parser.add_argument("--out-dir", type=Path, default=None,
                        help="Folder for the files written; default is the board folder.")
    parser.add_argument("--sources-dir", type=Path, default=None,
                        help="The board's folder in the sources store, for its QMK files.")
    parser.add_argument("--keymap", action="store_true",
                        help="Place the keymap block in a layout board's existing file; "
                             "nothing else in it changes.")
    return parser.parse_args()


def absolute(path: Path) -> Path:
    return path if path.is_absolute() else (WORKSPACE_ROOT / path).resolve()


def import_board(board_dir: Path, out_dir: Path, sources_dir: Path | None) -> Path | None:
    """Write the board's files into `out_dir` and return the board file's path.

    Returns None when the board's declaration excludes it from import.
    """
    if any(board_dir.glob("*.kicad_pcb")):
        if _models_are_current(board_dir, out_dir):
            print("  Models: as they are (the PCB file has not changed).", file=sys.stderr)
        else:
            for path in export_board_models(board_dir, out_dir):
                print(f"  Written: {path}", file=sys.stderr)
        return import_kicad_board(board_dir, out_dir, sources_dir)
    return import_layout_board(board_dir, out_dir, sources_dir)


def _models_are_current(board_dir: Path, out_dir: Path) -> bool:
    """Whether a redraft can leave the models: every half the board file names has its
    GLB, and the PCB file is the one the njosn beside it was read from. A board file with
    no njosn yet was made from the PCB file that is there."""
    board_file = out_dir / BOARD_FILE_NAME
    if not board_file.exists():
        return False
    assets = json.loads(board_file.read_text(encoding="utf-8")).get("assets", {})
    glbs = [body["glbPath"] for body in assets.values()
            if isinstance(body, dict) and "glbPath" in body]
    if not glbs or not all((out_dir / Path(glb).name).is_file() for glb in glbs):
        return False
    njosn_file = out_dir / NJOSN_FILE
    if not njosn_file.exists():
        return True
    read_from = json.loads(njosn_file.read_text(encoding="utf-8"))["source"]
    pcb = board_dir / read_from["kicadFile"]
    return pcb.is_file() and hashlib.sha256(pcb.read_bytes()).hexdigest() == read_from["sha256"]


def main() -> int:
    args = parse_args()
    board_dir = absolute(args.board_dir)
    if not board_dir.is_dir():
        print(f"[error] Board directory not found: {board_dir}", file=sys.stderr)
        return 1
    out_dir = absolute(args.out_dir) if args.out_dir else board_dir
    board_file = out_dir / BOARD_FILE_NAME
    if args.keymap:
        sources = absolute(args.sources_dir) if args.sources_dir else None
        try:
            written = update_keymap(board_dir, out_dir, sources)
        except (DeclarationError, LayoutImportError) as exc:
            print(f"  [refused] {exc}", file=sys.stderr)
            return 1
        return subprocess.run(
            ["npm", "run", "-s", "board:validate", "--", str(written)], cwd=UI_DIR
        ).returncode
    if board_file.exists() and not any(board_dir.glob("*.kicad_pcb")):
        print(
            f"[refused] {board_file} exists and holds saved work; a layout board's file "
            f"is never written over. Nothing was written.",
            file=sys.stderr,
        )
        return 1

    try:
        sources_dir = absolute(args.sources_dir) if args.sources_dir else None
        written = import_board(board_dir, out_dir, sources_dir)
    except (DeclarationError, ContourError, KicadCliError, BoardImportError,
            LayoutImportError) as exc:
        print(f"  [refused] {exc}", file=sys.stderr)
        return 1
    if written is None:
        return 1
    return subprocess.run(
        ["npm", "run", "-s", "board:validate", "--", str(written)], cwd=UI_DIR
    ).returncode


if __name__ == "__main__":
    sys.exit(main())
