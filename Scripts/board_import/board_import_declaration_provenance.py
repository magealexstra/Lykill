"""Reads a board's provenance, topology and ingestion status from its `info.md`.

The `- **Field Name:** value` lines are the only source of a board's topology. Nothing
here infers, guesses or falls back: a board that does not declare its topology is
refused, naming the field and the file. An excluded board (a panelized PCB, a board
with incompatible switch hardware) is never parsed for geometry.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path

from Scripts.board_import.board_import_declaration_errors import DeclarationError

# Fields are top-level list items of the exact form `- **Field Name:** value`, matched
# literally: `**Author:**` does not match `**Author / Maintainer:**`.
_FIELD_RE = re.compile(r"^\s*-\s*\*\*(?P<name>[^:*]+):\*\*\s*(?P<value>.*?)\s*$")

_PROVENANCE_FIELDS = (
    "Author / Maintainer",
    "Repository URL",
    "Commit SHA",
    "Branch",
    "License",
    "Staged Category",
    "Staged Date",
)

_VALID_BODIES = {"unibody", "split"}
_VALID_NATIVE_HAND = {"left", "right", "none"}
_VALID_SOURCE_HALVES = {"one", "both"}
_VALID_STATUS = {"supported", "excluded"}
# The switch standards a declaration may name, as written there, to the labels the board
# file uses.
_SWITCH_STANDARDS = {
    "mx": "MX",
    "choc_v1": "ChocV1", "choc v1": "ChocV1", "choc-v1": "ChocV1", "chocv1": "ChocV1",
    "choc_v2": "ChocV2", "choc v2": "ChocV2", "choc-v2": "ChocV2", "chocv2": "ChocV2",
    "choc": "ChocV2",
}
_VALID_CATEGORIES = {"split", "unibody", "gamepad", "macropad", "plate", "panelized"}


@dataclass(frozen=True)
class BoardDeclaration:
    """The declared facts about a board. No field here is ever derived."""

    source_path: Path

    # Provenance
    author: str
    repository_url: str
    commit_sha: str
    branch: str
    license: str
    staged_category: str
    staged_date: str

    # Topology: three independent facts.
    bodies: str  # "unibody" | "split"
    native_hand: str  # "left" | "right" | "none"
    source_halves: str  # "one" | "both"

    # Ingestion status
    ingestion_status: str  # "supported" | "excluded"
    exclusion_reason: str | None

    # Optional, declared where known.
    total_keys: int | None
    keymap_source: str | None
    # The switch standards the board takes, as the board file names them, in the declared
    # order (the first is the default); empty when the drill decides.
    switch_compatibility: list[str]

    @property
    def is_supported(self) -> bool:
        return self.ingestion_status == "supported"

    @property
    def requires_mirroring(self) -> bool:
        """True when the importer must generate the opposite hand.

        Only one combination calls for it: a split board whose source carries a
        single named hand. Every other shape is emitted as it is; a one-handed
        unibody gamepad is never mirrored, however mirrorable its geometry looks.
        """
        return self.bodies == "split" and self.source_halves == "one"

    def emitted_bodies(self) -> list[str]:
        """The `topology.bodies` this declaration produces."""
        if self.bodies == "split":
            return ["left", "right"]
        if self.native_hand in ("left", "right"):
            return [self.native_hand]
        return ["center"]


def _parse_fields(text: str, path: Path) -> dict[str, str]:
    fields: dict[str, str] = {}
    for line in text.splitlines():
        match = _FIELD_RE.match(line)
        if not match:
            continue
        name = match.group("name").strip()
        value = match.group("value").strip()
        # A repeated field is ambiguous, not a merge.
        if name in fields and fields[name] != value:
            raise DeclarationError(
                f"{path}: field '{name}' is declared twice with different values "
                f"({fields[name]!r} and {value!r}). Resolve the contradiction."
            )
        fields[name] = value
    return fields


def _require(fields: dict[str, str], name: str, path: Path) -> str:
    value = fields.get(name, "").strip()
    if not value:
        raise DeclarationError(
            f"{path}: required field '{name}' is missing or empty. "
            f"The board is refused rather than guessed at."
        )
    return value


def _require_choice(
    fields: dict[str, str], name: str, allowed: set[str], path: Path
) -> str:
    raw = _require(fields, name, path)
    value = raw.strip().lower()
    if value not in allowed:
        raise DeclarationError(
            f"{path}: field '{name}' is {raw!r}, which is not one of "
            f"{sorted(allowed)}."
        )
    return value


def _validate_combination(
    bodies: str, native_hand: str, source_halves: str, path: Path
) -> None:
    """Accept only the six valid shapes of the topology table."""
    valid = {
        ("unibody", "none", "both"),
        ("unibody", "left", "both"),
        ("unibody", "right", "both"),
        ("split", "left", "one"),
        ("split", "right", "one"),
        ("split", "none", "both"),
    }
    if (bodies, native_hand, source_halves) in valid:
        return

    if bodies == "split" and source_halves == "one" and native_hand == "none":
        raise DeclarationError(
            f"{path}: 'Bodies: split' with 'Source Halves: one' requires a "
            f"'Native Hand' of left or right. There is no way to mirror a half "
            f"without knowing which hand it is."
        )
    raise DeclarationError(
        f"{path}: the combination Bodies={bodies!r}, Native Hand={native_hand!r}, "
        f"Source Halves={source_halves!r} is not one of the six valid shapes."
    )


def read_declaration(board_dir: Path) -> BoardDeclaration:
    """Read and validate `info.md` for a board directory.

    Raises `DeclarationError` when the file is absent, a required field is missing, a
    value is outside its permitted set, or the three topology facts do not form a
    valid combination. An excluded board does not raise: it is a fully declared
    state, and the caller decides what to do with it.
    """
    board_dir = Path(board_dir)
    path = board_dir / "info.md"
    if not path.is_file():
        raise DeclarationError(
            f"{board_dir}: no info.md. A board without a declaration is refused; "
            f"topology is never inferred from geometry or from the directory path."
        )

    fields = _parse_fields(path.read_text(encoding="utf-8"), path)

    provenance = {name: _require(fields, name, path) for name in _PROVENANCE_FIELDS}

    category = provenance["Staged Category"].strip().lower()
    if category not in _VALID_CATEGORIES:
        raise DeclarationError(
            f"{path}: 'Staged Category' is {provenance['Staged Category']!r}, not one "
            f"of {sorted(_VALID_CATEGORIES)}."
        )

    bodies = _require_choice(fields, "Bodies", _VALID_BODIES, path)
    native_hand = _require_choice(fields, "Native Hand", _VALID_NATIVE_HAND, path)
    source_halves = _require_choice(fields, "Source Halves", _VALID_SOURCE_HALVES, path)
    _validate_combination(bodies, native_hand, source_halves, path)

    status = _require_choice(fields, "Ingestion Status", _VALID_STATUS, path)
    exclusion_reason = fields.get("Exclusion Reason", "").strip() or None
    if status == "excluded" and not exclusion_reason:
        raise DeclarationError(
            f"{path}: 'Ingestion Status: excluded' requires an 'Exclusion Reason'."
        )

    total_keys_raw = fields.get("Total Keys", "").strip()
    total_keys: int | None = None
    if total_keys_raw and total_keys_raw.isdigit():
        total_keys = int(total_keys_raw)

    switch_compatibility: list[str] = []
    for name in fields.get("Switch Compatibility", "").split(","):
        if not name.strip():
            continue
        if name.strip().lower() not in _SWITCH_STANDARDS:
            raise DeclarationError(
                f"{path}: 'Switch Compatibility' names {name.strip()!r}; it takes "
                f"{', '.join(sorted(set(_SWITCH_STANDARDS)))}."
            )
        switch_compatibility.append(_SWITCH_STANDARDS[name.strip().lower()])

    return BoardDeclaration(
        source_path=path,
        author=provenance["Author / Maintainer"],
        repository_url=provenance["Repository URL"],
        commit_sha=provenance["Commit SHA"],
        branch=provenance["Branch"],
        license=provenance["License"],
        staged_category=category,
        staged_date=provenance["Staged Date"],
        bodies=bodies,
        native_hand=native_hand,
        source_halves=source_halves,
        ingestion_status=status,
        exclusion_reason=exclusion_reason,
        total_keys=total_keys,
        # An info.md wraps file paths in markdown backticks; the value is read as a
        # filesystem path, so the backticks come off here.
        keymap_source=fields.get("Keymap Source", "").strip().strip("`") or None,
        switch_compatibility=switch_compatibility,
    )
