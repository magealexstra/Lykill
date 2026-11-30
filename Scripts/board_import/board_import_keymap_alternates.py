"""Finds a PCB's alternate key positions from the firmware's layout.

A PCB can carry a footprint for every key position of every layout the firmware offers (a
2u key drilled as one centred switch or two 1u ones; positions only some builds use). The
layout the default keymap's first layer is written for says which positions are keys: its
positions are paired to the half's key footprints by place, each on its own unit square,
the pairing that moves the keys least. The footprints no position takes are alternate
positions: footprints on the board, not keys on the keyboard.
"""

from __future__ import annotations

import math
from typing import Any

from scipy.optimize import linear_sum_assignment

from Scripts.board_import.board_import_keymap import layout_halves, unit_square

# Two keys are level on an axis when they differ by less than this share of the extent.
_LEVEL = 0.04
# A pairing stands when this share of the key pairs keep their order on each axis.
_ORDER_BAR = 0.9
# The pairing is redone on the footprints it kept, this many times at most: an alternate
# standing outside the keys' extent would skew the first.
_PASSES = 4


def _centres(layout: list[dict[str, Any]], group: list[int]) -> list[tuple[float, float]]:
    """The positions' centres, y up, as a board's switches are."""
    return [
        (layout[i]["x"] + layout[i].get("w", 1.0) / 2.0,
         -(layout[i]["y"] + layout[i].get("h", 1.0) / 2.0))
        for i in group
    ]


def _order_kept(
    drawn: list[tuple[float, float]], placed: list[tuple[float, float]], axis: int
) -> float:
    """The share of pairs standing the same way round on one axis in the layout and on the
    board; pairs level on that axis in either are not counted."""
    same = other = 0
    for a in range(len(drawn)):
        for b in range(a + 1, len(drawn)):
            d_drawn = drawn[a][axis] - drawn[b][axis]
            d_placed = placed[a][axis] - placed[b][axis]
            if abs(d_drawn) < _LEVEL or abs(d_placed) < _LEVEL:
                continue
            if (d_drawn > 0) == (d_placed > 0):
                same += 1
            else:
                other += 1
    return same / (same + other) if same + other else 1.0


def _under_wide(
    layout: list[dict[str, Any]], group: list[int], drawn: list[tuple[float, float]],
    placed: tuple[float, float],
) -> bool:
    """Whether a footprint no position took stands under a wide position: the layout draws
    a 2u key once where the PCB drills it as two 1u places, both fitted and one binding.
    It does when the position nearest it is wider than one unit and within a key pitch."""
    centres = _centres(layout, group)
    pitch = max(1.0 / ((max(c[0] for c in centres) - min(c[0] for c in centres)) or 1.0),
                1.0 / ((max(c[1] for c in centres) - min(c[1] for c in centres)) or 1.0))
    away = [math.hypot(dx - placed[0], dy - placed[1]) for dx, dy in drawn]
    nearest = min(range(len(group)), key=away.__getitem__)
    return round(layout[group[nearest]].get("w", 1.0)) > 1 and away[nearest] <= pitch * 1.05


def _overlap_spares(
    ids: list[str], overlapping: dict[str, set[str]], far: dict[str, float], count: int
) -> list[str]:
    """Up to `count` footprints to leave out so that none left overlaps another: switches
    whose bodies overlap are never fitted together. Each time, the one that overlaps the
    most others goes (a centre footprint between two 1u keys overlaps both); of two that
    overlap alike, the one farther from every layout position (`far`)."""
    kept = set(ids)
    spares: list[str] = []
    while len(spares) < count:
        crowded = {i: len(overlapping[i] & kept) for i in ids if i in kept}
        worst = max(crowded, key=lambda i: (crowded[i], far[i]), default=None)
        if worst is None or crowded[worst] == 0:
            break
        kept.discard(worst)
        spares.append(worst)
    return spares


def alternate_switch_ids(
    layout: list[dict[str, Any]], switches: list[dict[str, Any]], side: str,
    split: bool, overlapping: dict[str, set[str]],
) -> list[str] | None:
    """The ids of the switches that are alternate positions, in the order given; None when
    the layout does not fit the switches (their order against the layout's is not kept).

    `switches` are one half's key footprints, in the board file's frame. A `split` layout
    is cut at its widest gap and the half `side` is paired; any other layout is paired
    whole. `overlapping` gives, by switch id, the ids of the footprints whose switch
    bodies its own overlaps. The footprints over the layout's count are found in two
    steps: first those that overlap others, then, among the rest, those no position is
    nearest to.
    """
    if any("x" not in pos or "y" not in pos for pos in layout):
        return None
    if split:
        group = layout_halves(layout, ["left", "right"])[0 if side == "left" else 1]
    else:
        group = list(range(len(layout)))
    ids = [s["id"] for s in switches]
    drawn = unit_square(_centres(layout, group))
    every = unit_square([(float(s["x"]), float(s["y"])) for s in switches])
    far = {
        s["id"]: min((px - dx) ** 2 + (py - dy) ** 2 for dx, dy in drawn)
        for s, (px, py) in zip(switches, every)
    }
    room = sum(max(round(layout[i].get("w", 1.0)) - 1, 0) for i in group)
    spares = _overlap_spares(ids, overlapping, far, len(switches) - len(group) - room)
    pool = [i for i, s in enumerate(switches) if s["id"] not in spares]
    left_out = set(spares)
    for _ in range(_PASSES):
        placed = unit_square([(float(switches[i]["x"]), float(switches[i]["y"])) for i in pool])
        cost = [[(px - dx) ** 2 + (py - dy) ** 2 for px, py in placed] for dx, dy in drawn]
        rows, cols = linear_sum_assignment(cost)
        taken = set(cols)
        gone = [i for c, i in enumerate(pool)
                if c not in taken and not _under_wide(layout, group, drawn, placed[c])]
        if not gone:
            break
        left_out.update(switches[i]["id"] for i in gone)
        pool = [i for i in pool if switches[i]["id"] not in left_out]
    pairs_drawn = [drawn[r] for r in rows]
    pairs_placed = [placed[c] for c in cols]
    if min(_order_kept(pairs_drawn, pairs_placed, 0),
           _order_kept(pairs_drawn, pairs_placed, 1)) < _ORDER_BAR:
        return None
    return [i for i in ids if i in left_out]
