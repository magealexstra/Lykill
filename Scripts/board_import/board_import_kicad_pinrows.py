"""Finds an MCU bay by its pin rows.

A controller module sits on two straight rows of small holes at header pitch, the rows
parallel and facing each other. No other part of a keyboard PCB drills that: a header is
one row, a diode two holes. The bay is the middle of the two rows, the rows set its axis,
and its USB end is the one that faces the nearest edge of the board along that axis. A
soldered chip drills no such rows and is no bay.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Any

from Scripts.board_import.board_import_kicad_cli import DrillHole, normalize_rotation_deg
from Scripts.board_import.board_import_kicad_file import FileFootprint, KicadFile
from Scripts.board_import.board_import_kicad_mirror import round3

# A pin hole is no wider than this.
_PIN_DIA_MAX_MM = 2.0
# Header pitch, and the room a hole's position is given.
_PITCH_MM = 2.54
_PITCH_TOL_MM = 0.06
# A row is at least this many pins; two rows of one module stand this far apart. The
# narrowest module is a Pro Micro's 15.24 mm; a header's pair of rows or the inner rows of
# a footprint drilled for several modules stand nearer and are no module's pair.
_ROW_PINS_MIN = 5
_ROWS_APART_MM = (14.0, 30.0)
# Two bays this close are one module placed for both faces.
_BAY_TOL_MM = 3.0
# A footprint owns a hole when its own hole stands this close to it.
_OWNER_TOL_MM = 0.05

Row = list[DrillHole]


def _rows(pins: list[DrillHole]) -> list[Row]:
    """Every straight run of pins a pitch apart, each as long as it goes."""
    rows: list[Row] = []
    # A run is met from both of its ends; it is one row.
    in_a_row: set[frozenset[int]] = set()
    for a in pins:
        for b in pins:
            step = (b.x - a.x, b.y - a.y)
            if abs(math.hypot(*step) - _PITCH_MM) > _PITCH_TOL_MM:
                continue
            # Only from a row's first pin: none stands a step before it.
            if _pin_at(pins, a.x - step[0], a.y - step[1]) is not None:
                continue
            row = [a, b]
            while (nxt := _pin_at(pins, row[-1].x + step[0], row[-1].y + step[1])) is not None:
                row.append(nxt)
            key = frozenset(id(pin) for pin in row)
            if len(row) >= _ROW_PINS_MIN and key not in in_a_row:
                in_a_row.add(key)
                rows.append(row)
    return rows


def _pin_at(pins: list[DrillHole], x: float, y: float) -> DrillHole | None:
    for pin in pins:
        if math.hypot(pin.x - x, pin.y - y) <= _PITCH_TOL_MM:
            return pin
    return None


def _facing(a: Row, b: Row) -> float | None:
    """How far apart two rows stand when they face each other pin for pin; None otherwise."""
    if len(a) != len(b):
        return None
    along = (a[-1].x - a[0].x, a[-1].y - a[0].y)
    length = math.hypot(*along)
    unit = (along[0] / length, along[1] / length)
    for start in (b[0], b[-1]):
        across = (start.x - a[0].x, start.y - a[0].y)
        if abs(across[0] * unit[0] + across[1] * unit[1]) > _PITCH_TOL_MM:
            continue
        apart = math.hypot(*across)
        if _ROWS_APART_MM[0] <= apart <= _ROWS_APART_MM[1]:
            return apart
    return None


@dataclass(frozen=True)
class McuBay:
    """A controller bay as its pin rows show it, in the frame the holes are read in."""

    # The middle of the two rows.
    x: float
    y: float
    # The two rows, each its pins in order along the axis.
    rows: tuple[Row, Row]
    # The distance between the rows, centre to centre.
    spacing_mm: float

    @property
    def axis(self) -> tuple[float, float]:
        """The unit vector along the rows, from the first row's first pin to its last."""
        first = self.rows[0]
        dx, dy = first[-1].x - first[0].x, first[-1].y - first[0].y
        length = math.hypot(dx, dy)
        return dx / length, dy / length

    @property
    def pins(self) -> list[DrillHole]:
        return self.rows[0] + self.rows[1]


def find_mcu_bays(holes: list[DrillHole]) -> list[McuBay]:
    """The MCU bays the board's pin rows show, each at the middle of its two rows."""
    pins = [h for h in holes if h.plated and not h.is_slot and h.diameter_mm <= _PIN_DIA_MAX_MM]
    rows = _rows(pins)
    found: list[McuBay] = []
    paired: set[int] = set()
    for i, a in enumerate(rows):
        for j in range(i + 1, len(rows)):
            if i in paired or j in paired:
                continue
            apart = _facing(a, rows[j])
            if apart is None:
                continue
            paired.update((i, j))
            both = a + rows[j]
            x = sum(pin.x for pin in both) / len(both)
            y = sum(pin.y for pin in both) / len(both)
            if any(abs(x - m.x) <= _BAY_TOL_MM and abs(y - m.y) <= _BAY_TOL_MM for m in found):
                continue
            found.append(McuBay(x=x, y=y, rows=(a, rows[j]), spacing_mm=apart))
    return found


def bay_owners(bay: McuBay, kicad: KicadFile) -> list[FileFootprint]:
    """The footprints of the file that drill the bay's holes, in the file's order."""
    return [
        footprint for footprint in kicad.footprints
        if any(
            math.hypot(hole.x - pin.x, hole.y - pin.y) <= _OWNER_TOL_MM
            for hole in footprint.holes for pin in bay.pins
        )
    ]


def bay_why(bay: McuBay) -> str:
    """The rows, said as the njosn's reason for a controller."""
    count = len(bay.rows[0])
    return f"2 rows of {count} at {_pitch(bay.rows[0]):g} mm, {bay.spacing_mm:.2f} mm apart"


def _pitch(row: Row) -> float:
    return round(math.hypot(row[-1].x - row[0].x, row[-1].y - row[0].y) / (len(row) - 1), 3)


def _wall_distance(
    outline: list[tuple[float, float]], x: float, y: float, dx: float, dy: float
) -> float | None:
    """How far a ray from a point runs before it meets the outline, or None if it never
    does."""
    nearest: float | None = None
    for (x1, y1), (x2, y2) in zip(outline, outline[1:] + outline[:1]):
        ex, ey = x2 - x1, y2 - y1
        denom = dx * ey - dy * ex
        if abs(denom) < 1e-12:
            continue
        t = ((x1 - x) * ey - (y1 - y) * ex) / denom
        u = ((x1 - x) * dy - (y1 - y) * dx) / denom
        if t > 0.0 and 0.0 <= u <= 1.0 and (nearest is None or t < nearest):
            nearest = t
    return nearest


def usb_turn_deg(bay: McuBay, outline: list[tuple[float, float]]) -> float:
    """The bay's turn about up, in degrees, with its USB end toward +Y once turned: the
    end of the rows' axis whose ray meets the board's outline first. Raises ValueError
    when neither end meets it."""
    dx, dy = bay.axis
    reach = {
        1.0: _wall_distance(outline, bay.x, bay.y, dx, dy),
        -1.0: _wall_distance(outline, bay.x, bay.y, -dx, -dy),
    }
    hits = {sign: t for sign, t in reach.items() if t is not None}
    if not hits:
        raise ValueError(f"the rows at ({bay.x:.2f}, {bay.y:.2f}) meet no edge of the outline")
    sign = min(hits, key=lambda s: hits[s])
    ux, uy = dx * sign, dy * sign
    return normalize_rotation_deg(round(math.degrees(math.atan2(-ux, uy)), 3))


def bay_record(bay: McuBay, turn_deg: float) -> dict[str, Any]:
    """The `bay` of a controller record: each row's pins and pitch, the rows in the
    order they stand across the turned bay (its X axis), and their distance apart."""
    ex = (math.cos(math.radians(turn_deg)), math.sin(math.radians(turn_deg)))
    across = sorted(
        bay.rows,
        key=lambda row: sum(p.x * ex[0] + p.y * ex[1] for p in row) / len(row),
    )
    return {
        "rows": [{"pins": len(row), "pitchMm": _pitch(row)} for row in across],
        "rowSpacingMm": round3(bay.spacing_mm),
    }
