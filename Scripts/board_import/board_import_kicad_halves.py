"""Writes each controller and part of a PCB to the half it serves, with its mount.

A reversible PCB is one board fitted to either hand: the drawn half stands with the
switches' face up, the mirrored half is the PCB flipped, its other face up. A footprint
serves the half whose top face it is drawn on, as a top mount. Under keys nothing stands on
top, so a controller or a part under keys serves the half whose underside it is drawn on,
as a bottom mount; a part that takes a key's place (an encoder) is never under keys.

A footprint has a counterpart when the PCB draws for the other hand on the other face: a
footprint of its kind there (the two controller bays a side, the two jacks), or, for a part,
another part in its place there (an encoder where the flipped half's controller stands). A
footprint with a counterpart serves its own half alone. A footprint with none is fitted from
either face, as a through-hole part is, and serves both halves with the one mount. A
controller is such a part wherever it stands: the place where it can go is on both halves
whatever else shares it, and the user chooses the face.

Two controller bays on opposite faces whose pads carry the same nets, pad for pad, are not
counterparts: either bay takes the controller on either half, so both are written to both
halves. The bay of the half's own face is written first, the other after it.

A board drawn whole is not flipped: a footprint is a top mount on the switches' face clear
of keys, and a bottom mount anywhere else.
"""

from __future__ import annotations

from collections import Counter
from dataclasses import dataclass
from typing import Any, Callable

from Scripts.board_import.board_import_kicad_file import FileFootprint
from Scripts.board_import.board_import_kicad_njosn import over_a_key

# The kind of a controller; a part's kind is its peripheral subtype (`trrs`, `rj45`).
CONTROLLER = "controller"
# The part kind that takes a key's place rather than standing under one.
_IN_A_KEY_PLACE = "encoder"


@dataclass(frozen=True)
class Drawn:
    """A controller or part record as the drawn half has it, and the footprint it was read
    from (None for a controller bay no footprint owns)."""
    record: dict[str, Any]
    kind: str
    footprint: FileFootprint | None
    mirror: Callable[[dict[str, Any], str], dict[str, Any]]


@dataclass(frozen=True)
class Served:
    """A record on the half it is written to, its kind, and the face of the PCB it mounts
    to there."""
    record: dict[str, Any]
    kind: str
    mount: str


def _switches_face(keys: list[FileFootprint]) -> str:
    """The face the key footprints are drawn on, most of them."""
    faces = Counter(key.face for key in keys)
    return "back" if faces["back"] > faces["front"] else "front"


def _under_keys(item: Drawn, keys: list[FileFootprint]) -> bool:
    return (
        item.footprint is not None
        and item.kind != _IN_A_KEY_PLACE
        and over_a_key(item.footprint, keys)
    )


def _pad_nets(footprint_id: str, pads: dict[str, list[dict[str, Any]]]) -> dict[str, str | None]:
    """A footprint's net on each named pad. A net no other pad of the board carries is an
    unconnected pad's own, and reads as no net."""
    carried = Counter(pad.get("net") for each in pads.values() for pad in each)
    return {
        pad["name"]: pad["net"] if pad.get("net") and carried[pad["net"]] > 1 else None
        for pad in pads.get(footprint_id) or [] if pad["name"]
    }


def _wired_alike(
    a: FileFootprint, b: FileFootprint, pads: dict[str, list[dict[str, Any]]]
) -> bool:
    """Whether two footprints carry the same net on every pad of the same name."""
    return _pad_nets(a.id, pads) == _pad_nets(b.id, pads)


def _has_counterpart(
    item: Drawn, footprint: FileFootprint, drawn: list[Drawn], overlaps: dict[str, list[str]],
    pads: dict[str, list[dict[str, Any]]],
) -> bool:
    in_place = overlaps.get(footprint.id) or []
    return any(
        other.footprint is not None
        and other.footprint.face != footprint.face
        and (
            (other.kind == item.kind
             and not (item.kind == CONTROLLER and _wired_alike(footprint, other.footprint, pads)))
            or (item.kind != CONTROLLER and other.footprint.id in in_place)
        )
        for other in drawn
    )


def _is_alternate_bay(
    item: Drawn, footprint: FileFootprint, drawn: list[Drawn],
    pads: dict[str, list[dict[str, Any]]],
) -> bool:
    """Whether a controller bay has a bay on the other face that it is wired exactly like."""
    return item.kind == CONTROLLER and any(
        other is not item
        and other.kind == CONTROLLER
        and other.footprint is not None
        and other.footprint.face != footprint.face
        and _wired_alike(footprint, other.footprint, pads)
        for other in drawn
    )


def serve_one_body(drawn: list[Drawn], keys: list[FileFootprint]) -> list[Served]:
    """The records of a board drawn whole, each with its mount."""
    up_face = _switches_face(keys)
    served = []
    for item in drawn:
        on_top = item.footprint is None or (
            item.footprint.face == up_face and not _under_keys(item, keys)
        )
        served.append(Served(item.record, item.kind, "top" if on_top else "bottom"))
    return served


def serve_halves(
    drawn: list[Drawn], keys: list[FileFootprint], overlaps: dict[str, list[str]],
    pads: dict[str, list[dict[str, Any]]], target_side: str,
) -> list[Served]:
    """The records of a reversible board on the halves they serve: the mirrored half's
    first, then the drawn half's, each in the order given, with a bay the half takes only
    because the bay of its own face is wired like it last. `overlaps` lists, by footprint id, the
    footprints that share its place; `pads` the pads of each, with their nets."""
    up_face = _switches_face(keys)
    on_target: list[Served] = []
    on_source: list[Served] = []
    also_target: list[Served] = []
    also_source: list[Served] = []
    for item in drawn:
        footprint = item.footprint
        mirrored = item.mirror(item.record, target_side)
        if footprint is None:
            # A bay no footprint owns has no face to read: it serves both halves.
            on_target.append(Served(mirrored, item.kind, "top"))
            on_source.append(Served(item.record, item.kind, "top"))
            continue
        under = _under_keys(item, keys)
        mount = "bottom" if under else "top"
        drawn_half = (footprint.face == up_face) != under
        alone = not _has_counterpart(item, footprint, drawn, overlaps, pads)
        alternate = _is_alternate_bay(item, footprint, drawn, pads)
        if drawn_half or alone:
            (also_source if alternate and not drawn_half else on_source).append(
                Served(item.record, item.kind, mount)
            )
        if not drawn_half or alone:
            (also_target if alternate and drawn_half else on_target).append(
                Served(mirrored, item.kind, mount)
            )
    return on_target + also_target + on_source + also_source
