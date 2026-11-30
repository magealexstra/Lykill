"""Writes a `lykill-board.json` and its `lykill-njosn.json` from a board folder holding an
`info.md` and a `.kicad_pcb`. The njosn is the PCB as the KiCad file has it: written here
whole on every run and edited by nobody. The board file is a first draft, finished in the
app; where one already stands it is redrafted, the work it holds carried across
(`board_import_redraft.py`), and the file as it was is kept in the trash folder.
`board_import_run` is the command that calls `import_kicad_board`.
"""

from __future__ import annotations

import json
import shutil
import sys
from datetime import datetime, timezone
from pathlib import Path

from Scripts.board_import.board_import_declaration_provenance import read_declaration
from Scripts.board_import.board_import_kicad_build import (
    NJOSN_FILE, WORKSPACE_ROOT, BoardImportError, build_board,
)
from Scripts.board_import.board_import_kicad_cli import require_kicad_cli
from Scripts.board_import.board_import_kicad_njosn_text import njosn_text
from Scripts.board_import.board_import_redraft import RedraftError, redraft


def board_id_from_dir(board_dir: Path) -> str:
    return board_dir.name.lower().replace("_", "-")


def board_name_from_id(board_id: str) -> str:
    return board_id.replace("-", " ").title()


def import_kicad_board(
    board_dir: Path, out_dir: Path, sources_dir: Path | None = None
) -> Path | None:
    """Write the draft board file of a KiCad board folder, and its njosn, into `out_dir`.

    Returns the path written, or None when the board's declaration excludes it from
    import. Raises `DeclarationError`, `KicadCliError`, `ContourError` or
    `BoardImportError` naming the board and the reason when it cannot be imported.
    """
    board_id = board_id_from_dir(board_dir)
    require_kicad_cli()
    declaration = read_declaration(board_dir)
    if not declaration.is_supported:
        print(
            f"  [skip] {board_id} is declared excluded: {declaration.exclusion_reason}",
            file=sys.stderr,
        )
        return None
    board, njosn, warnings = build_board(
        board_dir, out_dir, board_id, board_name_from_id(board_id), declaration, sources_dir
    )
    for warning in warnings:
        print(f"  [warn] {warning}", file=sys.stderr)

    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / "lykill-board.json"
    if out_path.exists():
        try:
            board, notes = redraft(
                json.loads(out_path.read_text(encoding="utf-8")), board, njosn
            )
        except RedraftError as exc:
            raise BoardImportError(f"{board_id}: {exc}") from exc
        stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
        kept = WORKSPACE_ROOT / "_temp_trash" / "redrafted" / f"{board_id}-{stamp}"
        kept.mkdir(parents=True)
        shutil.copy2(out_path, kept / out_path.name)
        print(f"  Redraft: the file as it was is in {kept}", file=sys.stderr)
        for note in notes:
            print(f"  [carried] {note}", file=sys.stderr)
    out_path.write_text(json.dumps(board, indent=2, ensure_ascii=False), encoding="utf-8")
    (out_dir / NJOSN_FILE).write_text(njosn_text(njosn), encoding="utf-8")
    print(
        f"  Written: {out_path}  Switches: {len(board['switches'])}  "
        f"Bodies: {board['topology']['bodies']}  "
        f"Peripherals: {len(board['peripherals'])}  "
        f"Mounting holes: {len(board['geometry']['mountingHoles'])}",
        file=sys.stderr,
    )
    return out_path
