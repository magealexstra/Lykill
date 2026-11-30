"""The GLB writer: a mesh or a B-Rep shape to the app's binary glTF, flat-shaded, in mm."""

from __future__ import annotations

from pathlib import Path
from typing import Sequence, Union

import build123d as b3d
import numpy as np
import trimesh

Geometry = Union[trimesh.Trimesh, b3d.Shape]

SHAPE_LINEAR_DEFLECTION_MM = 0.05
SHAPE_ANGULAR_DEFLECTION_RAD = 0.1


def shape_to_mesh(
    solids: Sequence[b3d.Shape],
    linear_deflection: float,
    angular_deflection: float,
) -> trimesh.Trimesh:
    """Tessellate B-Rep shapes into one mesh; each face's orientation sets its winding."""
    vertices: list[list[float]] = []
    faces: list[list[int]] = []
    for solid in solids:
        points, triangles = solid.tessellate(linear_deflection, angular_deflection)
        offset = len(vertices)
        vertices.extend([point.X, point.Y, point.Z] for point in points)
        faces.extend([offset + a, offset + b, offset + c] for a, b, c in triangles)
    return trimesh.Trimesh(vertices=vertices, faces=faces, process=False)


def write_glb(geometry: Geometry, output_path: Union[str, Path]) -> Path:
    """
    Write `geometry` as a GLB the app loads and return the written path.

    A trimesh.Trimesh is written as it is; a build123d shape (Solid, Part, Compound) is tessellated
    first, to 0.05 mm and 0.1 radians. Coordinates are written as
    given (millimetres, the caller's frame). The file is un-indexed: three vertices per face, each
    carrying its face's normal, so a viewer shades flat. No colour or material is written.
    """
    mesh = geometry
    if not isinstance(mesh, trimesh.Trimesh):
        mesh = shape_to_mesh(
            [geometry], SHAPE_LINEAR_DEFLECTION_MM, SHAPE_ANGULAR_DEFLECTION_RAD
        )
    faces = np.asarray(mesh.faces, dtype=np.int64)
    corners = np.asarray(mesh.vertices, dtype=np.float64)[faces].reshape(-1, 3)
    flat = trimesh.Trimesh(
        vertices=corners,
        faces=np.arange(len(corners), dtype=np.int64).reshape(-1, 3),
        process=False,
    )
    target = Path(output_path).resolve()
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(flat.export(file_type="glb", include_normals=True))
    return target
