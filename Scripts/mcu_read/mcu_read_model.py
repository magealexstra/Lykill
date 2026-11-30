"""Reads an MCU board's pin holes from its own mesh, in the board's own frame.

The frame: origin the middle of the board, x across its width, y along its length with
+y toward the USB end, z up from the board's bottom toward the component side, right-handed,
millimetres. A pin hole is a round opening of pin size through the board, in a straight
row of at least four holes at one pitch, not cut in half by the board's edge.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import trimesh

from Scripts.shell_read.shell_read_holes import ShellReadError
from Scripts.shell_read.shell_read_rounds import CURVE_STEP_DEG

# A pin hole is this wide, and its wall has at least this many faces.
PIN_HOLE_MM = (0.7, 1.4)
WALL_FACES_MIN = 8
# A wall is one hole's when its faces lie square to the axis and face every one of
# this many directions within the spread and roundness shares.
WALL_FLATNESS = 0.05
WALL_DIRECTIONS = 8
WALL_ROUNDNESS = 0.05
WALL_INWARD_SHARE = 0.9
# Two wall pieces centred this close are one hole.
SAME_HOLE_MM = 0.3
# A hole centred this close to the board's edge is a castellation, not a pin.
EDGE_CASTELLATION_MM = 0.5
# Holes in a row sit on one line, equally spaced within this, at least this many.
ROW_LINE_MM = 0.05
ROW_PITCH_MM = 0.05
ROW_HOLES_MIN = 4
# A face lies on the board's bottom plane within this, or squares to its normal within this cosine.
PLANE_MM = 0.02
SQUARE_COS = 0.99
# The USB end overhangs the board's edge by at least this.
OVERHANG_MIN_MM = 0.3


@dataclass(frozen=True)
class McuPins:
    """The pin holes read from one model, with how the read went."""

    holes: list[tuple[float, float]]
    width_mm: float
    length_mm: float
    usb_overhang_mm: float
    # The whole stack from the board's bottom plane to its farthest point on the component
    # side: the board and the tallest component on it.
    stack_mm: float


def _walls(mesh: trimesh.Trimesh) -> list[np.ndarray]:
    """The mesh's curved walls, each as its faces."""
    pairs = mesh.face_adjacency
    angles = np.degrees(mesh.face_adjacency_angles)
    curved = np.zeros(len(mesh.faces), dtype=bool)
    curved[pairs[(angles > CURVE_STEP_DEG[0]) & (angles < CURVE_STEP_DEG[1])].ravel()] = True
    joined = (angles < CURVE_STEP_DEG[1]) & curved[pairs[:, 0]] & curved[pairs[:, 1]]
    return trimesh.graph.connected_components(
        pairs[joined], nodes=np.nonzero(curved)[0], min_len=WALL_FACES_MIN
    )


def _hole(mesh: trimesh.Trimesh, faces: np.ndarray, normal: int) -> np.ndarray | None:
    """The in-plane centre of the round opening a wall goes round along the board normal."""
    normals = mesh.face_normals[faces]
    weights = np.sqrt(mesh.area_faces[faces])[:, None]
    _, spread, directions = np.linalg.svd(normals * weights, full_matrices=False)
    if spread[2] > WALL_FLATNESS * spread[0] or abs(directions[2][normal]) < SQUARE_COS:
        return None
    across, along, _ = directions
    facing = np.degrees(np.arctan2(normals @ along, normals @ across))
    step = 360.0 / WALL_DIRECTIONS
    if len(np.unique(np.round(facing / step).astype(int) % WALL_DIRECTIONS)) < WALL_DIRECTIONS:
        return None
    centres = mesh.triangles_center[faces]
    flat = np.column_stack([centres @ across, centres @ along])
    fit = np.linalg.lstsq(
        np.column_stack([2 * flat, np.ones(len(flat))]), (flat ** 2).sum(axis=1), rcond=None
    )[0]
    radius = float(np.sqrt(fit[2] + fit[:2] @ fit[:2]))
    if (np.linalg.norm(flat - fit[:2], axis=1).std() > WALL_ROUNDNESS * radius
            or not PIN_HOLE_MM[0] <= 2 * radius <= PIN_HOLE_MM[1]):
        return None
    inward = ((fit[:2] - flat) * np.column_stack([normals @ across, normals @ along])).sum(axis=1)
    if np.mean(inward > 0) < WALL_INWARD_SHARE:
        return None
    return fit[0] * across + fit[1] * along


def _board_frame(mesh: trimesh.Trimesh) -> tuple[int, int, int, np.ndarray, int, int]:
    """The mesh axes as (normal, length, width, in-plane box, bottom side, up sign).

    The normal is the thinnest axis. The bottom is the extreme plane on that axis that
    carries more flat face area. The board's box is the extent of the faces on that plane.
    """
    normal = int(np.argmin(mesh.extents))
    levels = mesh.vertices[:, normal]
    best = None
    for side, level in ((0, levels.min()), (1, levels.max())):
        on_plane = (np.abs(mesh.triangles_center[:, normal] - level) < PLANE_MM) & (
            np.abs(mesh.face_normals[:, normal]) > SQUARE_COS
        )
        area = float(mesh.area_faces[on_plane].sum())
        if best is None or area > best[0]:
            best = (area, side, on_plane)
    _, side, on_plane = best
    plane_axes = [axis for axis in range(3) if axis != normal]
    points = mesh.triangles[on_plane].reshape(-1, 3)[:, plane_axes]
    box = np.array([points.min(axis=0), points.max(axis=0)])
    spans = box[1] - box[0]
    length = plane_axes[int(np.argmax(spans))]
    width = plane_axes[int(np.argmin(spans))]
    return normal, length, width, box, side, 1 if side == 0 else -1


def read_pin_holes(mesh: trimesh.Trimesh, name: str) -> McuPins:
    """The pin holes of one MCU board mesh, in the board's own frame, sorted by y then x."""
    normal, length, width, box, side, up = _board_frame(mesh)
    plane_axes = [axis for axis in range(3) if axis != normal]
    box_of = {axis: box[:, index] for index, axis in enumerate(plane_axes)}
    found: list[np.ndarray] = []
    for faces in _walls(mesh):
        centre = _hole(mesh, faces, normal)
        if centre is not None:
            found.append(centre[[length, width]])
    holes: list[np.ndarray] = []
    for centre in found:
        if not any(np.linalg.norm(centre - kept) < SAME_HOLE_MM for kept in holes):
            holes.append(centre)

    board_low = np.array([box_of[length][0], box_of[width][0]])
    board_high = np.array([box_of[length][1], box_of[width][1]])
    holes = [
        hole for hole in holes
        if np.all(hole - board_low > EDGE_CASTELLATION_MM)
        and np.all(board_high - hole > EDGE_CASTELLATION_MM)
    ]
    holes = _in_rows(holes)
    if not holes:
        raise ShellReadError(f"{name}: no pin holes found")

    extent = mesh.bounds[:, length]
    over_low = box_of[length][0] - extent[0]
    over_high = extent[1] - box_of[length][1]
    if max(over_low, over_high) < OVERHANG_MIN_MM or abs(over_low - over_high) < OVERHANG_MIN_MM:
        raise ShellReadError(f"{name}: the model does not say which end is the USB end")
    toward_high = over_high > over_low

    middle = np.array([box_of[length].mean(), box_of[width].mean()])
    y_sign = 1.0 if toward_high else -1.0
    # Right-handed: x = y cross z, with z the component side, from the bottom plane.
    y_axis = np.zeros(3)
    y_axis[length] = y_sign
    z_axis = np.zeros(3)
    z_axis[normal] = up
    x_axis = np.cross(y_axis, z_axis)
    x_sign = float(x_axis[width])
    out = [((hole[0] - middle[0]) * y_sign, (hole[1] - middle[1]) * x_sign) for hole in holes]
    ordered = sorted(((round(float(x), 3), round(float(y), 3)) for y, x in out),
                     key=lambda hole: (hole[1], hole[0]))
    spans = box[1] - box[0]
    return McuPins(
        ordered, float(spans.min()), float(spans.max()), float(max(over_low, over_high)),
        float(mesh.extents[normal]),
    )


def _in_rows(holes: list[np.ndarray]) -> list[np.ndarray]:
    """The holes that sit in a straight, equally spaced row of at least four."""
    kept: set[int] = set()
    for line_axis in (0, 1):
        run_axis = 1 - line_axis
        for first in range(len(holes)):
            line = [
                index for index, hole in enumerate(holes)
                if abs(hole[line_axis] - holes[first][line_axis]) < ROW_LINE_MM
            ]
            line.sort(key=lambda index: holes[index][run_axis])
            run = [line[0]]
            for index in line[1:]:
                if len(run) >= 2:
                    pitch = holes[run[-1]][run_axis] - holes[run[-2]][run_axis]
                    step = holes[index][run_axis] - holes[run[-1]][run_axis]
                    if abs(step - pitch) > ROW_PITCH_MM:
                        if len(run) >= ROW_HOLES_MIN:
                            kept.update(run)
                        run = [run[-1]]
                run.append(index)
            if len(run) >= ROW_HOLES_MIN:
                kept.update(run)
    return [holes[index] for index in sorted(kept)]
