"""
A part's STL or STEP to the app's GLB: millimetres, Z up (or the file's own Y up), flat normals,
no colour.

Run from the repo root:

    .venv/bin/python -m Scripts.part_convert.part_convert_run <in.stl|in.step> <out.glb> [options]

An STL is a Y-up CAD export and is turned to Z up, with its highest point (or `--top-at`) at z 0.
A STEP is kept in its own axes and position unless an option moves it. The options, in the order
they are applied:

    --y-up             a STEP drawn Y up turns to Z up (an STL always does)
    --keep-axes        no turn, STL or STEP: Y stays up, as in the app's seated mount frame, and
                       the file keeps its position unless an option moves it
    --yaw-deg <deg>    degrees about the up axis (Z, or Y with --keep-axes), right-handed
    --top-at <mm>      the up coordinate of the top face after the turn; it is lowered to 0
    --shift-x-mm, --shift-y-mm, --shift-z-mm <mm>   added last
    --drop-solid <n>   leave out the STEP's solid number n (repeatable), counted from 0

Prints nothing; the GLB is the output.
"""

from __future__ import annotations

import argparse
from pathlib import Path

from Scripts.part_convert.part_convert_frame import to_app_frame
from Scripts.part_convert.part_convert_glb import write_glb
from Scripts.part_convert.part_convert_read import read_step, read_stl

STL_SUFFIX = ".stl"
STEP_SUFFIXES = (".step", ".stp")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="A part's STL or STEP to the app's GLB.")
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    turn = parser.add_mutually_exclusive_group()
    turn.add_argument("--y-up", action="store_true")
    turn.add_argument("--keep-axes", action="store_true")
    parser.add_argument("--yaw-deg", type=float, default=0.0)
    parser.add_argument("--top-at", type=float, default=None)
    parser.add_argument("--shift-x-mm", type=float, default=0.0)
    parser.add_argument("--shift-y-mm", type=float, default=0.0)
    parser.add_argument("--shift-z-mm", type=float, default=0.0)
    parser.add_argument("--drop-solid", type=int, action="append", default=[])
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    suffix = args.source.suffix.lower()
    shift = (args.shift_x_mm, args.shift_y_mm, args.shift_z_mm)
    if suffix == STL_SUFFIX:
        mesh = read_stl(args.source)
        y_up = True
    elif suffix in STEP_SUFFIXES:
        mesh = read_step(args.source, set(args.drop_solid))
        y_up = args.y_up
    else:
        raise SystemExit(f"{args.source}: expected .stl, .step or .stp")
    top_at = args.top_at
    if top_at is None and (suffix != STL_SUFFIX or args.keep_axes):
        top_at = 0.0
    placed = to_app_frame(mesh, y_up, args.keep_axes, args.yaw_deg, top_at, shift)
    write_glb(placed, args.output)


if __name__ == "__main__":
    main()
