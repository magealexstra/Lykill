"""Finds a board folder's layout source file: Via JSON, QMK JSON or KLE JSON."""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from Scripts.board_import.board_import_layout_errors import LayoutImportError

# The board file the importer writes sits in the same folder and is never a source.
BOARD_FILE_NAME = "lykill-board.json"

# Lower is preferred when a folder holds more than one source.
_PRIORITY = {"via": 0, "qmk": 1, "kle": 2}


@dataclass(frozen=True)
class LayoutSource:
    """A parsed layout file and the format it is in."""

    path: Path
    fmt: str
    data: Any


def _classify(data: Any) -> str | None:
    """The format of parsed JSON, or None when it is none of the three sources."""
    if isinstance(data, list):
        return "kle"
    if not isinstance(data, dict):
        return None
    layouts = data.get("layouts")
    if layouts is None:
        return None
    if "matrix" in data:
        return "via"
    if isinstance(layouts, dict):
        first_layout = next(iter(layouts.values()), {})
        layout_keys = first_layout.get("layout", []) if isinstance(first_layout, dict) else []
        if layout_keys and isinstance(layout_keys[0], dict) and "x" in layout_keys[0]:
            return "qmk"
    return None


def find_layout_source(board_dir: Path) -> LayoutSource:
    """The best layout source in the folder: Via, then QMK, then KLE.

    Raises `LayoutImportError` when the folder holds none.
    """
    found: list[LayoutSource] = []
    for path in sorted(board_dir.iterdir()):
        if not path.is_file() or path.suffix.lower() != ".json" or path.name == BOARD_FILE_NAME:
            continue
        try:
            data = json.loads(path.read_text(encoding="utf-8", errors="ignore"))
        except json.JSONDecodeError:
            continue
        fmt = _classify(data)
        if fmt is not None:
            found.append(LayoutSource(path, fmt, data))
    if not found:
        raise LayoutImportError(
            f"{board_dir}: no layout source. Expected a Via JSON, a QMK JSON or a KLE JSON."
        )
    return min(found, key=lambda source: _PRIORITY[source.fmt])
