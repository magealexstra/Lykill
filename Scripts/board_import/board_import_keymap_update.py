"""Writes a layout board's `keymap` block into the board file it already has.

A layout board's file holds work saved in the app and is never drafted again. Its keymap
alone may be: the block is read for the switches as the file has them, placed in the file,
and nothing else in the file is touched.

A board's QMK files live outside the app, in its sources folder: `board_dir` is that folder
and `out_dir` the board's folder under `assets/keyboards/`, which holds the board file and
the `info.md` that names the keymap. The paths `info.md` names are relative to `board_dir`.
When the two are one folder, the QMK files picked up from the sources store are placed in
it and named in its `info.md`, as a draft's are; otherwise they are read where they lie.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

from Scripts.board_import.board_import_declaration_provenance import read_declaration
from Scripts.board_import.board_import_keymap_pickup import keymap_for_board
from Scripts.board_import.board_import_layout_errors import LayoutImportError
from Scripts.board_import.board_import_layout_source import BOARD_FILE_NAME


def update_keymap(board_dir: Path, out_dir: Path, sources_dir: Path | None) -> Path:
    """Place the board's `keymap` block in the file `out_dir` holds and return its path.

    The declaration is `out_dir`'s `info.md`, or `board_dir`'s when `out_dir` has none. A
    board made in the app has no `info.md`: its QMK files are read where they lie in the
    sources store and nothing is placed or declared. Raises `LayoutImportError` when
    `out_dir` holds no board file, or when no keymap could be read for it (the file is
    then left as it was).
    """
    board_file = out_dir / BOARD_FILE_NAME
    if not board_file.is_file():
        raise LayoutImportError(f"{out_dir}: no {BOARD_FILE_NAME} to write a keymap into")
    board = json.loads(board_file.read_text(encoding="utf-8"))
    info_dir = out_dir if (out_dir / "info.md").is_file() else board_dir
    declared = (info_dir / "info.md").is_file()
    declaration = read_declaration(info_dir) if declared else None
    keymap = keymap_for_board(
        board_dir, declaration, board["switches"], sources_dir,
        stage=declared and out_dir == board_dir,
    )
    if not keymap:
        raise LayoutImportError(f"{board_dir.name}: no keymap read; the file is as it was")
    board["keymap"] = keymap
    board_file.write_text(json.dumps(board, indent=2, ensure_ascii=False), encoding="utf-8")
    print(
        f"  Keymap written: {board_file}  Layers: {len(keymap['layers'])}",
        file=sys.stderr,
    )
    return board_file
