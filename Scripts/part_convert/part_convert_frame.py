"""Moves a mesh from a part file's frame to the app's: millimetres, right-handed."""

from __future__ import annotations

import math
from typing import Optional, Sequence

import numpy as np
import trimesh

Z_AXIS = 2
Y_AXIS = 1
# The two axes a right-handed turn about each up axis carries one into the other.
YAW_PLANE = {Z_AXIS: (0, 1), Y_AXIS: (2, 0)}


def to_app_frame(
    mesh: trimesh.Trimesh,
    y_up: bool,
    keep_axes: bool,
    yaw_deg: float,
    top_at_mm: Optional[float],
    shift_mm: Sequence[float],
) -> trimesh.Trimesh:
    """
    Return the mesh placed in the app's frame, four steps in this order.

    1. `y_up`: a Y-up file turns a quarter about X, (x, y, z) -> (x, -z, y); winding is kept.
       With `keep_axes` there is no turn and Y stays the up axis for the steps below.
    2. `yaw_deg`: degrees about the up axis, right-handed.
    3. `top_at_mm`: the up coordinate of the part's top face; the part is lowered so that face
       lands at 0. Without it the part's highest point is the top face.
    4. `shift_mm`: added to x, y, z.
    """
    points = np.asarray(mesh.vertices, dtype=np.float64).copy()
    up = Y_AXIS if keep_axes else Z_AXIS
    if y_up and not keep_axes:
        points = np.stack([points[:, 0], -points[:, 2], points[:, 1]], axis=1)
    yaw = math.radians(yaw_deg)
    cos, sin = math.cos(yaw), math.sin(yaw)
    first, second = YAW_PLANE[up]
    a, b = points[:, first].copy(), points[:, second].copy()
    points[:, first] = cos * a - sin * b
    points[:, second] = sin * a + cos * b
    top = float(points[:, up].max()) if top_at_mm is None else top_at_mm
    points[:, up] -= top
    points += np.asarray(shift_mm, dtype=np.float64)
    placed = trimesh.Trimesh(vertices=points, faces=np.asarray(mesh.faces), process=False)
    if placed.is_volume and placed.volume < 0:
        placed.invert()
    return placed
