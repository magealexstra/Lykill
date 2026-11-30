"""Identifies the non-switch peripherals on a KiCad board.

Reference designators cannot carry this: `J1` is a TRRS jack on one board, an LED header
on another, a pin header on a third. Unlike switches there is no drill signature, since
these parts share no geometry. So identification uses the footprint package and the value.
A controller is none of this: it is read from its pin rows
(`board_import_kicad_pinrows.py`), never from a name.

A part placed twice, on opposite faces at one position, is one part on a board drawn
whole: the pair collapses to a single peripheral. On a reversible board the two serve the
two hands, one each, and both are kept.

Anything not recognised is reported and never dropped silently.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field

from Scripts.board_import.board_import_kicad_cli import Footprint

# Coincidence tolerance for collapsing a part placed on both faces.
_COINCIDENCE_TOL_MM = 0.05
# Peripheral signatures as (type, pattern, subtype), checked in order; the first match
# wins, so a specific pattern precedes a general one. A connector's subtype is the kind
# the board file records on it (`connectorKind`), which the app names it by.
_PERIPHERAL_RULES: list[tuple[str, re.Pattern[str], str]] = [
    # TRRS and audio jacks, the split-keyboard interconnect.
    ("connector", re.compile(r"(mj-?4pp|pj-?320|trrs|audio[-_ ]?jack)", re.I), "trrs"),
    # RJ45 jacks, the interconnect where a board has no TRRS.
    ("connector", re.compile(r"rj-?45", re.I), "rj45"),
    # USB Type-C before Micro USB before the plain USB receptacle.
    ("connector", re.compile(r"(type-?c|usb[-_ ]?c(?![a-z]))", re.I), "usb-c"),
    ("connector", re.compile(r"(micro[-_ ]?usb|usb[-_ ]?micro|micro[-_ ]?b(?![a-z]))", re.I),
     "micro-usb"),
    ("connector", re.compile(r"usb", re.I), "usb"),
    # JST battery and expansion connectors.
    ("connector", re.compile(r"(?<![a-z])jst", re.I), "jst"),
    # "oled" opens its word: "NoLED" (a switch footprint without an LED) is no display.
    ("oled", re.compile(r"(?<![a-z])oled", re.I), "oled"),
    ("display", re.compile(r"(ssd1306|st7789|nice!?view|epaper|e-?ink)", re.I),
     "display"),
    ("encoder", re.compile(r"(ec11|ec12|rotary|encoder)", re.I), "encoder"),
    ("trackball", re.compile(r"(pmw3360|pmw3389|trackball|adns)", re.I), "trackball"),
    ("trackpad", re.compile(r"(cirque|trackpad|azoteq)", re.I), "trackpad"),
    ("joystick", re.compile(r"(joystick|thumbstick|analog_stick)", re.I), "joystick"),
    ("buzzer", re.compile(r"(buzzer|piezo|speaker)", re.I), "buzzer"),
]

# The peripheral catalog folder of the part soldered at a connector, by the rule's subtype.
# A subtype with no entry seats no part.
PCB_PART_OF_SUBTYPE: dict[str, str] = {
    "rj45": "pcb-addon/rj45_hanrun_hr911105a_pcb_peripheral",
}

# Parts that are deliberately not peripherals, kept out of the unclassified list.
# Passives are identified by reference designator, which is standardised for this one
# purpose (D diodes, R resistors, C capacitors).
_PASSIVE_REF_RE = re.compile(
    r"^(D|R|C|L|Y|X|FB|TP|JP|Q|F|G\*+|REF\*+)\d*$", re.IGNORECASE
)
# Everything else is identified by what the footprint or value says it is.
_IGNORED_RE = re.compile(
    r"(hole|mounting|jumper|fiducial|logo|tenting.?puck|smdpad|through.?hole|"
    r"testpoint|mousebite|crystal|resonator|fuse|diode|resistor|capacitor|"
    r"reset|boot|sw_push|sw_spst|sw_spdt|tact|pushbutton|"
    r"pin_header|pinheader|battery|bat\d|molex|picoezmate|"
    r"conn_01x0[23]|s4b-|strip_?led|ws2812|sk6812|isp|"
    # Indicator LEDs and expansion breakout pins: real parts, but none is a
    # peripheral the faceplate has to make room for.
    r"\bled\b|led_d\d|1pin_conn|i2c)",
    re.IGNORECASE,
)


@dataclass(frozen=True)
class IdentifiedPeripheral:
    footprint: Footprint
    type: str
    subtype: str  # finer kind within the type: a connector's kind ("trrs", "usb-c", "jst")


@dataclass
class PeripheralReport:
    peripherals: list[IdentifiedPeripheral] = field(default_factory=list)
    # Footprints that are neither switch, controller, recognised peripheral nor ignorable.
    unclassified: list[Footprint] = field(default_factory=list)


def is_ignorable(fp: Footprint) -> bool:
    if _PASSIVE_REF_RE.match(fp.ref.strip()):
        return True
    return bool(_IGNORED_RE.search(f"{fp.ref} {fp.package} {fp.value}"))


def classify_peripheral(fp: Footprint) -> tuple[str, str] | None:
    haystack = f"{fp.package} {fp.value}"
    for ptype, pattern, subtype in _PERIPHERAL_RULES:
        if pattern.search(haystack):
            return ptype, subtype
    return None


def _collapse_twins(
    items: list[IdentifiedPeripheral],
) -> list[IdentifiedPeripheral]:
    """Merge parts placed at one position on both faces into a single entry."""
    out: list[IdentifiedPeripheral] = []
    consumed: set[int] = set()
    for i, a in enumerate(items):
        if i in consumed:
            continue
        twin = None
        for j in range(i + 1, len(items)):
            if j in consumed:
                continue
            b = items[j]
            if (
                a.type == b.type
                and a.footprint.side != b.footprint.side
                and abs(a.footprint.x - b.footprint.x) <= _COINCIDENCE_TOL_MM
                and abs(a.footprint.y - b.footprint.y) <= _COINCIDENCE_TOL_MM
            ):
                twin = j
                break
        if twin is None:
            out.append(a)
        else:
            consumed.add(twin)
            # The top-side placement is the canonical one.
            out.append(a if a.footprint.side == "top" else items[twin])
    return out


def identify_peripherals(
    footprints: list[Footprint], claimed: list[Footprint], reversible: bool
) -> PeripheralReport:
    """Classify every footprint that is neither a key switch nor a controller.

    `claimed` is the set the switch finder and the pin row finder resolved; those are
    excluded here and not re-derived, so the identifiers cannot disagree. A part placed on
    both faces at one position collapses to one unless the board is `reversible`.
    """
    switch_ids = {id(f) for f in claimed}
    report = PeripheralReport()
    candidates: list[IdentifiedPeripheral] = []

    for fp in footprints:
        if id(fp) in switch_ids:
            continue

        classified = classify_peripheral(fp)
        if classified is not None:
            ptype, subtype = classified
            candidates.append(
                IdentifiedPeripheral(footprint=fp, type=ptype, subtype=subtype)
            )
            continue

        if not is_ignorable(fp):
            report.unclassified.append(fp)

    report.peripherals = candidates if reversible else _collapse_twins(candidates)
    report.peripherals.sort(key=lambda p: (-p.footprint.y, p.footprint.x))
    return report
