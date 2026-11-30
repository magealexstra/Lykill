"""Writes the STEP and the GLB of each half of a KiCad PCB's board folder, named
`<board-id>-<body>.step` and `<board-id>-<body>.glb`. The source is the folder's
`.kicad_pcb`, exported by `kicad-cli`. A reversible board's file is its native half and
the other half is that half mirrored across the YZ plane. `board_import_run` is the
command that calls `export_board_models`.
"""

from __future__ import annotations

import sys
import tempfile
from pathlib import Path


from Scripts.board_import.board_import_declaration_provenance import read_declaration
from Scripts.board_import.board_import_kicad import board_id_from_dir
from Scripts.board_import.board_import_kicad_build import BoardImportError, _find_pcb
from Scripts.board_import.board_import_kicad_cli import require_kicad_cli
from Scripts.board_import.board_import_kicad_contour import extract_contours
from Scripts.board_import.board_import_model_place import (
    board_face, body_centre_mm, drilled_body, export_board_step, mirror_solid, outline_face,
)
from Scripts.part_convert.part_convert_glb import write_glb


def export_board_models(board_dir: Path, out_dir: Path) -> list[Path]:
    """Write the GLB of each half into `out_dir` and return the paths written. The board's STEP
    is read in a temporary folder only: the app loads the GLB, and the sources stay in skemma.

    Raises `DeclarationError`, `KicadCliError`, `ContourError` or `BoardImportError`
    naming the board and the reason when it cannot be exported.
    """
    board_id = board_id_from_dir(board_dir)
    require_kicad_cli()
    pcb_path = _find_pcb(board_dir)
    declaration = read_declaration(board_dir)
    if not declaration.is_supported:
        raise BoardImportError(
            f"{board_id} is declared excluded: {declaration.exclusion_reason}"
        )
    bodies = declaration.emitted_bodies()
    native = declaration.native_hand if declaration.requires_mirroring else bodies[0]

    with tempfile.TemporaryDirectory() as tmp:
        raw_step = Path(tmp) / "board.step"
        export_board_step(pcb_path, raw_step)
        contour = extract_contours(pcb_path)
        centre = body_centre_mm(pcb_path, contour)
        face = board_face(raw_step, contour)
        if face is None:
            # kicad-cli closed no face spanning this edge: the face is the outline's.
            print("  Model: the STEP has no board face; the body is built from the outline.",
                  file=sys.stderr)
            face = outline_face(contour)
        solids = {native: drilled_body(face, pcb_path, centre)}
    for body in bodies:
        if body != native:
            solids[body] = mirror_solid(solids[native])

    out_dir.mkdir(parents=True, exist_ok=True)
    written: list[Path] = []
    for body, solid in solids.items():
        written.append(write_glb(solid, out_dir / f"{board_id}-{body}.glb"))
    return written
