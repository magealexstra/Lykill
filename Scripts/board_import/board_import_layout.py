"""Writes a draft `lykill-board.json` from a board folder holding an `info.md` and a
layout file: Via JSON, QMK JSON or KLE JSON. The draft is a first draft, finished in the
app. `board_import_run` is the command that calls `import_layout_board`.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

from Scripts.board_import.board_import_declaration_provenance import read_declaration
from Scripts.board_import.board_import_kicad import board_id_from_dir, board_name_from_id
from Scripts.board_import.board_import_kicad_grid import validate_key_grid
from Scripts.board_import.board_import_layout_build import build_board
from Scripts.board_import.board_import_layout_parse import parse_layout
from Scripts.board_import.board_import_layout_source import find_layout_source


def import_layout_board(
    board_dir: Path, out_dir: Path, sources_dir: Path | None = None
) -> Path | None:
    """Write the draft board file of a layout board folder into `out_dir`.

    `sources_dir` is the board's folder in the sources store, where its QMK files are
    picked up from when its `info.md` names no keymap. Returns the path written, or None
    when the board's declaration excludes it from import. Raises `DeclarationError` or
    `LayoutImportError` naming the board and the reason when it cannot be imported.
    """
    board_id = board_id_from_dir(board_dir)
    declaration = read_declaration(board_dir)
    if not declaration.is_supported:
        print(
            f"  [skip] {board_id} is declared excluded: {declaration.exclusion_reason}",
            file=sys.stderr,
        )
        return None
    source = find_layout_source(board_dir)
    print(f"  Source: {source.path.name}  Format: {source.fmt}", file=sys.stderr)
    board = build_board(
        board_dir, board_id, board_name_from_id(board_id), source,
        parse_layout(source), declaration, sources_dir, stage=out_dir == board_dir,
    )
    for warning in validate_key_grid(board["switches"], board_id):
        print(f"  [warn] {warning}", file=sys.stderr)

    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / "lykill-board.json"
    out_path.write_text(json.dumps(board, indent=2, ensure_ascii=False), encoding="utf-8")
    print(
        f"  Written: {out_path}  Switches: {len(board['switches'])}  "
        f"Bodies: {board['topology']['bodies']}",
        file=sys.stderr,
    )
    return out_path
