"""Parses a Via, QMK or KLE layout into raw key dicts in KLE units.

Every raw key carries `kle_x`, `kle_y`, `r`, `rx`, `ry`, `w`, `matrix_row`,
`matrix_col` and `hand`; a Via or KLE key also carries `h`.
`board_import_layout_mm` turns them into millimetres.
"""

from __future__ import annotations

import re
from typing import Any

from Scripts.board_import.board_import_layout_errors import LayoutImportError
from Scripts.board_import.board_import_layout_kle import KleCursor
from Scripts.board_import.board_import_layout_source import LayoutSource


def _raw_key(
    cursor: KleCursor, matrix_row: int | None, matrix_col: int | None
) -> dict[str, Any]:
    return {
        "kle_x": cursor.x,
        "kle_y": cursor.y,
        "r": cursor.r,
        "rx": cursor.rx,
        "ry": cursor.ry,
        "w": cursor.w,
        "h": cursor.h,
        "matrix_row": matrix_row,
        "matrix_col": matrix_col,
        "hand": None,
    }


def _matrix_position(label: str) -> tuple[int | None, int | None]:
    """The `row,col` matrix position a Via label opens with.

    A label may carry further legend lines after a newline (an encoder-adjacent cell,
    `5,4\\n\\n\\n0,1`); only the first line is the position.
    """
    parts = label.split("\n", 1)[0].strip().split(",")
    if len(parts) != 2:
        return None, None
    try:
        return int(parts[0]), int(parts[1])
    except ValueError:
        return None, None


def _walk_rows(rows: list[Any], via_labels: bool) -> list[dict[str, Any]]:
    """Walk KLE rows with the cursor; a Via label also names the matrix position."""
    keys: list[dict[str, Any]] = []
    cursor = KleCursor()
    first_row = True
    for row in rows:
        if not isinstance(row, list):
            continue
        if not first_row:
            cursor.reset_for_new_row()
        first_row = False
        for item in row:
            if isinstance(item, dict):
                cursor.apply_props(item)
            elif isinstance(item, str):
                if not cursor.decal:
                    position = _matrix_position(item) if via_labels else (None, None)
                    keys.append(_raw_key(cursor, *position))
                cursor.advance()
    return keys


def _parse_qmk(data: dict[str, Any]) -> list[dict[str, Any]]:
    """The first layout of a QMK JSON.

    Each key carries absolute `x` and `y` in KLE units, `matrix` (or flat `row` and
    `col`) and, for a rotated cluster, `r`, `rx` and `ry`. An omitted rotation origin is
    zero, as in KLE's reference deserializer. A label prefixed `L_` or `R_` names the
    key's hand.
    """
    first_layout = next(iter(data["layouts"].values()))
    keys: list[dict[str, Any]] = []
    for k in first_layout["layout"]:
        matrix = k.get("matrix")
        matrix_row = matrix[0] if matrix else k.get("row")
        matrix_col = matrix[1] if matrix and len(matrix) > 1 else k.get("col")
        label = str(k.get("label", ""))
        hand = None
        if re.match(r"^L[_-]", label):
            hand = "left"
        elif re.match(r"^R[_-]", label):
            hand = "right"
        keys.append({
            "kle_x": float(k.get("x", 0.0)),
            "kle_y": float(k.get("y", 0.0)),
            "r": float(k.get("r", 0.0)),
            "rx": float(k.get("rx", 0.0)),
            "ry": float(k.get("ry", 0.0)),
            "w": float(k.get("w", 1.0)),
            "matrix_row": matrix_row,
            "matrix_col": matrix_col,
            "hand": hand,
        })
    return keys


def parse_layout(source: LayoutSource) -> list[dict[str, Any]]:
    """The raw keys of a layout source. Raises `LayoutImportError` when it holds none."""
    if source.fmt == "via":
        keys = _walk_rows(source.data["layouts"].get("keymap", []), via_labels=True)
    elif source.fmt == "qmk":
        keys = _parse_qmk(source.data)
    else:
        keys = _walk_rows(source.data, via_labels=False)
    if not keys:
        raise LayoutImportError(f"No keys extracted from {source.path.name}.")
    return keys
