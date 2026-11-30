"""Builds the draft board dict of a layout source."""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from Scripts.board_import.board_import_declaration_anatomical import (
    apply_anatomical_declaration, parse_anatomical_declaration,
)
from Scripts.board_import.board_import_declaration_provenance import BoardDeclaration
from Scripts.board_import.board_import_keymap_pickup import keymap_for_board
from Scripts.board_import.board_import_kicad_grid import orient_columns_to_contract
from Scripts.board_import.board_import_layout_group import (
    assign_col_row, mark_thumb_row, partition_split, recenter,
)
from Scripts.board_import.board_import_layout_mm import kle_keys_to_mm, round3
from Scripts.board_import.board_import_layout_source import LayoutSource
from Scripts.board_import.board_import_pose import default_pose_defaults


_SIDE_PREFIX = {"left": "L", "right": "R", "center": "C"}
# The board file's `sourceFormat` for each layout format; a QMK layout is "manual".
_SOURCE_FORMAT = {"via": "via", "kle": "kle", "qmk": "manual"}


def _make_switch(k: dict[str, Any], side: str, index: int) -> dict[str, Any]:
    """The switch dict of one key. Its id is its matrix position, else its index."""
    if k["matrix_row"] is not None and k["matrix_col"] is not None:
        switch_id = f"{_SIDE_PREFIX[side]}_M{k['matrix_row']}C{k['matrix_col']}"
    else:
        switch_id = f"{_SIDE_PREFIX[side]}_SW{index}"
    switch: dict[str, Any] = {
        "id": switch_id,
        "side": side,
        "x": k["x_mm"],
        "y": k["y_mm"],
        "z": 0.0,
        "rotationDeg": round3(k["r"]),
        "col": k["col"],
        "row": k["row"],
        "thumbGroupId": k.get("thumbGroupId"),
        "thumbGroupModular": False,
        "unitWidth": round3(k["w"]),
    }
    # A standard 1.0 height is omitted; only a declared height is written.
    unit_height = round3(k["h"])
    if unit_height != 1.0:
        switch["unitHeight"] = unit_height
    return switch


def _split_switches(
    mm_keys: list[dict[str, Any]], board_id: str, matrix_rows: int
) -> list[dict[str, Any]]:
    """The switches of a split board, each half centred."""
    left, right = partition_split(mm_keys, board_id)
    switches: list[dict[str, Any]] = []
    for side, keys in (("left", left), ("right", right)):
        recenter(keys)
        assign_col_row(keys, side, matrix_rows, is_split=True)
        mark_thumb_row(keys, side)
        switches.extend(_make_switch(k, side, i) for i, k in enumerate(keys))
    # The matrix numbers columns across the whole board, so one hand comes out reversed.
    orient_columns_to_contract(switches, "left")
    orient_columns_to_contract(switches, "right")
    return switches


def build_board(
    board_dir: Path,
    board_id: str,
    board_name: str,
    source: LayoutSource,
    raw_keys: list[dict[str, Any]],
    declaration: BoardDeclaration,
    sources_dir: Path | None = None,
    stage: bool = False,
) -> dict[str, Any]:
    """The draft board dict. Topology comes from the declaration, never from geometry.
    `sources_dir` and `stage` are the QMK pick-up's: where the board's firmware lies, and
    whether the files picked up are placed in the board's folder."""
    mm_keys = kle_keys_to_mm(raw_keys)
    bodies = declaration.emitted_bodies()
    is_split = declaration.bodies == "split"
    matrix_rows = source.data["matrix"].get("rows", 0) if source.fmt == "via" else 0

    if is_split:
        switches = _split_switches(mm_keys, board_id, matrix_rows)
    else:
        body = bodies[0]
        recenter(mm_keys)
        assign_col_row(mm_keys, body, matrix_rows, is_split=False)
        mark_thumb_row(mm_keys, body)
        switches = [_make_switch(k, body, i) for i, k in enumerate(mm_keys)]

    # The declaration resolves thumb identity; the board file itself never carries
    # `isThumb` or `anatomicalCol`.
    apply_anatomical_declaration(switches, parse_anatomical_declaration(board_dir))
    for s in switches:
        s.pop("isThumb", None)
        s.pop("anatomicalCol", None)

    board: dict[str, Any] = {
        "id": board_id,
        "name": board_name,
        "sourceFormat": _SOURCE_FORMAT[source.fmt],
        # A layout's switches are flat seats: the hand model poses the board.
        "posedBy": "ergonomics",
        "poseDefaults": default_pose_defaults(),
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "topology": {"isSplit": is_split, "bodies": bodies, "isReversible": False},
        "switches": switches,
        "peripherals": [],
        "geometry": {},
        "hardware": {},
        # A layout board has no mesh and names no file: its sources are kept outside the app.
        "assets": {},
        "catalog": {},
    }
    # An optional block is absent, not empty, when the board declares nothing.
    keymap = keymap_for_board(board_dir, declaration, switches, sources_dir, stage)
    if keymap:
        board["keymap"] = keymap
    return board
