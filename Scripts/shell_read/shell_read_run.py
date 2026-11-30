"""The command that drafts a board from its printed shell.

Run from the repo root:

    .venv/bin/python -m Scripts.shell_read.shell_read_run --board-dir <dir> [--out-dir <dir>]

The folder holds the board's `info.md` and its shell or its flat switch plate as STL: one
file when the declaration's `Source Halves` is `one` (the hand it names; the other half is
its mirror); when it is `both`, one file holding the two halves side by side, or two files
with `left` and `right` in their names. The command finds
every switch hole and every round opening of the plate (a trackball's, an encoder's),
writes each as a posed switch into a draft `lykill-board.json`, and assigns no finger, row
or thumb: that is done in the app, where a round opening's place is given to neither. The
command lists each round opening's id and diameter.

The command refuses to run when `--out-dir` already holds a `lykill-board.json`. It ends
by running the app's own validator on the file it wrote, and its exit code is the
validator's.
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path

from Scripts.board_import.board_import_declaration_errors import DeclarationError
from Scripts.board_import.board_import_declaration_provenance import (
    BoardDeclaration, read_declaration,
)
from Scripts.board_import.board_import_kicad import board_id_from_dir
from Scripts.board_import.board_import_layout_source import BOARD_FILE_NAME
from Scripts.shell_read.shell_read_board import build_board, round_opening_lines
from Scripts.shell_read.shell_read_frame import SwitchPose, switch_poses
from Scripts.shell_read.shell_read_holes import (
    ShellReadError, find_holes, load_shell, named_half, split_halves,
)
from Scripts.shell_read.shell_read_rounds import find_round_openings

WORKSPACE_ROOT = Path(__file__).resolve().parents[2]
UI_DIR = WORKSPACE_ROOT / "ui"


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Draft a board from its printed shell: every switch hole as a posed switch."
    )
    parser.add_argument("--board-dir", required=True, type=Path,
                        help="Board folder, absolute or relative to the repo root.")
    parser.add_argument("--out-dir", type=Path, default=None,
                        help="Folder for the board file; default is the board folder.")
    parser.add_argument("--turn-deg", type=float, default=0.0,
                        help="Turn the model about its up, counter-clockwise from above, to "
                             "bring the board's far side to +y.")
    parser.add_argument("--flip", action="store_true",
                        help="A flat plate drawn top down: read it from its other side.")
    return parser.parse_args()


def absolute(path: Path) -> Path:
    return path if path.is_absolute() else (WORKSPACE_ROOT / path).resolve()


def shell_files(board_dir: Path, declaration: BoardDeclaration) -> dict[str, Path]:
    """The model of each hand the folder holds, by the declaration's own account.

    One file under the key `both` holds the two halves side by side.
    """
    found = sorted(p for p in board_dir.iterdir() if p.suffix.lower() == ".stl")
    if declaration.bodies != "split":
        raise ShellReadError(f"{board_dir}: only a split board's shell is read")
    if declaration.source_halves == "one":
        if len(found) != 1:
            raise ShellReadError(
                f"{board_dir}: 'Source Halves: one' needs exactly one .stl, found {len(found)}"
            )
        return {declaration.native_hand: found[0]}
    if len(found) == 1:
        return {"both": found[0]}
    by_hand = {
        hand: [p for p in found if hand in p.name.lower()] for hand in ("left", "right")
    }
    for hand, paths in by_hand.items():
        if len(paths) != 1:
            raise ShellReadError(
                f"{board_dir}: 'Source Halves: both' needs one .stl holding both halves, or "
                f"exactly one with '{hand}' in its name; found {len(paths)} for {hand}"
            )
    return {hand: paths[0] for hand, paths in by_hand.items()}


def read_model(
    path: Path, both: bool, hand: str, turn_deg: float, flip: bool
) -> dict[str, list[SwitchPose]]:
    """The switch poses of one model: both halves by hand, or the one half `hand` names."""
    mesh = load_shell(path)
    holes = find_holes(mesh)
    if not holes:
        raise ShellReadError(f"{path}: no switch hole found")
    openings = holes + find_round_openings(mesh)
    parts = split_halves(openings, path) if both else {hand: named_half(openings, hand, path)}
    halves = {}
    for hand, part in parts.items():
        if not any(hole.opening_mm is None for hole in part):
            raise ShellReadError(f"{path}: the {hand} half holds no switch hole")
        halves[hand] = switch_poses(mesh, part, path.name, turn_deg, flip)
    rounds = sum(1 for poses in halves.values() for pose in poses if pose.opening_mm is not None)
    print(
        f"  Model: {path.name}  Switch holes: {len(holes)}  Round openings: {rounds}",
        file=sys.stderr,
    )
    return halves


def read_halves(
    shells: dict[str, Path], turn_deg: float, flip: bool
) -> dict[str, list[SwitchPose]]:
    if "both" in shells:
        return read_model(shells["both"], True, "", turn_deg, flip)
    return {
        hand: read_model(path, False, hand, turn_deg, flip)[hand]
        for hand, path in shells.items()
    }


def draft_board(board_dir: Path, out_dir: Path, turn_deg: float, flip: bool) -> Path | None:
    """Write the draft board file into `out_dir`; None when the board is declared excluded."""
    board_id = board_id_from_dir(board_dir)
    declaration = read_declaration(board_dir)
    if not declaration.is_supported:
        print(
            f"  [skip] {board_id} is declared excluded: {declaration.exclusion_reason}",
            file=sys.stderr,
        )
        return None
    shells = shell_files(board_dir, declaration)
    halves = read_halves(shells, turn_deg, flip)
    found = sum(len(poses) for poses in halves.values()) * (2 if len(halves) == 1 else 1)
    if declaration.total_keys is not None and declaration.total_keys != found:
        print(
            f"  [warn] {board_id} declares {declaration.total_keys} keys; "
            f"the shell gives {found}",
            file=sys.stderr,
        )
    board = build_board(board_id, declaration, halves)
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / BOARD_FILE_NAME
    out_path.write_text(json.dumps(board, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"  Written: {out_path}  Switches: {len(board['switches'])}", file=sys.stderr)
    standard = board["hardware"].get("switchCompatibility")
    if board["posedBy"] == "ergonomics":
        print(
            f"  Spacing: {standard[0] if standard else 'neither MX nor Choc; none written'}",
            file=sys.stderr,
        )
    for line in round_opening_lines(halves):
        print(line, file=sys.stderr)
    return out_path


def main() -> int:
    args = parse_args()
    board_dir = absolute(args.board_dir)
    if not board_dir.is_dir():
        print(f"[error] Board directory not found: {board_dir}", file=sys.stderr)
        return 1
    out_dir = absolute(args.out_dir) if args.out_dir else board_dir
    board_file = out_dir / BOARD_FILE_NAME
    if board_file.exists():
        print(
            f"[refused] {board_file} exists and holds saved work; nothing was written.",
            file=sys.stderr,
        )
        return 1
    try:
        written = draft_board(board_dir, out_dir, args.turn_deg, args.flip)
    except (DeclarationError, ShellReadError) as exc:
        print(f"  [refused] {exc}", file=sys.stderr)
        return 1
    if written is None:
        return 1
    return subprocess.run(
        ["npm", "run", "-s", "board:validate", "--", str(written)], cwd=UI_DIR
    ).returncode


if __name__ == "__main__":
    sys.exit(main())
