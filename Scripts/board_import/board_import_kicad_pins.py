"""Reads which side of a key switch footprint its pin holes are drilled on.

A footprint drills holes for the switch's two electrical pins, and the side they sit on
is what a switch model has to meet: a Choc V1's pins are asymmetric, so the model drawn
over the footprint is turned 180 degrees about its axis when its pins would otherwise
land on the far side. The side is read from the PCB source and recorded per switch in
the board file (`LykillSwitch.pinsLed`); the app draws the model by it.

The side is read in the footprint's own frame, the frame the board file's `rotationDeg`
already turns. KiCad's Y is down, so a pin hole at positive footprint Y is the key
frame's south, and the pins of the V1 model, drawn at (0, -5.87) and (-5.0, -3.86) in
the key frame with Y up, are on that side. That is `'north'`, the registry's
`pinsForLed` for the V1. Holes at negative footprint Y are `'south'`: the model is
turned.

- Choc V1 holes: one at (0, +-5.9) and one at (+-5.0, +-3.7 to 3.9), both on the same
  Y sign. Reversible footprints drill both (+-5.0): the hole pair, not its X sign,
  gives the side.
- A footprint with no V1 holes (an MX-only position) has no V1 pins of its own; its
  side is the side of its MX pin holes, (-3.81, -2.54) and (2.54, -5.08), or
  (-3.405, -3.27) and (2.52, -4.79) on a footprint that also takes an Alps switch, so a
  V1 put there is drawn with its pins on the footprint's pin side.

A footprint whose pin holes sit on both sides, or that is on the bottom copper layer (a
flipped footprint's own frame is mirrored), raises. Nothing here substitutes a default.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

from Scripts.board_import.board_import_kicad_sexp import (
    find_all_subs, find_sub, parse_sexpr, tokenize_sexpr,
)

_TOL_MM = 0.2

# Choc V1 pin holes in the footprint's frame, by magnitude: (|x|, |y|).
_V1_PIN_HOLES: tuple[tuple[float, float], ...] = ((0.0, 5.9), (5.0, 3.75))
# Cherry MX pin holes in the footprint's frame (both mirror images; every one is
# drilled at negative Y).
_MX_PIN_HOLES: tuple[tuple[float, float], ...] = (
    (-3.81, -2.54), (2.54, -5.08), (3.81, -2.54), (-2.54, -5.08),
    # The footprint that takes an MX or an Alps switch drills its pins a little off those.
    (-3.405, -3.27), (2.52, -4.79), (3.405, -3.27), (-2.52, -4.79),
)


class PinSideError(RuntimeError):
    """A footprint's pin side could not be read; names the board file and footprint."""


def _reference(footprint: list[Any]) -> str | None:
    """The reference designator: `fp_text reference` (KiCad 5/6) or `property "Reference"`."""
    for text in find_all_subs(footprint, "fp_text"):
        if len(text) > 2 and text[1] == "reference":
            return str(text[2])
    for prop in find_all_subs(footprint, "property"):
        if len(prop) > 2 and prop[1] == "Reference":
            return str(prop[2])
    return None


def _drilled_positions(footprint: list[Any]) -> list[tuple[float, float]]:
    """Every drilled pad's centre in the footprint's own frame (KiCad Y down)."""
    out: list[tuple[float, float]] = []
    for pad in find_all_subs(footprint, "pad"):
        if find_sub(pad, "drill") is None:
            continue
        at = find_sub(pad, "at")
        if at is None or len(at) < 3:
            continue
        out.append((float(at[1]), float(at[2])))
    return out


def _near(point: tuple[float, float], x: float, y: float) -> bool:
    return abs(point[0] - x) <= _TOL_MM and abs(point[1] - y) <= _TOL_MM


def _side_of_footprint(holes: list[tuple[float, float]]) -> str | None:
    """`'north'` (V1 model unturned) or `'south'`, or None with no pin holes at all."""
    v1_signs: set[int] = set()
    for sign in (1, -1):
        # A V1's two pin holes together: the centre-line one and the offset one, on the
        # same Y sign.
        if all(
            any(_near(h, sx * ax, sign * ay) for h in holes for sx in (1, -1))
            for ax, ay in _V1_PIN_HOLES
        ):
            v1_signs.add(sign)
    if len(v1_signs) == 2:
        # A reversible footprint drills the pins for both faces: it has no pin side of
        # its own, and the model stands unturned.
        return "north"
    if v1_signs:
        return "north" if 1 in v1_signs else "south"

    mx_signs = {
        1 if h[1] > 0 else -1
        for h in holes for (mx, my) in _MX_PIN_HOLES if _near(h, mx, my)
    }
    if mx_signs:
        # MX pins are drilled at negative footprint Y: a V1 over them has its pins on
        # that side, the turned model.
        return "north" if 1 in mx_signs else "south"
    return None


def read_pin_sides(pcb_path: Path) -> dict[str, str]:
    """Each footprint's pin side by reference designator, for every footprint that
    drills switch pin holes.

    Raises `PinSideError` for an unreadable board or a bottom-layer switch footprint. A
    reversible footprint, its pins drilled for both faces, reads unturned. A footprint
    that drills no pin holes (a diode, a
    header) is absent from the result; the caller looks up the references it identified
    as switches, and a missing one is its error to raise.
    """
    pcb_path = Path(pcb_path)
    try:
        tree = parse_sexpr(tokenize_sexpr(pcb_path.read_text(encoding="utf-8")))
    except OSError as exc:
        raise PinSideError(f"{pcb_path}: cannot read the board file ({exc})") from exc

    sides: dict[str, str] = {}
    for footprint in tree:
        is_footprint = (
            isinstance(footprint, list) and footprint
            and footprint[0] in ("footprint", "module")
        )
        if not is_footprint:
            continue
        reference = _reference(footprint)
        if reference is None:
            continue
        try:
            side = _side_of_footprint(_drilled_positions(footprint))
        except PinSideError as exc:
            raise PinSideError(f"{pcb_path}: {reference}: {exc}") from exc
        if side is None:
            continue
        layer = find_sub(footprint, "layer")
        if layer is not None and len(layer) > 1 and str(layer[1]).startswith("B."):
            raise PinSideError(
                f"{pcb_path}: {reference}: a bottom-layer switch footprint has a "
                f"mirrored frame; its pin side is not read here"
            )
        if reference in sides:
            raise PinSideError(
                f"{pcb_path}: reference {reference} appears on more than one footprint"
            )
        sides[reference] = side
    return sides
