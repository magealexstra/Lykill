"""Splits a board's `info.md` into the headed blocks that carry declarations.

The anatomical, thumb, unclaimed, encoder and alternate-footprint readers each take
their own heading's lines out of the dict this module returns.
"""

from __future__ import annotations

import re

ANATOMICAL_COLUMNS_HEADING = "## Anatomical Columns"
THUMB_CLUSTER_HEADING = "## Thumb Cluster"
UNCLAIMED_POSITIONS_HEADING = "## Unclaimed Positions"
ENCODERS_HEADING = "## Encoders"
ALTERNATE_FOOTPRINTS_HEADING = "## Alternate Footprints"

_ALL_HEADINGS = {
    ANATOMICAL_COLUMNS_HEADING,
    THUMB_CLUSTER_HEADING,
    UNCLAIMED_POSITIONS_HEADING,
    ENCODERS_HEADING,
    ALTERNATE_FOOTPRINTS_HEADING,
}

_HEADING_RE = re.compile(r"^(?P<hashes>#{1,6})\s+(?P<text>.*\S)\s*$")


def split_top_level_sections(text: str) -> dict[str, list[str]]:
    """Return the lines under each known heading, keyed by the heading.

    A level-1 or level-2 heading that is not a known one closes the open section, so
    prose sections such as `## Provenance` never leak into a declaration. A level-3
    or deeper heading never closes a section: `### left` is the per-side structure
    of `## Anatomical Columns`.
    """
    sections: dict[str, list[str]] = {}
    current: str | None = None
    for line in text.splitlines():
        match = _HEADING_RE.match(line)
        if match and len(match.group("hashes")) <= 2:
            heading = f"{match.group('hashes')} {match.group('text')}"
            current = heading if heading in _ALL_HEADINGS else None
            if current is not None:
                sections.setdefault(current, [])
            continue
        if current is not None:
            sections[current].append(line)
    return sections
