"""Builds a PCB board's `lykill-njosn.json`: the PCB as its KiCad file has it.

The file holds the facts (the edge, every footprint, every drilled hole and its owner,
the pads and nets of the keys, the diodes, the controllers and the parts, the key matrix
and each key's wiring) and, apart from them, what the import concluded of each footprint
and hole and why. It holds the half the KiCad file
draws and no mirror, in the board file's own frame.
"""

from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import Any, NamedTuple

from Scripts.board_import.board_import_kicad_cli import Footprint
from Scripts.board_import.board_import_kicad_contour import BoardContour
from Scripts.board_import.board_import_kicad_file import FileFootprint, KicadFile
from Scripts.board_import.board_import_kicad_mirror import round3
from Scripts.board_import.board_import_kicad_peripherals import classify_peripheral

_HOLE_NAME_RE = re.compile(r"(hole|mount|standoff|screw)", re.IGNORECASE)
_DIODE_RE = re.compile(r"(diode|^d\d*_|\bd\d+_th|sod-?\d|1n4148)", re.IGNORECASE)
_LIGHT_RE = re.compile(r"(sk6812|ws2812|\bled\b|led_|strip_?led)", re.IGNORECASE)
_TEST_POINT_RE = re.compile(r"(test.?point|^tp\d)", re.IGNORECASE)

# A mounting hole is never under this (mounting-hole rule 2); there is no upper size, a board's
# larger holes are listed and the user says which are built.
_MOUNT_MIN_DIA_MM = 1.5
# A hole this near a controller's box holds the controller's cover.
_COVER_REACH_MM = 5.0
# `mh` and `sh` in a hole's name: a mounting hole and a shield hole. A hint, not a fact.
_HOLE_KIND_RE = re.compile(r"(?<![a-z])(mh|sh)(?![a-z])", re.IGNORECASE)
# Two boxes share a place when they overlap by more than this on both axes.
_OVERLAP_MIN_MM = 1.0
# A switch's body, square about its centre. A key footprint draws far more than the switch
# (the cap's outline, a stabiliser, its neighbours' room), so its own box says nothing of
# what stands under the switch.
_KEY_BODY_MM = 14.0

# What a key footprint's `why` starts with when it is an alternate key position.
ALTERNATE_WHY = "an alternate position"

# The categories whose footprints the case makes room for; overlaps are read among these.
_PLACED = ("key", "controller", "part")
# The categories whose pads are recorded: what the matrix is wired through, and the parts
# whose pads say which way they face.
_WIRED = ("key", "diode", "controller", "built-in", "part")
# A controller soldered to the board: a flat-pack chip with many pads and no hole.
_CHIP_PACKAGE_RE = re.compile(r"(qfn|qfp|lqfp|tqfp)", re.IGNORECASE)
_CHIP_PADS_MIN = 20


def _as_cli(footprint: FileFootprint) -> Footprint:
    """The footprint in the shape the name rules read."""
    return Footprint(
        ref=footprint.reference, value=footprint.value,
        package=footprint.library.split(":")[-1],
        x=footprint.x, y=footprint.y, rotation_deg=footprint.rotation_deg,
        side="bottom" if footprint.face == "back" else "top",
    )


def conclude_footprints(
    kicad: KicadFile, key_ids: dict[str, str], controller_ids: dict[str, str]
) -> dict[str, dict[str, Any]]:
    """What each footprint was taken to be, by id. `key_ids` gives, for each footprint
    that is a key, the reason the switch finder gave; `controller_ids` the same for each
    footprint that owns a controller bay's holes."""
    concluded: dict[str, dict[str, Any]] = {}
    for footprint in kicad.footprints:
        names = f"{footprint.reference} {footprint.library} {footprint.value}"
        cli = _as_cli(footprint)
        part = classify_peripheral(cli)
        if footprint.id in key_ids:
            entry = {"category": "key", "by": "geometry", "why": key_ids[footprint.id]}
        elif footprint.id in controller_ids:
            entry = {"category": "controller", "by": "geometry",
                     "why": controller_ids[footprint.id]}
        elif part is not None:
            entry = {"category": "part", "by": "named", "why": f"named a {part[1]}"}
        elif (_CHIP_PACKAGE_RE.search(footprint.library)
                and len(footprint.pads) >= _CHIP_PADS_MIN and not footprint.holes):
            entry = {"category": "built-in", "by": "geometry",
                     "why": f"a flat-pack chip of {len(footprint.pads)} pads, no hole"}
        elif _HOLE_NAME_RE.search(names):
            entry = {"category": "hole", "by": "named", "why": "named a hole"}
        elif len(footprint.pads) == 1 and footprint.holes and not footprint.holes[0].plated:
            entry = {"category": "hole", "by": "geometry", "why": "one bare hole, no copper"}
        elif (footprint.pads and all(p.drill_mm is not None and not p.net for p in footprint.pads)
                and max(p.drill_mm for p in footprint.pads) >= _MOUNT_MIN_DIA_MM):
            entry = {"category": "hole", "by": "geometry",
                     "why": "holes only, on no net, wide enough for a screw"}
        elif _DIODE_RE.search(names) or re.match(r"^D\d+$", footprint.reference):
            entry = {"category": "diode", "by": "named", "why": "named a diode"}
        elif _LIGHT_RE.search(names):
            entry = {"category": "light", "by": "named", "why": "named a light"}
        elif _TEST_POINT_RE.search(names):
            entry = {"category": "test-point", "by": "named", "why": "named a test point"}
        else:
            entry = {"category": "other", "by": "named", "why": "no rule names it"}
        concluded[footprint.id] = entry
    _note_overlaps(kicad, concluded)
    return concluded


Box = tuple[float, float, float, float]


def _stands_on(footprint: FileFootprint, category: str) -> Box:
    """The ground a footprint's part stands on: a switch's body for a key, the footprint's
    own box for any other."""
    if category != "key":
        return footprint.box
    half = _KEY_BODY_MM / 2.0
    return (footprint.x - half, footprint.y - half, footprint.x + half, footprint.y + half)


def _overlap(a_box: Box, b_box: Box) -> bool:
    across = min(a_box[2], b_box[2]) - max(a_box[0], b_box[0])
    up = min(a_box[3], b_box[3]) - max(a_box[1], b_box[1])
    return across > _OVERLAP_MIN_MM and up > _OVERLAP_MIN_MM


def _shares_place(a: FileFootprint, a_box: Box, b: FileFootprint, b_box: Box) -> bool:
    # A reversible board places one part on both faces: the same part, not two.
    if a.library == b.library and a.face != b.face:
        return False
    return _overlap(a_box, b_box)


def key_bodies_overlap(a: FileFootprint, b: FileFootprint) -> bool:
    """Whether two key footprints' switch bodies overlap: no two such switches are fitted
    together."""
    return _overlap(_stands_on(a, "key"), _stands_on(b, "key"))


def over_a_key(footprint: FileFootprint, keys: list[FileFootprint]) -> bool:
    """Whether a footprint's box covers the body of a switch among `keys`."""
    return any(_overlap(footprint.box, _stands_on(key, "key")) for key in keys)


def _note_overlaps(kicad: KicadFile, concluded: dict[str, dict[str, Any]]) -> None:
    """List, on each footprint the case makes room for, the others that share its place
    and of which one is fitted or the other. Nothing is chosen between them."""
    placed = [f for f in kicad.footprints if concluded[f.id]["category"] in _PLACED]

    def takes_a_key_place(footprint: FileFootprint) -> bool:
        """Whether a part is fitted where a key would be: an encoder is; a jack is not."""
        kind = classify_peripheral(_as_cli(footprint))
        return kind is not None and kind[0] == "encoder"

    def either_or(a: FileFootprint, b: FileFootprint) -> bool:
        kind_a, kind_b = concluded[a.id]["category"], concluded[b.id]["category"]
        # A controller or a jack over a key stands on the other face of the board: both
        # are fitted. Only a part that takes a key's place is one or the other with it.
        for part, part_kind, other_kind in ((a, kind_a, kind_b), (b, kind_b, kind_a)):
            if other_kind == "key" and (
                part_kind == "controller"
                or (part_kind == "part" and not takes_a_key_place(part))
            ):
                return False
        return _shares_place(a, _stands_on(a, kind_a), b, _stands_on(b, kind_b))

    for footprint in placed:
        others = [o.id for o in placed if o is not footprint and either_or(footprint, o)]
        if others:
            concluded[footprint.id]["overlaps"] = others


def _inside(box: tuple[float, float, float, float], x: float, y: float, reach: float) -> bool:
    return box[0] - reach <= x <= box[2] + reach and box[1] - reach <= y <= box[3] + reach


def _in_polygon(points: list[tuple[float, float]], x: float, y: float) -> bool:
    inside = False
    for (x1, y1), (x2, y2) in zip(points, points[1:] + points[:1]):
        if (y1 > y) != (y2 > y) and x < x1 + (y - y1) * (x2 - x1) / (y2 - y1):
            inside = not inside
    return inside


def _refused(
    x: float, y: float, diameter_mm: float, round_hole: bool, contour: BoardContour,
) -> dict[str, Any] | None:
    """Why a hole that belongs to no part cannot be a mount or a shield hole, or None.

    The mounting-hole rules 2 and 4: not under 1.5 mm, and through the whole board (its centre in
    the board's material, not in a cut-out). No upper size.
    """
    if not round_hole:
        return {"category": "unknown", "by": "geometry", "why": "a slot"}
    if diameter_mm < _MOUNT_MIN_DIA_MM:
        return {"category": "unknown", "by": "geometry",
                "why": f"{diameter_mm} mm, under {_MOUNT_MIN_DIA_MM} mm"}
    if not _in_polygon(contour.outer, x, y) or any(
        _in_polygon(cut.points, x, y) for cut in contour.cutouts if cut.round is None
    ):
        return {"category": "unknown", "by": "geometry", "why": "not through the board"}
    return None


class _Free(NamedTuple):
    """A hole that passed the size and board rules."""

    id: str
    x: float
    y: float
    diameter: float
    # `mh` or `sh` when the hole's name says so, else None.
    named: str | None
    # The footprint the hole stands under, or None (rule 1).
    under: str | None


def _conclude_mounts(
    free: list[_Free], controllers: list[FileFootprint],
) -> dict[str, dict[str, Any]]:
    """Sort the holes that can be mounts into the board's, a cover's, and neither.

    The board's mounts are every free hole clear of every key, controller and part, of any
    size: all are listed, and the user says which are built. A cover's are named `sh`, or
    are an even number of two or more of one size standing by a controller; a cover's may
    stand under a part. A cover is never a mount.
    """
    concluded: dict[str, dict[str, Any]] = {}

    def beside(hole: _Free) -> str | None:
        return next((c.id for c in controllers
                     if _inside(c.box, hole.x, hole.y, _COVER_REACH_MM)), None)

    shields = {hole.id: "named a shield hole (sh)" for hole in free if hole.named == "sh"}
    for size in sorted({hole.diameter for hole in free}):
        near = [hole for hole in free if hole.diameter == size
                and hole.id not in shields and beside(hole) is not None]
        if len(near) >= 2 and len(near) % 2 == 0:
            for hole in near:
                shields[hole.id] = f"one of {len(near)} holes of {size} mm by {beside(hole)}"
    for hole in free:
        if hole.id in shields:
            concluded[hole.id] = {"category": "cover-mount",
                                  "by": "named" if hole.named == "sh" else "geometry",
                                  "why": shields[hole.id]}
        elif hole.under is not None:
            concluded[hole.id] = {"category": "unknown", "by": "geometry",
                                  "why": f"under {hole.under}"}
        else:
            count = sum(1 for other in free
                        if other.diameter == hole.diameter and other.under is None)
            concluded[hole.id] = {
                "category": "board-mount", "by": "geometry",
                "why": f"one of {count} free holes of {hole.diameter} mm, clear of every "
                       f"key, controller and part, through the board"}
    return concluded


def conclude_holes(
    kicad: KicadFile, contour: BoardContour, footprints: dict[str, dict[str, Any]],
) -> dict[str, dict[str, Any]]:
    """What each drilled hole and each milled round cut-out was taken to be, by id."""
    placed = [
        (f, _stands_on(f, footprints[f.id]["category"]))
        for f in kicad.footprints if footprints[f.id]["category"] in _PLACED
    ]
    controllers = [f for f, _ in placed if footprints[f.id]["category"] == "controller"]
    concluded: dict[str, dict[str, Any]] = {}
    free: list[_Free] = []

    def weigh(hole_id: str, x: float, y: float, diameter: float, round_hole: bool,
              name: str = "") -> None:
        refused = _refused(x, y, diameter, round_hole, contour)
        if refused is not None:
            concluded[hole_id] = refused
            return
        kind = _HOLE_KIND_RE.search(name)
        under = next((f.id for f, ground in placed if _inside(ground, x, y, 0.0)), None)
        free.append(_Free(hole_id, x, y, diameter,
                          kind.group(1).lower() if kind else None, under))

    for footprint in kicad.footprints:
        category = footprints[footprint.id]["category"]
        for number, hole in enumerate(footprint.holes, start=1):
            hole_id = f"{footprint.id}.h{number}"
            if category != "hole":
                concluded[hole_id] = {"category": "part-peg", "by": "named",
                                      "why": f"a hole of {footprint.id}, a {category}"}
                continue
            weigh(hole_id, hole.x, hole.y, round(hole.drill_mm, 3),
                  hole.slot_length_mm is None, f"{footprint.reference} {footprint.value}")
    for number, cutout in enumerate(contour.cutouts, start=1):
        if cutout.round is not None:
            weigh(f"cut{number}", cutout.round[0], cutout.round[1], cutout.round[2], True)
    concluded.update(_conclude_mounts(free, controllers))
    return concluded


def wiring(
    kicad: KicadFile, footprints: dict[str, dict[str, Any]]
) -> dict[str, list[dict[str, Any]]]:
    """Each key's wires, by key footprint id: the net on each of its pads, the diode that
    net runs through and the net beyond it when there is one, and the controller pins the
    wire ends on. Read from the pads' nets alone; a net that reaches no controller has no
    pins."""
    def nets_of(footprint: FileFootprint) -> list[str]:
        return list(dict.fromkeys(pad.net for pad in footprint.pads if pad.net))

    diodes = [f for f in kicad.footprints if footprints[f.id]["category"] == "diode"]
    controllers = [f for f in kicad.footprints
                   if footprints[f.id]["category"] in ("controller", "built-in")]

    def pins_on(net: str) -> list[str]:
        return list(dict.fromkeys(
            f"{controller.id}:{pad.name}"
            for controller in controllers for pad in controller.pads if pad.net == net
        ))

    wires: dict[str, list[dict[str, Any]]] = {}
    for key in kicad.footprints:
        if footprints[key.id]["category"] != "key":
            continue
        wires[key.id] = []
        for net in nets_of(key):
            wire: dict[str, Any] = {"net": net}
            end = net
            # A net a controller is on ends there; only a net between a key and its diode
            # runs on through the diode.
            diode = None if pins_on(net) else next(
                (d for d in diodes if net in nets_of(d) and len(nets_of(d)) == 2), None
            )
            if diode is not None:
                end = next(other for other in nets_of(diode) if other != net)
                wire.update({"through": diode.id, "to": end})
            wire["pins"] = pins_on(end)
            wires[key.id].append(wire)
    return wires


def build_njosn(
    board_id: str, side: str, kicad: KicadFile, contour: BoardContour,
    centre: tuple[float, float], key_ids: dict[str, str], controller_ids: dict[str, str],
    matrix: dict[str, tuple[int, int]],
) -> dict[str, Any]:
    """The njosn of a board. `centre` is the board file's origin in the frame the KiCad
    file is read in; `matrix` gives the traced row and column of a key by footprint id."""
    cx, cy = centre

    def at(x: float, y: float) -> tuple[float, float]:
        return round3(x - cx), round3(y - cy)

    footprints = conclude_footprints(kicad, key_ids, controller_ids)
    holes = conclude_holes(kicad, contour, footprints)

    source: dict[str, Any] = {
        "kicadFile": kicad.name,
        "sha256": kicad.sha256,
        "readAt": datetime.now(timezone.utc).isoformat(),
    }
    for key, value in (("title", kicad.title), ("revision", kicad.revision),
                       ("date", kicad.date)):
        if value:
            source[key] = value
    source["origin"] = [round3(cx), round3(-cy)]

    cutouts = []
    for number, cutout in enumerate(contour.cutouts, start=1):
        entry: dict[str, Any] = {"id": f"cut{number}"}
        if cutout.round is not None:
            x, y = at(cutout.round[0], cutout.round[1])
            entry["round"] = {"x": x, "y": y, "diameterMm": cutout.round[2]}
        entry["points"] = [list(at(x, y)) for x, y in cutout.points]
        cutouts.append(entry)

    footprint_items = []
    hole_items = []
    pads: dict[str, list[dict[str, Any]]] = {}
    for footprint in kicad.footprints:
        x, y = at(footprint.x, footprint.y)
        item: dict[str, Any] = {
            "id": footprint.id, "reference": footprint.reference,
            "library": footprint.library, "value": footprint.value,
        }
        if footprint.description:
            item["description"] = footprint.description
        low, high = at(footprint.box[0], footprint.box[1]), at(footprint.box[2], footprint.box[3])
        item.update({
            "face": footprint.face, "x": x, "y": y,
            "rotationDeg": footprint.rotation_deg,
            "box": [low[0], low[1], high[0], high[1]],
        })
        footprint_items.append(item)
        for number, hole in enumerate(footprint.holes, start=1):
            hx, hy = at(hole.x, hole.y)
            record: dict[str, Any] = {
                "id": f"{footprint.id}.h{number}", "footprint": footprint.id,
                "x": hx, "y": hy, "diameterMm": round3(hole.drill_mm),
            }
            if hole.slot_length_mm is not None:
                record["slot"] = {"lengthMm": round3(hole.slot_length_mm),
                                  "rotationDeg": hole.slot_rotation_deg}
            record["plated"] = hole.plated
            hole_items.append(record)
        if footprints[footprint.id]["category"] in _WIRED:
            pads[footprint.id] = []
            for pad in footprint.pads:
                px, py = at(pad.x, pad.y)
                entry = {"name": pad.name, "x": px, "y": py}
                if pad.net:
                    entry["net"] = pad.net
                pads[footprint.id].append(entry)

    return {
        "boardId": board_id,
        "source": source,
        "side": side,
        "edge": {
            "outline": [list(at(x, y)) for x, y in contour.outer],
            "cutouts": cutouts,
        },
        "footprints": footprint_items,
        "holes": hole_items,
        "pads": pads,
        "matrix": {key: {"row": row, "col": col} for key, (row, col) in matrix.items()},
        "wiring": wiring(kicad, footprints),
        "concluded": {"footprints": footprints, "holes": holes},
    }
