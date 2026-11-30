"""Identifies key switches on a KiCad board without trusting reference designators.

Designator prefixes are a per-designer convention (`SW`, `S`, `MX`, `K`) and attach to
parts that are not keys: a slide switch, a reset button. So the primary signal is
geometric: a key switch sits on its centre-post hole. Every switch standard drills an
NPTH hole at the key centre for the switch's centre post, 3.429 mm for Choc V1,
3.988 to 4.1 mm for MX (footprint libraries differ in the room they give the 4 mm post)
and 4.9 to 5.1 mm for Choc V2.
A footprint centred on such a hole is a key; one that is not, is not.

Holes are the filter, not the source. Some boards drill more centre-diameter holes than
they place switches, from alternate key positions that exist as holes only. Those
orphans are reported and never taken as keys.
"""

from __future__ import annotations

import math
import re
from dataclasses import dataclass, field
from typing import Callable

from Scripts.board_import.board_import_kicad_peripherals import classify_peripheral
from Scripts.board_import.board_import_kicad_cli import DrillHole, Footprint
from Scripts.board_import.board_import_kicad_file import KicadFile

# Centre-post drill diameters in mm, with the tolerance band used to match. The bands
# are narrow: 3.0 mm holes are abundant as general clearance and are never key centres.
_CENTRE_BANDS: dict[str, tuple[float, float]] = {
    "choc": (3.35, 3.50),
    "mx": (3.90, 4.15),
    # Choc V2's centre post is 5 mm; a footprint drilled for it takes an MX post too.
    "choc-v2": (4.85, 5.15),
}

# How close a footprint must sit to a hole to be centred on it: slack for rounding.
_COINCIDENCE_TOL_MM = 0.30

# Peg holes sit on a ring around the centre post, and the ring's radius identifies the
# standard: MX pegs at 5.08 mm (0.2 inch), Choc pegs at 5.5 mm. A position drilled for
# both carries both rings and accepts either switch. The radius is the signal and not
# the diameter, which varies by designer preference.
_PEG_DIA_MIN_MM = 1.4
_PEG_DIA_MAX_MM = 2.0
_PEG_RINGS_MM: dict[str, float] = {"mx": 5.08, "choc": 5.5}
_PEG_RING_TOL_MM = 0.25
# A footprint named a hole is a hole, whatever its drill: a 5 mm one is no Choc V2 post.
_HOLE_NAME_RE = re.compile(r"(hole|mount|standoff|screw)", re.IGNORECASE)


@dataclass(frozen=True)
class IdentifiedSwitch:
    footprint: Footprint
    family: str  # "choc" (V1), "mx" or "choc-v2", by the centre post's hole
    # Which peg rings are drilled here: {"mx"}, {"choc"}, or both.
    peg_standards: frozenset[str]

    @property
    def dual_standard(self) -> bool:
        """True when this position is drilled for MX and Choc alike."""
        return len(self.peg_standards) > 1


@dataclass
class SwitchReport:
    """What identification found, including what it declined to accept."""

    switches: list[IdentifiedSwitch] = field(default_factory=list)
    # Centre holes with no footprint on them: alternate positions, not keys.
    orphan_centre_holes: list[DrillHole] = field(default_factory=list)
    # Centre holes carrying more than one footprint. When this is non-empty the
    # coincidence assumption has broken and the caller must stop.
    ambiguous_centre_holes: list[tuple[DrillHole, list[Footprint]]] = field(
        default_factory=list
    )

    def compatibility(self) -> str:
        """Describe switch compatibility as the geometry supports it.

        It is not reduced to one label: a board with 28 MX-only positions and 4 that
        accept both is not uniformly "MX / Choc".
        """
        if not self.switches:
            return "unknown"
        base = "/".join(sorted({s.family.upper() for s in self.switches}))
        dual = sum(1 for s in self.switches if s.dual_standard)
        total = len(self.switches)
        if dual == 0:
            return base
        if dual == total:
            return f"{base} (all positions dual-standard)"
        return f"{base} ({dual} of {total} positions dual-standard)"

    def standards(self) -> list[str]:
        """The switch standards the board is drilled for, as the board file lists them.

        The centre post's hole names a position's own standard: 3.4 mm is Choc V1's,
        4 mm MX's, 5 mm Choc V2's. A position drilled with the other family's peg ring
        takes that family too: an MX with Choc V1 pegs, a Choc V2 with MX pegs.
        """
        drilled: set[str] = set()
        for s in self.switches:
            if s.family == "mx":
                drilled.add("MX")
                if "choc" in s.peg_standards:
                    drilled.add("ChocV1")
            else:
                drilled.add("ChocV2" if s.family == "choc-v2" else "ChocV1")
                if "mx" in s.peg_standards:
                    drilled.add("MX")
        return [name for name in ("MX", "ChocV2", "ChocV1") if name in drilled]


def _classify_centre(diameter_mm: float) -> str | None:
    for name, (lo, hi) in _CENTRE_BANDS.items():
        if lo <= diameter_mm <= hi:
            return name
    return None


def _peg_standards(hole_x: float, hole_y: float, holes: list[DrillHole]) -> set[str]:
    """Which peg rings are drilled around a centre: {"mx"}, {"choc"}, or both."""
    found: set[str] = set()
    for h in holes:
        if not (_PEG_DIA_MIN_MM <= h.diameter_mm <= _PEG_DIA_MAX_MM):
            continue
        radius = math.hypot(h.x - hole_x, h.y - hole_y)
        for standard, ring in _PEG_RINGS_MM.items():
            if abs(radius - ring) <= _PEG_RING_TOL_MM:
                found.add(standard)
    return found


HoleOwner = Callable[[Footprint, DrillHole], bool]


def owned_by_file(kicad: KicadFile) -> HoleOwner:
    """Whether a footprint of the position export drills a hole itself, by the file's
    own record of its pads: a stabilizer, an in-switch LED or a controller drawn at a
    key's place does not."""
    def owns(footprint: Footprint, hole: DrillHole) -> bool:
        in_file = kicad.at(footprint.ref, footprint.x, footprint.y)
        return in_file is not None and any(
            abs(own.x - hole.x) <= _COINCIDENCE_TOL_MM
            and abs(own.y - hole.y) <= _COINCIDENCE_TOL_MM
            and own.drill_mm is not None and abs(own.drill_mm - hole.diameter_mm) <= 0.1
            for own in in_file.holes
        )
    return owns


def identify_switches(
    footprints: list[Footprint], holes: list[DrillHole], owns: HoleOwner | None = None
) -> SwitchReport:
    """Resolve which footprints are key switches, by centre-hole coincidence.

    Takes the footprints and holes of `board_import_kicad_cli`, which share a frame.
    `owns` says whether a footprint drills a hole itself; given, a footprint at a
    centre hole it does not drill is no claimant. It returns a report and raises
    nothing; whether an orphan count is fatal is for the caller, which knows the board.
    """
    report = SwitchReport()
    # Peg holes are NPTH; counting PTH would pick up diode legs and via fields that
    # fall on a ring radius.
    non_slot_npth = [h for h in holes if not h.plated and not h.is_slot]

    for hole in non_slot_npth:
        family = _classify_centre(hole.diameter_mm)
        if family is None:
            continue

        on_hole = [
            f
            for f in footprints
            if abs(f.x - hole.x) <= _COINCIDENCE_TOL_MM
            and abs(f.y - hole.y) <= _COINCIDENCE_TOL_MM
        ]
        # A peripheral drawn at a key's place (an encoder a key may stand in for) is no
        # claimant of the switch, nor is a footprint that does not drill the hole itself
        # (a stabilizer, an in-switch LED): the two share the place, which is read later.
        claimants = [
            f for f in on_hole
            if classify_peripheral(f) is None and not _HOLE_NAME_RE.search(f.package)
            and (owns is None or owns(f, hole))
        ]
        if not on_hole:
            report.orphan_centre_holes.append(hole)
            continue
        if not claimants:
            continue
        if len(claimants) > 1:
            report.ambiguous_centre_holes.append((hole, claimants))
            continue
        on_hole = claimants

        report.switches.append(
            IdentifiedSwitch(
                footprint=on_hole[0],
                family=family,
                peg_standards=frozenset(_peg_standards(hole.x, hole.y, non_slot_npth)),
            )
        )

    # Top to bottom, then left to right: KiCad's export order is not stable across
    # re-saves.
    report.switches.sort(key=lambda s: (-s.footprint.y, s.footprint.x))
    return report
