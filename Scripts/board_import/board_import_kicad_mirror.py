"""Mirrors one half of a board across the sagittal plane to make the other half.

A mirror is a reflection, and a reflection negates rotation. Rotations are normalized
again after negation because negation escapes (-180, +180] at exactly one value, 180.
"""

from __future__ import annotations

from typing import Any

from Scripts.board_import.board_import_kicad_cli import normalize_rotation_deg


def round3(value: float) -> float:
    # Adding 0.0 collapses -0.0, which would otherwise serialize as "-0.0".
    return round(float(value) + 0.0, 3)


def _mirrored_id(ident: str, target_side: str) -> str:
    """The id on the other side: an `R_` prefix becomes `L_` and the reverse."""
    for prefix, other in (("R_", "L_"), ("L_", "R_")):
        if ident.startswith(prefix):
            return other + ident[len(prefix):]
    return f"{target_side[0].upper()}_{ident}"


def mirror_switch(switch: dict[str, Any], target_side: str) -> dict[str, Any]:
    """Mirror one switch: negate X and rotation, change side and id."""
    return {
        **switch,
        "id": _mirrored_id(switch["id"], target_side),
        "side": target_side,
        "x": round3(-switch["x"]),
        "rotationDeg": normalize_rotation_deg(-switch["rotationDeg"]),
    }


def mirror_peripheral(peripheral: dict[str, Any], target_side: str) -> dict[str, Any]:
    """Mirror a peripheral, negating both orientation-dependent angles.

    `tiltYDeg` negates under a YZ mirror and `tiltXDeg` does not.
    """
    return {
        **peripheral,
        "id": _mirrored_id(peripheral["id"], target_side),
        "side": target_side,
        "x": round3(-peripheral["x"]),
        "rotationDeg": normalize_rotation_deg(-peripheral["rotationDeg"]),
        "tiltYDeg": round3(-peripheral.get("tiltYDeg", 0.0)),
    }


def mirror_contour(contour: list[list[float]]) -> list[list[float]]:
    """Negate X and reverse the order, which restores the winding negation flips."""
    return [[round3(-p[0]), round3(p[1])] for p in reversed(contour)]


def mirror_simple(entry: dict[str, Any], target_side: str) -> dict[str, Any]:
    """Mirror a position-only record: a mounting hole."""
    return {**entry, "side": target_side, "x": round3(-entry["x"])}


def mirror_mcu(mcu: dict[str, Any], target_side: str) -> dict[str, Any]:
    """Mirror a controller record: its place as a position-only record, and its turn
    negated as a switch's is."""
    return {
        **mirror_simple(mcu, target_side),
        "rotationDeg": normalize_rotation_deg(-mcu["rotationDeg"]),
    }
