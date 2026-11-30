"""Turns raw KLE-unit keys into millimetres in the board file's coordinate frame."""

from __future__ import annotations

import math
from typing import Any

KLE_UNIT_MM = 19.05


def round3(value: float) -> float:
    return round(value, 3)


def normalize_rotation_deg(deg: float) -> float:
    """A rotation in the half-open range (-180, +180].

    The range is closed under negation except at 180, so an angle that normalizes
    cleanly under negation cannot drift as a body is mirrored and re-normalized.
    """
    d = math.fmod(float(deg), 360.0)
    if d <= -180.0:
        d += 360.0
    elif d > 180.0:
        d -= 360.0
    # fmod preserves the sign of zero; -0.0 would serialize as "-0.0".
    return round3(d + 0.0)


def kle_keys_to_mm(raw_keys: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Convert KLE cursor positions to mm, applying each key's cluster rotation.

    A key's centre sits at (x + w/2, y + 0.5) in KLE units. A key in a rotation cluster
    is rotated by `r` about the cluster origin (`rx`, `ry`); the cursor position alone
    is not its final position.

    KLE is a screen-space format with +Y down; the board file is +Y up, so Y is
    negated. That is a reflection, which also negates rotation angles: the emitted
    `r` is -r. The position transform keeps +r, since it is applied in KLE's own space
    before the flip.
    """
    out = []
    for k in raw_keys:
        w = k.get("w", 1.0)
        cx = k["kle_x"] + w / 2.0
        cy = k["kle_y"] + 0.5

        r = float(k.get("r", 0.0))
        rx = float(k.get("rx", 0.0))
        ry = float(k.get("ry", 0.0))
        if r:
            theta = math.radians(r)
            cos_t, sin_t = math.cos(theta), math.sin(theta)
            dx, dy = cx - rx, cy - ry
            cx = rx + dx * cos_t - dy * sin_t
            cy = ry + dx * sin_t + dy * cos_t

        out.append({
            "x_mm": round3(cx * KLE_UNIT_MM),
            "y_mm": round3(-cy * KLE_UNIT_MM),
            "r": normalize_rotation_deg(-r),
            "w": w,
            "h": k.get("h", 1.0),
            "matrix_row": k.get("matrix_row"),
            "matrix_col": k.get("matrix_col"),
            "hand": k.get("hand"),
        })
    return out
