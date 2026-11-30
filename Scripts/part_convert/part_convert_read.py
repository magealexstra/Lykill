"""Reads a part's STL or STEP into a mesh in the file's own frame, millimetres."""

from __future__ import annotations

from pathlib import Path
from typing import Collection

import build123d as b3d
import numpy as np
import trimesh

from Scripts.part_convert.part_convert_glb import shape_to_mesh

STEP_LINEAR_DEFLECTION_MM = 0.05
STEP_ANGULAR_DEFLECTION_RAD = 0.5


def read_stl(path: Path) -> trimesh.Trimesh:
    """Load one STL (binary or ASCII), weld its vertices and drop degenerate faces."""
    loaded = trimesh.load(str(path), file_type="stl", process=False)
    if not isinstance(loaded, trimesh.Trimesh):
        raise SystemExit(f"{path}: not a single mesh")
    mesh = trimesh.Trimesh(
        vertices=np.asarray(loaded.vertices),
        faces=np.asarray(loaded.faces),
        process=False,
    )
    mesh.merge_vertices()
    mesh.update_faces(mesh.nondegenerate_faces())
    return mesh


def read_step(path: Path, drop_solids: Collection[int]) -> trimesh.Trimesh:
    """Tessellate the STEP file's solids except those whose index is in `drop_solids`."""
    solids = list(b3d.import_step(str(path)).solids())
    kept = [solid for index, solid in enumerate(solids) if index not in drop_solids]
    if not kept:
        raise SystemExit(f"{path}: no solid left after --drop-solid")
    return shape_to_mesh(kept, STEP_LINEAR_DEFLECTION_MM, STEP_ANGULAR_DEFLECTION_RAD)
