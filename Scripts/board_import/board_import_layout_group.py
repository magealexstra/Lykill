"""Groups a layout's keys: the thumb row, halves, and column and row numbers."""

from __future__ import annotations

from typing import Any

from Scripts.board_import.board_import_layout_errors import LayoutImportError
from Scripts.board_import.board_import_layout_mm import round3

COL_TOLERANCE_MM = 3.0
# A bottom row of more keys than this is a finger row, not a thumb row.
THUMB_ROW_MAX_KEYS = 5


def mark_thumb_row(keys: list[dict[str, Any]], side: str) -> None:
    """Set one `thumbGroupId` on the keys of a body's thumb row, in place.

    The thumb row is the body's bottom row: the keys of its last `row` that sit below
    every key of the other rows (a key of that row standing among the rows above, an
    encoder's, is not in it). A bottom row of more than `THUMB_ROW_MAX_KEYS` keys, or a
    body of one row, has no thumb row and no key is marked. Run after `assign_col_row`.
    """
    last_row = max(k["row"] for k in keys)
    above = [k["y_mm"] for k in keys if k["row"] != last_row]
    if not above:
        return
    bottom = [k for k in keys if k["row"] == last_row and k["y_mm"] < min(above)]
    if not bottom or len(bottom) > THUMB_ROW_MAX_KEYS:
        return
    for k in bottom:
        k["thumbGroupId"] = f"{side}-thumb-row"


def recenter(keys: list[dict[str, Any]]) -> None:
    """Move a body's keys so their mean position is the origin, in place."""
    cx = sum(k["x_mm"] for k in keys) / len(keys)
    cy = sum(k["y_mm"] for k in keys) / len(keys)
    for k in keys:
        k["x_mm"] = round3(k["x_mm"] - cx)
        k["y_mm"] = round3(k["y_mm"] - cy)


def partition_split(
    keys: list[dict[str, Any]], board_id: str
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Assign each key of a declared split board to the left or right half.

    That a board is split is declared. Which half a key is on comes from the source,
    in order of authority:

    1. The key's own label: `L_` or `R_` on every key.
    2. The matrix row band: the first half of the row range is the left hand.

    Geometry only corroborates. When the partition disagrees with the X distribution
    (the left half must sit at lower mean X) the board is refused.
    """
    labelled = [k for k in keys if k.get("hand")]
    if labelled:
        if len(labelled) != len(keys):
            raise LayoutImportError(
                f"{board_id}: {len(labelled)} of {len(keys)} keys carry an L_/R_ "
                f"label. A partly-labelled board is ambiguous; label all or none."
            )
        left = [k for k in keys if k["hand"] == "left"]
        right = [k for k in keys if k["hand"] == "right"]
        source = "key labels"
    else:
        rows = sorted({k["matrix_row"] for k in keys if k.get("matrix_row") is not None})
        if len(rows) < 2 or len(rows) % 2 != 0:
            raise LayoutImportError(
                f"{board_id}: declared split, but its keys carry no L_/R_ labels and "
                f"no even matrix row band to divide ({len(rows)} distinct rows). Add "
                f"handedness to the source or correct the declaration."
            )
        left_rows = set(rows[:len(rows) // 2])
        left = [k for k in keys if k.get("matrix_row") in left_rows]
        right = [k for k in keys if k.get("matrix_row") not in left_rows]
        source = f"matrix row band (rows {sorted(left_rows)} = left)"

    if not left or not right:
        raise LayoutImportError(
            f"{board_id}: partition by {source} put every key on one side "
            f"({len(left)} left, {len(right)} right)."
        )

    left_x = sum(k["x_mm"] for k in left) / len(left)
    right_x = sum(k["x_mm"] for k in right) / len(right)
    if left_x >= right_x:
        raise LayoutImportError(
            f"{board_id}: partition by {source} puts the left half at mean X "
            f"{left_x:.1f} and the right at {right_x:.1f}. The declaration and the "
            f"geometry disagree and one of them is wrong."
        )
    return left, right


def assign_col_row(
    keys: list[dict[str, Any]], side: str, matrix_total_rows: int, is_split: bool
) -> None:
    """Set `col` and `row` on each key, from the matrix when the source has one.

    The matrix is the designer's declaration and is used as it is. Only a split board's
    rows are halved: both halves share one matrix (rows 0-4 left, 5-9 right), so a
    half's row is `matrix_row % rows_per_side`. A unibody keeps its single band.

    Without a matrix, columns come from X proximity (col 0 is the outermost column of
    the side) and rows from Y within a column (row 0 is the top).
    """
    if any(k.get("matrix_row") is not None for k in keys):
        rows_per_side = matrix_total_rows // 2 if is_split and matrix_total_rows >= 2 else 0
        for k in keys:
            matrix_row = k.get("matrix_row") or 0
            k["col"] = k.get("matrix_col") or 0
            k["row"] = matrix_row % rows_per_side if rows_per_side else matrix_row
        return

    centres = [
        x * COL_TOLERANCE_MM
        for x in sorted({round(k["x_mm"] / COL_TOLERANCE_MM) for k in keys})
    ]
    ordered = sorted(centres, reverse=side == "right")
    index_of = {centre: i for i, centre in enumerate(ordered)}

    columns: dict[int, list[dict[str, Any]]] = {}
    for k in keys:
        nearest = min(centres, key=lambda c: abs(c - k["x_mm"]))
        k["col"] = index_of[nearest]
        columns.setdefault(k["col"], []).append(k)
    for members in columns.values():
        for row, k in enumerate(sorted(members, key=lambda m: m["y_mm"], reverse=True)):
            k["row"] = row
