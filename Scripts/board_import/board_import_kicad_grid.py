"""Assigns and orients the positional column and row of a body's switches."""

from __future__ import annotations

from typing import Any


def assign_col_row(switches: list[dict[str, Any]]) -> None:
    """Assign positional col and row indices by clustering X, then Y.

    These are positional indices only. They carry no anatomical meaning: col 3 is not
    "the middle finger". Nothing here infers intent; it orders what is physically
    present.
    """
    if not switches:
        return
    xs = sorted(s["x"] for s in switches)
    columns: list[list[float]] = [[xs[0]]]
    for x in xs[1:]:
        if x - columns[-1][-1] > 9.0:
            columns.append([x])
        else:
            columns[-1].append(x)
    centres = [sum(c) / len(c) for c in columns]

    for switch in switches:
        switch["col"] = min(range(len(centres)), key=lambda i: abs(switch["x"] - centres[i]))
    for col in {s["col"] for s in switches}:
        members = sorted((s for s in switches if s["col"] == col), key=lambda s: -s["y"])
        for row, switch in enumerate(members):
            switch["row"] = row


def orient_columns_to_contract(switches: list[dict[str, Any]], side: str) -> None:
    """Renumber columns so col 0 is the outermost of this body.

    Column 0 is the outermost column of a body and the numbers increase inward, toward
    the side that faces the midline, on both the left and the right body. Outermost
    means least X on a left body and greatest X on a right body. The ergonomics engine
    counts from the outermost column, so a reversed index would rotate every column
    away from the centre instead of toward it.

    Only the direction is corrected, never the grouping: columns keep their membership
    and are relabelled `maxCol - col`, so a matrix-derived board keeps its
    correspondence to the wiring. A `center` body has no midline and is left as it is.
    """
    if side not in ("left", "right"):
        return
    members = [s for s in switches if s.get("side") == side]
    if not members:
        return

    by_col: dict[int, list[float]] = {}
    for s in members:
        by_col.setdefault(s["col"], []).append(s["x"])
    if len(by_col) < 2:
        return

    means = {c: sum(v) / len(v) for c, v in by_col.items()}
    lo_col, hi_col = min(means), max(means)
    outermost_is_low_x = side == "left"
    if (means[lo_col] < means[hi_col]) == outermost_is_low_x:
        return

    max_col = max(by_col)
    for s in members:
        s["col"] = max_col - s["col"]


def validate_key_grid(switches: list[dict[str, Any]], board_id: str) -> list[str]:
    """Report a col/row grid that cannot describe a supported board.

    Two shapes: a row-staggered layout, which lykill does not support, whose keys sit
    a fraction of a key apart in X so that nothing clusters them into columns (61 keys
    as 3 columns of 41 rows; no keyboard half has more than about six rows, so a large
    row count signals failed column assignment); and two keys sharing a (col, row)
    cell, which means an ambiguous matrix such as alternate-layout keys declared at
    one matrix position.

    The warnings are reported and not fatal: the geometry is still right and the board
    still renders. What breaks is whatever indexes by column.
    """
    warnings: list[str] = []
    by_side: dict[str, list[dict[str, Any]]] = {}
    for s in switches:
        by_side.setdefault(s["side"], []).append(s)

    for side, keys in by_side.items():
        rows = max(k["row"] for k in keys) + 1
        cols = max(k["col"] for k in keys) + 1
        if rows > 8:
            warnings.append(
                f"{board_id} [{side}]: col/row assignment produced {cols} columns x "
                f"{rows} rows for {len(keys)} keys. No supported board has that many "
                f"rows; this is the signature of a row-staggered layout, which lykill "
                f"does not support. Positions are still correct; anything indexed by "
                f"column is not."
            )
        cells = {(k["col"], k["row"]) for k in keys}
        if len(cells) != len(keys):
            warnings.append(
                f"{board_id} [{side}]: {len(keys) - len(cells)} keys share a "
                f"(col, row) cell. The matrix is ambiguous, usually alternate-layout "
                f"keys declared at one matrix position."
            )
    return warnings
