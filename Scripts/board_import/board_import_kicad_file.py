"""Reads a `.kicad_pcb` file's own record of its footprints: what each is called, where it
sits, the box it covers, and every pad and drilled hole it owns.

`kicad-cli`'s exports give positions and drills with no owner: a hole in the drill file
belongs to nothing, and a footprint in the position file has no extent. The file itself
says both, so it is read here directly, in both dialects (`module` of pcbnew 5, `footprint`
of KiCad 6 and later).

Places are in the frame `kicad-cli` exports in (millimetres, Y up: KiCad's Y negated), so
a footprint read here sits where `export_footprints` puts it and a hole where
`export_drill_holes` puts it.
"""

from __future__ import annotations

import hashlib
import math
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from Scripts.board_import.board_import_kicad_cli import normalize_rotation_deg
from Scripts.board_import.board_import_kicad_sexp import (
    find_all_subs, find_sub, parse_sexpr, tokenize_sexpr,
)

# The layers a footprint's own extent is drawn on. Silkscreen and text overhang it.
_EXTENT_LAYERS = ("CrtYd", "Fab")


@dataclass(frozen=True)
class FilePad:
    """One pad of a footprint, placed on the board."""

    name: str
    x: float
    y: float
    net: str
    # Absent on a pad with no hole.
    drill_mm: float | None = None
    # A slot's length end to end and the turn of its long axis; None on a round hole.
    slot_length_mm: float | None = None
    slot_rotation_deg: float | None = None
    plated: bool = False


@dataclass
class FileFootprint:
    """One footprint as the file has it."""

    id: str
    reference: str
    library: str
    value: str
    description: str
    face: str  # "front" or "back"
    x: float
    y: float
    rotation_deg: float
    # min x, min y, max x, max y on the board.
    box: tuple[float, float, float, float]
    pads: list[FilePad] = field(default_factory=list)

    @property
    def holes(self) -> list[FilePad]:
        return [pad for pad in self.pads if pad.drill_mm is not None]


@dataclass
class KicadFile:
    """What the file says of itself and of its footprints."""

    name: str
    sha256: str
    title: str
    revision: str
    date: str
    footprints: list[FileFootprint]

    def at(self, reference: str, x: float, y: float) -> FileFootprint | None:
        """The footprint of that reference standing at that place, or None."""
        for footprint in self.footprints:
            if (footprint.reference == reference
                    and abs(footprint.x - x) <= 0.01 and abs(footprint.y - y) <= 0.01):
                return footprint
        return None


def _text_of(footprint: list[Any], old_tag: str, new_name: str) -> str:
    """A footprint's reference or value: `fp_text` of pcbnew 5, `property` after it."""
    for text in find_all_subs(footprint, "fp_text"):
        if len(text) > 2 and text[1] == old_tag:
            return str(text[2])
    for prop in find_all_subs(footprint, "property"):
        if len(prop) > 2 and prop[1] == new_name:
            return str(prop[2])
    return ""


def _number(node: list[Any] | None, index: int, default: float = 0.0) -> float:
    if node is None or len(node) <= index:
        return default
    try:
        return float(node[index])
    except (TypeError, ValueError):
        return default


def _placer(footprint: list[Any]):
    """The footprint's place and turn, and the function taking a point of its own frame
    to the board."""
    at = find_sub(footprint, "at")
    fx, fy, turn = _number(at, 1), _number(at, 2), _number(at, 3)
    cos_t, sin_t = math.cos(math.radians(turn)), math.sin(math.radians(turn))

    def place(lx: float, ly: float) -> tuple[float, float]:
        # KiCad's Y is down and its angles turn counter-clockwise on screen.
        kx = fx + lx * cos_t + ly * sin_t
        ky = fy - lx * sin_t + ly * cos_t
        return kx, -ky

    return fx, -fy, turn, place


def _read_pad(pad: list[Any], place) -> FilePad:
    at = find_sub(pad, "at")
    x, y = place(_number(at, 1), _number(at, 2))
    net = find_sub(pad, "net")
    net_name = str(net[2]) if net is not None and len(net) > 2 else ""
    drill = find_sub(pad, "drill")
    name = str(pad[1]) if len(pad) > 1 and not isinstance(pad[1], list) else ""
    kind = str(pad[2]) if len(pad) > 2 and not isinstance(pad[2], list) else ""
    if drill is None or kind not in ("thru_hole", "np_thru_hole"):
        return FilePad(name=name, x=x, y=y, net=net_name)
    plated = kind == "thru_hole"
    values = [v for v in drill[1:] if not isinstance(v, list)]
    if values and values[0] == "oval":
        across = [float(v) for v in values[1:3]]
        if len(across) == 2 and across[0] != across[1]:
            # The pad's own turn is written whole, the footprint's included.
            long_axis = _number(at, 3) + (0.0 if across[0] > across[1] else 90.0)
            return FilePad(
                name=name, x=x, y=y, net=net_name, drill_mm=min(across),
                slot_length_mm=max(across),
                slot_rotation_deg=normalize_rotation_deg(long_axis), plated=plated,
            )
        values = values[1:]
    if not values:
        return FilePad(name=name, x=x, y=y, net=net_name)
    return FilePad(name=name, x=x, y=y, net=net_name, drill_mm=float(values[0]),
                   plated=plated)


def _own_points(footprint: list[Any]) -> list[tuple[float, float]]:
    """The points, in the footprint's own frame, that say how far it reaches: its drawn
    extent where it draws one, and every pad."""
    points: list[tuple[float, float]] = []
    for tag in ("fp_line", "fp_rect", "fp_circle", "fp_arc", "fp_poly"):
        for shape in find_all_subs(footprint, tag):
            layer = find_sub(shape, "layer")
            if layer is None or not str(layer[1]).endswith(_EXTENT_LAYERS):
                continue
            if tag == "fp_circle":
                centre, rim = find_sub(shape, "center"), find_sub(shape, "end")
                cx, cy = _number(centre, 1), _number(centre, 2)
                radius = math.hypot(_number(rim, 1) - cx, _number(rim, 2) - cy)
                points += [(cx - radius, cy - radius), (cx + radius, cy + radius),
                           (cx - radius, cy + radius), (cx + radius, cy - radius)]
                continue
            if tag == "fp_rect":
                start, end = find_sub(shape, "start"), find_sub(shape, "end")
                x1, y1, x2, y2 = (_number(start, 1), _number(start, 2),
                                  _number(end, 1), _number(end, 2))
                points += [(x1, y1), (x2, y2), (x1, y2), (x2, y1)]
                continue
            holders = [shape] if tag != "fp_poly" else [find_sub(shape, "pts") or []]
            for holder in holders:
                for part in ("start", "mid", "end", "xy"):
                    points += [(_number(p, 1), _number(p, 2))
                               for p in find_all_subs(holder, part)]
    for pad in find_all_subs(footprint, "pad"):
        at, size = find_sub(pad, "at"), find_sub(pad, "size")
        px, py = _number(at, 1), _number(at, 2)
        reach = max(_number(size, 1), _number(size, 2)) / 2.0
        points += [(px - reach, py - reach), (px + reach, py + reach),
                   (px - reach, py + reach), (px + reach, py - reach)]
    return points


def _read_footprint(node: list[Any]) -> FileFootprint:
    x, y, turn, place = _placer(node)
    placed = [place(px, py) for px, py in _own_points(node)] or [(x, y)]
    layer = find_sub(node, "layer")
    description = find_sub(node, "descr")
    return FileFootprint(
        id="",
        reference=_text_of(node, "reference", "Reference"),
        library=str(node[1]) if len(node) > 1 and not isinstance(node[1], list) else "",
        value=_text_of(node, "value", "Value"),
        description=str(description[1]) if description and len(description) > 1 else "",
        face="back" if layer and str(layer[1]).startswith("B.") else "front",
        x=round(x, 3), y=round(y, 3),
        rotation_deg=normalize_rotation_deg(turn),
        box=(
            round(min(p[0] for p in placed), 3), round(min(p[1] for p in placed), 3),
            round(max(p[0] for p in placed), 3), round(max(p[1] for p in placed), 3),
        ),
        pads=[_read_pad(pad, place) for pad in find_all_subs(node, "pad")],
    )


def _name_them(footprints: list[FileFootprint]) -> None:
    """Give each footprint its id: its reference, a repeated one numbered from the second
    on in the file's order. A footprint with no reference is `unnamed`."""
    seen: dict[str, int] = {}
    for footprint in footprints:
        base = footprint.reference or "unnamed"
        seen[base] = seen.get(base, 0) + 1
        footprint.id = base if seen[base] == 1 else f"{base}#{seen[base]}"


def read_kicad_file(pcb_path: Path) -> KicadFile:
    """The file's title block, its fingerprint and every footprint it places."""
    raw = Path(pcb_path).read_bytes()
    tree = parse_sexpr(tokenize_sexpr(raw.decode("utf-8")))
    block = find_sub(tree, "title_block") or []

    def titled(tag: str) -> str:
        node = find_sub(block, tag)
        return str(node[1]) if node is not None and len(node) > 1 else ""

    footprints = [
        _read_footprint(node) for node in tree
        if isinstance(node, list) and node and node[0] in ("footprint", "module")
    ]
    _name_them(footprints)
    return KicadFile(
        name=Path(pcb_path).name,
        sha256=hashlib.sha256(raw).hexdigest(),
        title=titled("title"), revision=titled("rev"), date=titled("date"),
        footprints=footprints,
    )
