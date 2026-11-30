"""Turns a shell's holes into switch poses in the board file's frame.

The board file's frame is millimetres, Z up, the body's own origin. A switch's pose is
`R = Rz(rotationDeg) Ry(tiltYDeg) Rx(tiltXDeg)` with its position on the plate's bottom
face, which the app takes to be `FILE_PLATE_THICKNESS_MM` under the plate's top along the
key's own up.
"""

from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np
import trimesh

from Scripts.shell_read.shell_read_holes import Hole, ShellReadError

# The app adds this along a file-posed key's up to reach the plate's top.
FILE_PLATE_THICKNESS_MM = 4.0
# The turn that brings each of a mesh's axes to Z up, keeping the mesh right-handed.
_TO_Z_UP = {
    (2, 1): np.eye(3),
    (2, -1): np.diag([1.0, -1.0, -1.0]),
    (1, 1): np.array([[1.0, 0.0, 0.0], [0.0, 0.0, -1.0], [0.0, 1.0, 0.0]]),
    (1, -1): np.array([[1.0, 0.0, 0.0], [0.0, 0.0, 1.0], [0.0, -1.0, 0.0]]),
}
_AXIS_NAMES = "XYZ"
# An opening of the plate faces up within this cosine of the frame's z.
PLATE_UP_COS = 0.5
# A face lies flat on the floor within this cosine and this height of the mesh's end.
FLAT_COS = 0.999
FLOOR_BAND_MM = 0.2
# The holes of a flat plate open along one line within this cosine.
FLAT_PLATE_COS = 0.9999
# A rim a shell stands on is at least this much flat area.
FLOOR_AREA_MIN_MM2 = 50.0


@dataclass(frozen=True)
class SwitchPose:
    """One switch in the board file's frame."""

    x: float
    y: float
    z: float
    rotation_deg: float
    tilt_x_deg: float
    tilt_y_deg: float
    opening_mm: float | None = None
    flat: bool = False


def _flat_area(mesh: trimesh.Trimesh, axis: int, at_low_end: bool) -> float:
    """The area of the mesh's faces lying flat on one end of its extent along an axis."""
    heights = mesh.triangles_center[:, axis]
    end = heights.min() if at_low_end else heights.max()
    flat = np.abs(mesh.face_normals[:, axis]) > FLAT_COS
    return float(mesh.area_faces[flat & (np.abs(heights - end) < FLOOR_BAND_MM)].sum())


def is_flat_plate(holes: list[Hole]) -> bool:
    """True when every switch hole opens along one line: a flat plate, not a sculpted shell."""
    axes = np.array([hole.axis for hole in holes if hole.opening_mm is None])
    return bool(np.all(np.abs(axes @ axes[0]) > FLAT_PLATE_COS))


def _up_of(
    mesh: trimesh.Trimesh, holes: list[Hole], path_name: str, flip: bool
) -> tuple[int, int]:
    """The mesh's own up as (axis, sign).

    The axis is the one the holes open along. A shell stands on a flat rim and its plate
    is curved, so the end of that axis carrying the flat area is the floor. A flat plate
    is flat at both ends and reads the same from either side but for its hand, so it is
    taken as drawn, its top toward the axis's positive end, unless `flip` says it was drawn
    top down.
    """
    axes = np.array([hole.axis for hole in holes if hole.opening_mm is None])
    axes[axes @ axes[0] < 0] *= -1
    axis = int(np.argmax(np.abs(axes.mean(axis=0))))
    if is_flat_plate(holes):
        return axis, (-1 if flip else 1)
    low, high = _flat_area(mesh, axis, True), _flat_area(mesh, axis, False)
    if max(low, high) < FLOOR_AREA_MIN_MM2 or min(low, high) > max(low, high) / 2:
        raise ShellReadError(
            f"{path_name}: no flat rim to stand on along {_AXIS_NAMES[axis]} "
            f"({low:.0f} and {high:.0f} mm2 at its ends); the shell's up is not known"
        )
    return axis, (1 if low > high else -1)


def _pose_angles(rotation: np.ndarray) -> tuple[float, float, float]:
    """(rotationDeg, tiltXDeg, tiltYDeg) of `R = Rz Ry Rx`."""
    tilt_y = math.asin(max(-1.0, min(1.0, -rotation[2][0])))
    tilt_x = math.atan2(rotation[2][1], rotation[2][2])
    turn = math.atan2(rotation[1][0], rotation[0][0])
    return math.degrees(turn), math.degrees(tilt_x), math.degrees(tilt_y)


def switch_poses(
    mesh: trimesh.Trimesh, holes: list[Hole], path_name: str,
    turn_deg: float = 0.0, flip: bool = False,
) -> list[SwitchPose]:
    """Every hole as a switch pose, the half centred on its holes and standing on z 0.

    A mesh does not say which way its board faces: `turn_deg` turns the model about its up
    to bring the board's far side to +y, and `flip` reads a flat plate drawn top down.
    """
    axis, sign = _up_of(mesh, holes, path_name, flip)
    turn = _TO_Z_UP.get((axis, sign))
    if turn is None:
        raise ShellReadError(
            f"{path_name}: the holes open along {_AXIS_NAMES[axis]}; "
            f"a shell drawn on its side is not read"
        )
    outward = np.array([h.axis if h.axis[axis] * sign > 0 else -h.axis for h in holes])
    angle = math.radians(turn_deg)
    turn = np.array([
        [math.cos(angle), -math.sin(angle), 0.0],
        [math.sin(angle), math.cos(angle), 0.0],
        [0.0, 0.0, 1.0],
    ]) @ turn
    floor = float((mesh.vertices @ turn.T)[:, 2].min())

    # An opening in a wall (a jack's, a port's) lies on its side and is no part of the plate.
    on_plate = [i for i, up_mesh in enumerate(outward) if (turn @ up_mesh)[2] > PLATE_UP_COS]
    holes = [holes[i] for i in on_plate]
    outward = outward[on_plate]

    placed = []
    for hole, up_mesh in zip(holes, outward):
        up = turn @ up_mesh
        # A square hole reads the same every quarter turn: the key's own x is the wall
        # direction nearest the frame's x.
        candidates = [turn @ d for d in (hole.across, -hole.across, hole.along, -hole.along)]
        key_x = max(candidates, key=lambda d: d[0])
        key_y = np.cross(up, key_x)
        rotation = np.column_stack([key_x, key_y, up])
        top = float((hole.wall_points @ up_mesh).max())
        centre = hole.centre + (top - hole.centre @ up_mesh) * up_mesh
        bottom = turn @ centre - FILE_PLATE_THICKNESS_MM * up
        placed.append((bottom, rotation, hole.opening_mm))

    spots = np.array([p[0] for p in placed])
    middle = (spots.min(axis=0) + spots.max(axis=0)) / 2
    flat = is_flat_plate(holes)
    poses = []
    for bottom, rotation, opening_mm in placed:
        turn_deg, tilt_x, tilt_y = _pose_angles(rotation)
        # A flat plate's switches are seats on z 0 with no tilt: the app poses the board.
        poses.append(SwitchPose(
            x=float(bottom[0] - middle[0]), y=float(bottom[1] - middle[1]),
            z=0.0 if flat else float(bottom[2] - floor),
            rotation_deg=turn_deg,
            tilt_x_deg=0.0 if flat else tilt_x, tilt_y_deg=0.0 if flat else tilt_y,
            opening_mm=opening_mm, flat=flat,
        ))
    return poses


def mirrored(pose: SwitchPose) -> SwitchPose:
    """The same switch on the other hand: the frame's x flipped."""
    return SwitchPose(
        x=-pose.x, y=pose.y, z=pose.z,
        rotation_deg=-pose.rotation_deg, tilt_x_deg=pose.tilt_x_deg,
        tilt_y_deg=-pose.tilt_y_deg, opening_mm=pose.opening_mm, flat=pose.flat,
    )
