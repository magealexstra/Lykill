"""Finds the round openings of a shell's mesh: a trackball's, an encoder's, a stick's.

A round opening is a ring of wall faces that all face one axis from one distance, the
whole way round.
"""

from __future__ import annotations

import numpy as np
import trimesh

from Scripts.shell_read.shell_read_holes import Hole

# Faces of one curved wall meet their neighbours between these angles.
CURVE_STEP_DEG = (2.0, 40.0)
# A ring has at least this many faces and faces every one of this many directions.
RING_FACES_MIN = 12
RING_DIRECTIONS = 12
# A ring's faces lie square to its axis within this share of their spread.
RING_FLATNESS = 0.05
# Its faces sit one radius from the axis within this share of the radius.
RING_ROUNDNESS = 0.05
# Smaller rings are screw holes and insert seats.
ROUND_OPENING_MIN_MM = 6.5
# Two rings on one axis within this cosine are one opening's wall in steps.
RING_SHARED_AXIS_COS = 0.98


def _curved_walls(mesh: trimesh.Trimesh) -> list[np.ndarray]:
    """The mesh's curved walls, each as its faces."""
    pairs = mesh.face_adjacency
    angles = np.degrees(mesh.face_adjacency_angles)
    curved = np.zeros(len(mesh.faces), dtype=bool)
    curved[pairs[(angles > CURVE_STEP_DEG[0]) & (angles < CURVE_STEP_DEG[1])].ravel()] = True
    joined = (angles < CURVE_STEP_DEG[1]) & curved[pairs[:, 0]] & curved[pairs[:, 1]]
    return trimesh.graph.connected_components(
        pairs[joined], nodes=np.nonzero(curved)[0], min_len=RING_FACES_MIN
    )


def _ring(mesh: trimesh.Trimesh, faces: np.ndarray) -> Hole | None:
    """The round opening a curved wall goes round, or None when it goes round none."""
    normals = mesh.face_normals[faces]
    weights = np.sqrt(mesh.area_faces[faces])[:, None]
    _, spread, directions = np.linalg.svd(normals * weights, full_matrices=False)
    if spread[2] > RING_FLATNESS * spread[0]:
        return None
    across, along, axis = directions
    facing = np.degrees(np.arctan2(normals @ along, normals @ across))
    step = 360.0 / RING_DIRECTIONS
    if len(np.unique(np.round(facing / step).astype(int) % RING_DIRECTIONS)) < RING_DIRECTIONS:
        return None

    centres = mesh.triangles_center[faces]
    flat = np.column_stack([centres @ across, centres @ along])
    fit = np.linalg.lstsq(
        np.column_stack([2 * flat, np.ones(len(flat))]), (flat ** 2).sum(axis=1), rcond=None
    )[0]
    middle = fit[:2]
    radius = float(np.sqrt(fit[2] + middle @ middle))
    distances = np.linalg.norm(flat - middle, axis=1)
    if distances.std() > RING_ROUNDNESS * radius or 2 * radius < ROUND_OPENING_MIN_MM:
        return None
    # A hole's walls face its own middle; a post's face away from it.
    inward = ((middle - flat) * np.column_stack([normals @ across, normals @ along])).sum(axis=1)
    if np.mean(inward > 0) < 0.9:
        return None

    centre = middle[0] * across + middle[1] * along + float((centres @ axis).mean()) * axis
    points = mesh.vertices[np.unique(mesh.faces[faces])]
    return Hole(centre, across, along, axis, points, opening_mm=2 * radius)


def _same_opening(ring: Hole, other: Hole) -> bool:
    """True when two rings go round one axis: steps of one opening's own wall."""
    if abs(ring.axis @ other.axis) < RING_SHARED_AXIS_COS:
        return False
    between = ring.centre - other.centre
    off_axis = np.linalg.norm(between - (between @ other.axis) * other.axis)
    return off_axis < other.opening_mm / 2


def find_round_openings(mesh: trimesh.Trimesh) -> list[Hole]:
    """Every round opening of the mesh, widest first, each counted once."""
    rings = [ring for wall in _curved_walls(mesh) if (ring := _ring(mesh, wall)) is not None]
    openings: list[Hole] = []
    for ring in sorted(rings, key=lambda ring: -ring.opening_mm):
        if not any(_same_opening(ring, kept) for kept in openings):
            openings.append(ring)
    return openings
