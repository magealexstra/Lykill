"""Alternate footprints: positions on a PCB that are never fitted together."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from Scripts.board_import.board_import_declaration_errors import DeclarationError
from Scripts.board_import.board_import_declaration_sections import (
    ALTERNATE_FOOTPRINTS_HEADING,
    split_top_level_sections,
)


def parse_alternate_footprints(board_dir: Path) -> frozenset[str]:
    """Read `## Alternate Footprints` from a board's `info.md`.

    A PCB can offer mutually exclusive footprints for one logical key, such as a 2u
    spacebar wired for two switches under one cap or for one centred switch. Only one
    of a set is fitted. The ids returned are the ones a build does not populate; the
    importers omit them from `switches`, since they are footprints on the board and
    not switches on the keyboard.

    This reads a headed block, so it is independent of `read_declaration`.
    """
    path = Path(board_dir) / "info.md"
    if not path.is_file():
        return frozenset()
    lines = split_top_level_sections(path.read_text(encoding="utf-8")).get(
        ALTERNATE_FOOTPRINTS_HEADING
    )
    if not lines:
        return frozenset()
    ids: list[str] = []
    for raw in lines:
        line = raw.strip()
        if not line or not line.startswith("-"):
            continue
        entry = line.lstrip("-").strip()
        if "--" not in entry:
            raise DeclarationError(
                f"{path}: '## Alternate Footprints' entry has no ' -- reason': {raw!r}"
            )
        switch_id, reason = entry.split("--", 1)
        if not switch_id.strip():
            raise DeclarationError(
                f"{path}: '## Alternate Footprints' entry names no switch id: {raw!r}"
            )
        if not reason.strip():
            raise DeclarationError(
                f"{path}: '## Alternate Footprints' entry for {switch_id.strip()!r} "
                f"has an empty reason."
            )
        ids.append(switch_id.strip())
    return frozenset(ids)


def drop_alternate_footprints(
    switches: list[dict[str, Any]], alternates: frozenset[str], path: Path
) -> list[dict[str, Any]]:
    """Remove the declared alternate footprints, refusing an id that is not there.

    This runs before column assignment: an unfitted footprint sitting off the column
    grid would otherwise take a column index and collide with a real switch.
    """
    if not alternates:
        return switches
    present = {s["id"] for s in switches}
    missing = sorted(alternates - present)
    if missing:
        raise DeclarationError(
            f"{path}: '## Alternate Footprints' names switch id(s) not present "
            f"in the source: {', '.join(missing)}."
        )
    return [s for s in switches if s["id"] not in alternates]
