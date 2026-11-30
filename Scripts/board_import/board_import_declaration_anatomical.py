"""Reads the anatomical columns, thumb cluster, unclaimed positions and encoders.

These are headed blocks of a board's `info.md` (`## Anatomical Columns`,
`## Thumb Cluster`, `## Unclaimed Positions`, `## Encoders`), so this module is a
parser of its own, apart from the `- **Field Name:** value` lines of
`board_import_declaration_provenance`.

An `## Encoders` entry may name the part its switches hold after the ids, in the
form of an unclaimed position's reason: `- left: L_M4C5 -- part: ec11_rotary`. The
part applies to every id on the line, and the import writes it as the switches'
`part`. An entry without ` -- part: <id>` writes no `part`; the import never
chooses one.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from Scripts.board_import.board_import_declaration_errors import DeclarationError
from Scripts.board_import.board_import_declaration_sections import (
    ANATOMICAL_COLUMNS_HEADING,
    ENCODERS_HEADING,
    THUMB_CLUSTER_HEADING,
    UNCLAIMED_POSITIONS_HEADING,
    split_top_level_sections,
)

# The closed vocabulary of the column codes: `pi ri mi po`, the four fingers' own
# columns; `xpi` and `xpo` the first extended pinky and pointer columns, `xpi1`,
# `xpo1` and on further out.
_ANATOMICAL_NAME_RE = re.compile(r"^(pi|ri|mi|po|xp[io]([1-9]\d*)?)$")

_SIDE_HEADING_RE = re.compile(r"^###\s+(?P<side>\S+)\s*$")

# Per-column form: `- col 4: po`.
_PER_COLUMN_LINE_RE = re.compile(
    r"^-\s*col\s+(?P<col>\d+)\s*:\s*(?P<name>\S+)\s*$", re.IGNORECASE
)
# Per-switch column form: `- po: L_SW2, L_SW6, L_SW11`.
_PER_SWITCH_COLUMN_LINE_RE = re.compile(
    r"^-\s*(?P<name>[A-Za-z][A-Za-z0-9_]*)\s*:\s*(?P<ids>.+?)\s*$"
)
# `## Thumb Cluster` / side line of `## Unclaimed Positions` / `## Encoders`,
# before the unclaimed-only `-- reason` suffix is peeled off:
# `- left: L_M3C4, L_M3C5, ...`.
_SIDE_LIST_LINE_RE = re.compile(
    r"^-\s*(?P<side>[A-Za-z][A-Za-z0-9_]*)\s*:\s*(?P<rest>.+?)\s*$"
)
# `## Thumb Cluster`'s optional primary-thumb line: `- primary left: L_SW29`. It is
# matched ahead of `_SIDE_LIST_LINE_RE`; the literal `primary ` prefix distinguishes
# it from an ordinary `- <side>: <ids>` membership line.
_PRIMARY_THUMB_LINE_RE = re.compile(
    r"^-\s*primary\s+(?P<side>[A-Za-z][A-Za-z0-9_]*)\s*:\s*(?P<id>\S+)\s*$",
    re.IGNORECASE,
)


@dataclass(frozen=True)
class AnatomicalDeclaration:
    """The parsed `## Anatomical Columns`, `## Thumb Cluster`,
    `## Unclaimed Positions` and `## Encoders` blocks. No field is ever derived.

    All four blocks are optional; a board that declares none parses to `empty()`,
    which resolves every switch to not a thumb, no anatomical column, no kind.

    A switch resolves in this order: thumb, encoder, unclaimed, then column. A
    switch named under `## Thumb Cluster` is a thumb key whichever column its wiring
    `col` falls in. A thumb never carries an anatomical column, and neither does an
    encoder or an unclaimed position; `resolve()` returns `None` for the column
    whenever it returns a thumb. An encoder additionally resolves a `kind` of
    `"encoder"`, and needs no `## Unclaimed Positions` entry of its own; the part
    its entry names, if any, is `encoder_part()`.

    This parser refuses only what makes a declaration impossible to read: an
    unrecognised anatomical name, a side mixing both declaration forms, a switch id
    or column declared more than once, or a line that parses as neither form.
    Sequence checks and cross-checks against a board's real switches are not made
    here.
    """

    source_path: Path
    thumb_switch_ids: dict[str, frozenset[str]]
    unclaimed_switch_ids: dict[str, frozenset[str]]
    encoder_switch_ids: dict[str, frozenset[str]]
    encoder_parts: dict[str, dict[str, str]]
    columns_by_index: dict[str, dict[int, str]]
    columns_by_switch: dict[str, dict[str, str]]
    primary_thumb: dict[str, str]

    @classmethod
    def empty(cls, path: Path) -> "AnatomicalDeclaration":
        return cls(
            source_path=path,
            thumb_switch_ids={},
            unclaimed_switch_ids={},
            encoder_switch_ids={},
            encoder_parts={},
            columns_by_index={},
            columns_by_switch={},
            primary_thumb={},
        )

    @property
    def is_declared(self) -> bool:
        """False for a board whose `info.md` carries neither heading."""
        return bool(
            self.thumb_switch_ids
            or self.unclaimed_switch_ids
            or self.encoder_switch_ids
            or self.columns_by_index
            or self.columns_by_switch
        )

    def has_side(self, side: str) -> bool:
        return (
            side in self.thumb_switch_ids
            or side in self.unclaimed_switch_ids
            or side in self.encoder_switch_ids
            or side in self.columns_by_index
            or side in self.columns_by_switch
        )

    def encoder_part(self, side: str, switch_id: str) -> str | None:
        """The part an `## Encoders` entry names for one switch, or None."""
        return self.encoder_parts.get(side, {}).get(switch_id)

    def resolve(
        self, side: str, switch_id: str, col: int
    ) -> tuple[bool, str | None, str | None]:
        """Resolve one switch's `(isThumb, anatomicalCol, kind)`.

        Returns `(False, None, None)` for a switch this declaration says nothing
        about: an undeclared side, or a switch missing from a declared side's lists.
        """
        if switch_id in self.thumb_switch_ids.get(side, frozenset()):
            return True, None, None
        if switch_id in self.encoder_switch_ids.get(side, frozenset()):
            return False, None, "encoder"
        if switch_id in self.unclaimed_switch_ids.get(side, frozenset()):
            return False, None, None
        by_switch = self.columns_by_switch.get(side)
        if by_switch is not None:
            return False, by_switch.get(switch_id), None
        by_index = self.columns_by_index.get(side)
        if by_index is not None:
            return False, by_index.get(col), None
        return False, None, None


def _split_sides(lines: list) -> dict[str, list]:
    """Split `## Anatomical Columns`' body into its `### <side>` subsections."""
    sides: dict[str, list] = {}
    current: str | None = None
    for line in lines:
        match = _SIDE_HEADING_RE.match(line.strip())
        if match:
            current = match.group("side").strip().lower()
            sides.setdefault(current, [])
            continue
        if current is not None:
            sides[current].append(line)
    return sides


def _check_anatomical_name(name: str, side: str, path: Path) -> None:
    if not _ANATOMICAL_NAME_RE.match(name):
        raise DeclarationError(
            f"{path}: side {side!r} names anatomical column {name!r}, which is "
            f"not a column code (pi, ri, mi, po; xpi, xpo; xpi1, xpo1 and on)."
        )


def _parse_anatomical_side(
    side: str, lines: list, path: Path
) -> tuple[dict[int, str], dict[str, str]]:
    """Parse one `### <side>` block into (by_index, by_switch).

    A side uses one form or the other, never both, so at most one of the two returned
    dicts is non-empty.
    """
    by_index: dict[int, str] = {}
    by_switch: dict[str, str] = {}
    form: str | None = None

    for raw in lines:
        line = raw.strip()
        if not line or not line.startswith("-"):
            continue

        col_match = _PER_COLUMN_LINE_RE.match(line)
        if col_match:
            if form == "switch":
                raise DeclarationError(
                    f"{path}: side {side!r} mixes the per-column and per-switch "
                    f"anatomical-column forms; exactly one form per side is allowed."
                )
            form = "column"
            col = int(col_match.group("col"))
            name = col_match.group("name")
            _check_anatomical_name(name, side, path)
            if col in by_index:
                raise DeclarationError(
                    f"{path}: side {side!r} declares col {col} more than once."
                )
            by_index[col] = name
            continue

        switch_match = _PER_SWITCH_COLUMN_LINE_RE.match(line)
        if switch_match and _ANATOMICAL_NAME_RE.match(switch_match.group("name")):
            if form == "column":
                raise DeclarationError(
                    f"{path}: side {side!r} mixes the per-column and per-switch "
                    f"anatomical-column forms; exactly one form per side is allowed."
                )
            form = "switch"
            name = switch_match.group("name")
            ids = [x.strip() for x in switch_match.group("ids").split(",") if x.strip()]
            if not ids:
                raise DeclarationError(
                    f"{path}: side {side!r} names anatomical column {name!r} "
                    f"with no switch ids."
                )
            for switch_id in ids:
                if switch_id in by_switch:
                    raise DeclarationError(
                        f"{path}: side {side!r} declares switch {switch_id!r} "
                        f"under more than one anatomical column."
                    )
                by_switch[switch_id] = name
            continue

        raise DeclarationError(
            f"{path}: side {side!r} has an '## Anatomical Columns' line that "
            f"does not parse as either declaration form: {raw!r}"
        )

    return by_index, by_switch


def _parse_thumb_cluster(
    lines: list, path: Path
) -> tuple[dict[str, frozenset], dict[str, str]]:
    """Parse `## Thumb Cluster`, which always lists switches.

    Returns `(thumb_switch_ids, primary_thumb)`. `primary_thumb` comes from the
    optional `- primary <side>: <id>` line. A primary must be a member of its side's
    list; that is checked after every membership line has been collected.
    """
    result: dict[str, list] = {}
    primary: dict[str, str] = {}
    for raw in lines:
        line = raw.strip()
        if not line or not line.startswith("-"):
            continue

        primary_match = _PRIMARY_THUMB_LINE_RE.match(line)
        if primary_match:
            side = primary_match.group("side").strip().lower()
            switch_id = primary_match.group("id").strip()
            if side in primary:
                raise DeclarationError(
                    f"{path}: '## Thumb Cluster' declares 'primary {side}' "
                    f"more than once."
                )
            primary[side] = switch_id
            continue

        match = _SIDE_LIST_LINE_RE.match(line)
        if not match:
            raise DeclarationError(
                f"{path}: '## Thumb Cluster' line does not parse: {raw!r}"
            )
        side = match.group("side").strip().lower()
        ids = [x.strip() for x in match.group("rest").split(",") if x.strip()]
        if not ids:
            raise DeclarationError(
                f"{path}: '## Thumb Cluster' side {side!r} names no switch ids."
            )
        result.setdefault(side, [])
        result[side].extend(ids)

    thumb_switch_ids = {side: frozenset(ids) for side, ids in result.items()}
    for side, switch_id in primary.items():
        if switch_id not in thumb_switch_ids.get(side, frozenset()):
            raise DeclarationError(
                f"{path}: '## Thumb Cluster' names 'primary {side}: {switch_id}', "
                f"but {switch_id!r} is not a member of side {side!r}'s thumb "
                f"list. A primary must be a member of its side's list."
            )
    return thumb_switch_ids, primary


def _parse_unclaimed_positions(lines: list, path: Path) -> dict[str, frozenset]:
    """Parse `## Unclaimed Positions`; each entry names its reason.

    A position here takes no anatomical name and is not a thumb. The reason must be
    present; it is not kept.
    """
    result: dict[str, list] = {}
    for raw in lines:
        line = raw.strip()
        if not line or not line.startswith("-"):
            continue
        match = _SIDE_LIST_LINE_RE.match(line)
        if not match:
            raise DeclarationError(
                f"{path}: '## Unclaimed Positions' line does not parse: {raw!r}"
            )
        side = match.group("side").strip().lower()
        rest = match.group("rest")
        if "--" not in rest:
            raise DeclarationError(
                f"{path}: '## Unclaimed Positions' entry for side {side!r} has "
                f"no ' -- reason': {raw!r}"
            )
        ids_part, reason = rest.split("--", 1)
        if not reason.strip():
            raise DeclarationError(
                f"{path}: '## Unclaimed Positions' entry for side {side!r} has "
                f"an empty reason."
            )
        ids = [x.strip() for x in ids_part.split(",") if x.strip()]
        if not ids:
            raise DeclarationError(
                f"{path}: '## Unclaimed Positions' side {side!r} names no "
                f"switch ids."
            )
        result.setdefault(side, [])
        result[side].extend(ids)
    return {side: frozenset(ids) for side, ids in result.items()}


_ENCODER_PART_RE = re.compile(r"^part\s*:\s*(?P<part>[A-Za-z0-9_.-]+)$")


def _parse_encoders(
    lines: list, path: Path
) -> tuple[dict[str, frozenset], dict[str, dict[str, str]]]:
    """Parse `## Encoders`: the switch ids per side, and the part each names.

    Each entry names switch ids that carry a rotary encoder rather than a key, e.g.
    `- left: L_M4C5`. Unlike `## Unclaimed Positions` it needs no ` -- reason`
    suffix: the heading states the reason. It may carry ` -- part: <id>` after the
    ids, naming the part every id on the line holds; without it no part is named.
    """
    ids_by_side: dict[str, list] = {}
    parts_by_side: dict[str, dict[str, str]] = {}
    for raw in lines:
        line = raw.strip()
        if not line or not line.startswith("-"):
            continue
        match = _SIDE_LIST_LINE_RE.match(line)
        if not match:
            raise DeclarationError(
                f"{path}: '## Encoders' line does not parse: {raw!r}"
            )
        side = match.group("side").strip().lower()
        ids_part, _, suffix = match.group("rest").partition("--")
        ids = [x.strip() for x in ids_part.split(",") if x.strip()]
        if not ids:
            raise DeclarationError(
                f"{path}: '## Encoders' side {side!r} names no switch ids."
            )
        ids_by_side.setdefault(side, []).extend(ids)
        if not suffix.strip():
            continue
        part_match = _ENCODER_PART_RE.match(suffix.strip())
        if not part_match:
            raise DeclarationError(
                f"{path}: '## Encoders' entry for side {side!r} has a suffix that "
                f"is not ' -- part: <id>': {raw!r}"
            )
        parts = parts_by_side.setdefault(side, {})
        for switch_id in ids:
            parts[switch_id] = part_match.group("part")
    return (
        {side: frozenset(ids) for side, ids in ids_by_side.items()},
        parts_by_side,
    )


def _parse_anatomical_declaration_text(text: str, path: Path) -> AnatomicalDeclaration:
    sections = split_top_level_sections(text)
    anatomical_lines = sections.get(ANATOMICAL_COLUMNS_HEADING)
    thumb_lines = sections.get(THUMB_CLUSTER_HEADING)
    unclaimed_lines = sections.get(UNCLAIMED_POSITIONS_HEADING)
    encoder_lines = sections.get(ENCODERS_HEADING)

    if (
        anatomical_lines is None
        and thumb_lines is None
        and unclaimed_lines is None
        and encoder_lines is None
    ):
        # A board declaring none of the headings has no data.
        return AnatomicalDeclaration.empty(path)

    columns_by_index: dict[str, dict[int, str]] = {}
    columns_by_switch: dict[str, dict[str, str]] = {}
    if anatomical_lines is not None:
        for side, side_lines in _split_sides(anatomical_lines).items():
            by_index, by_switch = _parse_anatomical_side(side, side_lines, path)
            if by_index:
                columns_by_index[side] = by_index
            if by_switch:
                columns_by_switch[side] = by_switch

    if thumb_lines:
        thumb_switch_ids, primary_thumb = _parse_thumb_cluster(thumb_lines, path)
    else:
        thumb_switch_ids, primary_thumb = {}, {}
    unclaimed_switch_ids = (
        _parse_unclaimed_positions(unclaimed_lines, path) if unclaimed_lines else {}
    )
    encoder_switch_ids, encoder_parts = (
        _parse_encoders(encoder_lines, path) if encoder_lines else ({}, {})
    )

    return AnatomicalDeclaration(
        source_path=path,
        thumb_switch_ids=thumb_switch_ids,
        unclaimed_switch_ids=unclaimed_switch_ids,
        encoder_switch_ids=encoder_switch_ids,
        encoder_parts=encoder_parts,
        columns_by_index=columns_by_index,
        columns_by_switch=columns_by_switch,
        primary_thumb=primary_thumb,
    )


def parse_anatomical_declaration(board_dir: Path) -> AnatomicalDeclaration:
    """Read the four anatomical blocks from a board directory's `info.md`.

    This is independent of `read_declaration`: it reads headed blocks, that reads
    `- **Field:**` lines. It returns `AnatomicalDeclaration.empty()` and never raises
    when the file does not exist; the absence of the file is `read_declaration`'s
    error to raise.
    """
    board_dir = Path(board_dir)
    path = board_dir / "info.md"
    if not path.is_file():
        return AnatomicalDeclaration.empty(path)
    return _parse_anatomical_declaration_text(
        path.read_text(encoding="utf-8"), path
    )


def apply_anatomical_declaration(
    switches: list[dict[str, Any]], declaration: AnatomicalDeclaration
) -> None:
    """Set `isThumb`, `anatomicalCol`, `kind` and `part` on each switch dict, in place.

    Both importers call this once, after column orientation has produced each
    switch's final `col`: the per-column form is keyed on that final value.

    It does nothing when the declaration declares nothing, and leaves alone a switch
    on a side the declaration does not mention. Otherwise the declaration is
    authoritative for the switch: `isThumb` is exactly what `resolve()` returns,
    `anatomicalCol` is set when resolved and removed when not, and `kind` is set to
    `"encoder"` when `## Encoders` names the switch and removed otherwise. `part` is
    set only to the part that entry names (` -- part: <id>`); a switch whose entry
    names none keeps no `part` of the declaration's making, and a part already on
    the switch is left as it is.
    """
    if not declaration.is_declared:
        return
    for switch in switches:
        side = switch.get("side")
        if side is None or not declaration.has_side(side):
            continue
        is_thumb, anatomical_col, kind = declaration.resolve(
            side, switch["id"], switch.get("col", 0)
        )
        switch["isThumb"] = is_thumb
        if anatomical_col is not None:
            switch["anatomicalCol"] = anatomical_col
        else:
            switch.pop("anatomicalCol", None)
        if kind is not None:
            switch["kind"] = kind
        else:
            switch.pop("kind", None)
        part = declaration.encoder_part(side, switch["id"])
        if part is not None:
            switch["part"] = part
