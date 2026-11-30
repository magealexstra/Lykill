"""Extracts the board outline from the Edge.Cuts layer of a KiCad PCB.

The outline goes through `kicad-cli pcb export dxf`, filtered to Edge.Cuts. Two flags
matter and neither is the default: `--drill-shape-opt 0` suppresses drill marks, which
otherwise appear as hundreds of CIRCLE entities that are not outline, and
`--output-units mm`, because the default is inches.

Three failures are met on purpose:

- Degenerate geometry is rejected. Arcs at INT32_MAX nanometres (2147.483647 mm) are
  the signature of a coordinate overflow and turn a 115 x 90 mm board into a
  seven-metre outline.
- Several loops are resolved, not merged. Edge.Cuts carries interior cutouts beside
  the boundary, such as switch openings; the outer boundary is the loop of greatest
  absolute area.
- Closure is checked, not assumed. A board can plot a correct-looking 2D outline of
  the right size while being topologically broken.
"""

from __future__ import annotations

import math
import tempfile
from dataclasses import dataclass, field
from pathlib import Path

from Scripts.board_import.board_import_kicad_chain import (
    chain_segments_to_cycles, compute_polygon_area, ensure_ccw,
)
from Scripts.board_import.board_import_kicad_cli import run_kicad_cli

Point = tuple[float, float]

# Arc tessellation: one chord per this many degrees of sweep.
_ARC_DEGREES_PER_CHORD = 5.0

# Endpoint tolerance for chaining segments into loops, in mm: slack for DXF's decimal
# rounding.
_CHAIN_TOL_MM = 0.05

# Plausible board extents in mm. A keyboard PCB smaller than the minimum is not a
# board; larger than the maximum is an overflow or a units error.
_MIN_EXTENT_MM = 20.0
_MAX_EXTENT_MM = 600.0

# A coordinate at this magnitude is an overflow artefact: INT32_MAX nanometres in mm.
_INT32_MAX_MM = 2147.483647
_OVERFLOW_TOL_MM = 0.001

_ENTITIES = ("LINE", "ARC", "CIRCLE", "LWPOLYLINE", "POLYLINE")


# A loop is a circle when its points keep one radius within this.
_ROUND_TOL_MM = 0.05


class ContourError(ValueError):
    """Edge.Cuts geometry is absent, degenerate or not closed."""


@dataclass
class Cutout:
    """One closed loop cut inside the board on the edge layer."""

    points: list[Point]
    # (x, y, diameter) when the loop is a circle: a milled hole, in no drill file.
    round: tuple[float, float, float] | None = None


@dataclass
class BoardContour:
    """A board's outer boundary, and every loop cut inside it on the edge layer."""

    outer: list[Point]
    cutouts: list[Cutout] = field(default_factory=list)

    @property
    def round_cutouts(self) -> list[tuple[float, float, float]]:
        return [cutout.round for cutout in self.cutouts if cutout.round is not None]

    @property
    def width_mm(self) -> float:
        xs = [p[0] for p in self.outer]
        return round(max(xs) - min(xs), 3)

    @property
    def height_mm(self) -> float:
        ys = [p[1] for p in self.outer]
        return round(max(ys) - min(ys), 3)


def _tessellate_arc(
    cx: float, cy: float, radius: float, start_deg: float, end_deg: float
) -> list[Point]:
    """Chord-approximate a DXF arc, which always sweeps counter-clockwise."""
    sweep = (end_deg - start_deg) % 360.0
    if sweep == 0.0:
        sweep = 360.0
    steps = max(2, int(math.ceil(sweep / _ARC_DEGREES_PER_CHORD)) + 1)
    pts: list[Point] = []
    for i in range(steps):
        angle = math.radians(start_deg + sweep * (i / (steps - 1)))
        pts.append((cx + radius * math.cos(angle), cy + radius * math.sin(angle)))
    return pts


def _is_number(s: str) -> bool:
    try:
        float(s)
        return True
    except ValueError:
        return False


def _parse_dxf_entities(text: str) -> list[list[Point]]:
    """Read LINE, ARC, CIRCLE and LWPOLYLINE entities as polyline segments.

    A DXF is a flat stream of (group code, value) line pairs, and only the entity
    types KiCad emits for Edge.Cuts are read.
    """
    lines = [ln.strip() for ln in text.splitlines()]
    pairs = [(lines[i], lines[i + 1]) for i in range(0, len(lines) - 1, 2)]

    segments: list[list[Point]] = []
    entity: str | None = None
    codes: dict[int, list[str]] = {}

    def num(code: int, default: float | None = None) -> float | None:
        vals = codes.get(code)
        if not vals:
            return default
        try:
            return float(vals[0])
        except ValueError:
            return default

    def flush() -> None:
        if entity == "LINE":
            x1, y1, x2, y2 = num(10), num(20), num(11), num(21)
            if None not in (x1, y1, x2, y2):
                segments.append([(x1, y1), (x2, y2)])
        elif entity == "ARC":
            cx, cy, r = num(10), num(20), num(40)
            a1, a2 = num(50, 0.0), num(51, 360.0)
            if None not in (cx, cy, r) and r > 0:
                segments.append(_tessellate_arc(cx, cy, r, a1, a2))
        elif entity == "CIRCLE":
            cx, cy, r = num(10), num(20), num(40)
            if None not in (cx, cy, r) and r > 0:
                segments.append(_tessellate_arc(cx, cy, r, 0.0, 360.0))
        elif entity in ("LWPOLYLINE", "POLYLINE"):
            pts = [
                (float(x), float(y))
                for x, y in zip(codes.get(10, []), codes.get(20, []))
                if _is_number(x) and _is_number(y)
            ]
            if len(pts) >= 2:
                closed = "1" in codes.get(70, []) or "129" in codes.get(70, [])
                if closed and pts[0] != pts[-1]:
                    pts.append(pts[0])
                segments.append(pts)

    for code_raw, value in pairs:
        if code_raw == "0":
            flush()
            entity = value if value in _ENTITIES else None
            codes = {}
            continue
        if entity is None:
            continue
        try:
            code = int(code_raw)
        except ValueError:
            continue
        codes.setdefault(code, []).append(value)
    flush()
    return segments


def _export_edge_cuts_dxf(pcb_path: Path) -> str:
    with tempfile.TemporaryDirectory() as tmp:
        out_dir = Path(tmp)
        run_kicad_cli(
            [
                "kicad-cli", "pcb", "export", "dxf",
                "--layers", "Edge.Cuts",
                "--output-units", "mm",
                "--drill-shape-opt", "0",
                "--exclude-refdes", "--exclude-value",
                "--output", str(out_dir) + "/",
                str(pcb_path),
            ],
            pcb_path,
            "Edge.Cuts",
        )
        produced = sorted(out_dir.glob("*.dxf"))
        if not produced:
            raise ContourError(f"{pcb_path}: kicad-cli wrote no DXF for Edge.Cuts")
        return produced[0].read_text(errors="ignore")


def _reject_degenerate(segments: list[list[Point]], pcb_path: Path) -> None:
    """Reject geometry that cannot be a board before trying to make loops of it.

    Degenerate segments do not chain; they fail to join anything, and the extractor
    would then pick the largest of the scraps and report a plausible error about
    that, which says nothing about the actual fault.
    """
    for seg in segments:
        for x, y in seg:
            for value, axis in ((x, "X"), (y, "Y")):
                if abs(abs(value) - _INT32_MAX_MM) <= _OVERFLOW_TOL_MM:
                    raise ContourError(
                        f"{pcb_path}: Edge.Cuts contains a coordinate at "
                        f"{axis}={value}mm, which is INT32_MAX nanometres: a "
                        f"coordinate overflow in the source file, not geometry. "
                        f"The outline must be repaired upstream."
                    )

    xs = [p[0] for seg in segments for p in seg]
    ys = [p[1] for seg in segments for p in seg]
    span_x, span_y = max(xs) - min(xs), max(ys) - min(ys)
    if span_x > _MAX_EXTENT_MM or span_y > _MAX_EXTENT_MM:
        offenders = [
            seg for seg in segments
            if any(
                not (-_MAX_EXTENT_MM <= p[0] <= _MAX_EXTENT_MM)
                or not (-_MAX_EXTENT_MM <= p[1] <= _MAX_EXTENT_MM)
                for p in seg
            )
        ]
        raise ContourError(
            f"{pcb_path}: Edge.Cuts spans {span_x:.1f} x {span_y:.1f}mm, far beyond "
            f"any keyboard. {len(offenders)} of {len(segments)} segments carry "
            f"coordinates outside +/-{_MAX_EXTENT_MM:.0f}mm, the signature of arcs "
            f"with overflowed centres or radii. The remaining segments may look fine "
            f"alone, which is why the outline is rejected as a whole."
        )


def _round_of(points: list[Point]) -> tuple[float, float, float] | None:
    """The centre and diameter of a loop whose points all lie one radius from their
    centre; None for any other loop."""
    if len(points) < 8:
        return None
    cx = sum(p[0] for p in points) / len(points)
    cy = sum(p[1] for p in points) / len(points)
    radii = [math.hypot(p[0] - cx, p[1] - cy) for p in points]
    if max(radii) - min(radii) > _ROUND_TOL_MM:
        return None
    return round(cx, 3), round(cy, 3), round(2 * sum(radii) / len(radii), 3)


def _cutouts(cycles: list[list[Point]], outer: list[Point]) -> list[Cutout]:
    """The closed loops, the outline apart, that lie inside the outline's extent. The
    outline's own loop is told by its area: a cut-out is smaller by more than rounding."""
    outer_box = (min(p[0] for p in outer), max(p[0] for p in outer),
                 min(p[1] for p in outer), max(p[1] for p in outer))
    outer_area = abs(compute_polygon_area(outer))
    found: list[Cutout] = []
    for cycle in cycles:
        points = cycle[:-1] if cycle[0] == cycle[-1] else cycle
        if len(points) < 3 or abs(compute_polygon_area(cycle)) >= outer_area * 0.999:
            continue
        cx = sum(p[0] for p in points) / len(points)
        cy = sum(p[1] for p in points) / len(points)
        if not (outer_box[0] < cx < outer_box[1] and outer_box[2] < cy < outer_box[3]):
            continue
        found.append(Cutout(
            points=[(round(x, 3), round(y, 3)) for x, y in points],
            round=_round_of(points),
        ))
    return found


def extract_contours(pcb_path: Path) -> BoardContour:
    """Extract the board outline.

    Raises `ContourError` when Edge.Cuts is empty, contains overflow coordinates,
    forms no closed loop, or has an implausible extent.
    """
    pcb_path = Path(pcb_path)
    segments = _parse_dxf_entities(_export_edge_cuts_dxf(pcb_path))
    if not segments:
        raise ContourError(f"{pcb_path}: Edge.Cuts is empty; a board must have an outline.")
    _reject_degenerate(segments, pcb_path)

    # Segments that already close on themselves (a full CIRCLE, a closed LWPOLYLINE)
    # are separated out before chaining, which joins open segments end to end and
    # would drop them.
    cycles: list[list[Point]] = []
    open_segments: list[list[Point]] = []
    for seg in segments:
        if len(seg) >= 3 and math.hypot(
            seg[0][0] - seg[-1][0], seg[0][1] - seg[-1][1]
        ) <= _CHAIN_TOL_MM:
            cycles.append(seg)
        else:
            open_segments.append(seg)
    if open_segments:
        cycles.extend(chain_segments_to_cycles(open_segments, tol=_CHAIN_TOL_MM))
    closed = [c for c in cycles if len(c) >= 3 and abs(compute_polygon_area(c)) > 1.0]
    if not closed:
        raise ContourError(
            f"{pcb_path}: Edge.Cuts forms no closed loop of meaningful area from "
            f"{len(segments)} segments; KiCad reports this as 'Board outline is "
            f"malformed'."
        )

    outer = ensure_ccw(max(closed, key=lambda c: abs(compute_polygon_area(c))))
    xs = [p[0] for p in outer]
    ys = [p[1] for p in outer]
    for extent, axis in ((max(xs) - min(xs), "width"), (max(ys) - min(ys), "height")):
        if not (_MIN_EXTENT_MM <= extent <= _MAX_EXTENT_MM):
            raise ContourError(
                f"{pcb_path}: outline {axis} is {extent:.1f}mm, outside the "
                f"plausible range {_MIN_EXTENT_MM}-{_MAX_EXTENT_MM}mm; this is a "
                f"degenerate or overflowed outline, not a board."
            )

    return BoardContour(
        outer=[(round(x, 3), round(y, 3)) for x, y in outer],
        cutouts=_cutouts(cycles, outer),
    )
