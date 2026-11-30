"""Finds the switch holes of a shell's mesh, in the mesh's own frame.

A switch hole is two pairs of opposed flat walls, the pairs at right angles, each pair
one hole width apart. Nothing else in a shell has that shape at that size.
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import numpy as np
import trimesh

# The opening of an MX switch hole as shells draw it, and the room either side of it.
MX_HOLE_MM = 14.0
HOLE_ROOM_MM = 0.4
# A hole's wall is as long as the hole and as deep as the plate the switch clips into.
WALL_DEPTH_RANGE_MM = (0.8, 8.0)
# Opposed walls face each other within this cosine; a hole's two pairs cross within it.
OPPOSED_COS = -0.995
CROSSED_COS = 0.1
# Two walls of one pair sit across from each other, their centres this close in plane.
PAIR_OFFSET_MM = 1.5
# Two groups of openings are one shape when their spacings agree within this.
SAME_SHAPE_MM = 0.05
# The two pairs of one hole share a centre within this.
SHARED_CENTRE_MM = 2.0


class ShellReadError(RuntimeError):
    """A shell cannot be read. The message names the file and the reason."""


@dataclass(frozen=True)
class Hole:
    """One opening of the plate: its centre between the walls and its three unit directions.

    `across` and `along` are two directions across the opening (a switch hole's are its
    wall normals); `axis` is the line a part goes in along, its sign not yet settled.
    `opening_mm` is a round opening's diameter; a switch hole has none.
    """

    centre: np.ndarray
    across: np.ndarray
    along: np.ndarray
    axis: np.ndarray
    wall_points: np.ndarray
    opening_mm: float | None = None


def load_shell(path: Path) -> trimesh.Trimesh:
    """Load one STL as a single mesh."""
    mesh = trimesh.load(str(path), file_type="stl", force="mesh")
    if not isinstance(mesh, trimesh.Trimesh) or len(mesh.faces) == 0:
        raise ShellReadError(f"{path}: no mesh in the file")
    return mesh


def _hole_walls(mesh: trimesh.Trimesh) -> list[tuple[np.ndarray, np.ndarray, np.ndarray]]:
    """Every flat face of the mesh shaped like one wall of a switch hole.

    Returns each as (centre, normal, its points).
    """
    low, high = MX_HOLE_MM - HOLE_ROOM_MM, MX_HOLE_MM + HOLE_ROOM_MM
    walls = []
    for faces, normal in zip(mesh.facets, mesh.facets_normal):
        points = mesh.vertices[np.unique(mesh.faces[faces])]
        centre = points.mean(axis=0)
        _, _, directions = np.linalg.svd(points - centre, full_matrices=False)
        spans = np.ptp((points - centre) @ directions[:2].T, axis=0)
        if low < spans.max() < high + 0.2 and (
            WALL_DEPTH_RANGE_MM[0] < spans.min() < WALL_DEPTH_RANGE_MM[1]
        ):
            walls.append((centre, normal, points))
    return walls


def _opposed_pairs(
    walls: list[tuple[np.ndarray, np.ndarray, np.ndarray]]
) -> list[tuple[int, int, np.ndarray]]:
    """Pairs of walls facing each other one hole width apart: (wall, wall, midpoint)."""
    low, high = MX_HOLE_MM - HOLE_ROOM_MM, MX_HOLE_MM + HOLE_ROOM_MM + 0.2
    pairs = []
    for a in range(len(walls)):
        centre_a, normal_a, _ = walls[a]
        for b in range(a + 1, len(walls)):
            centre_b, normal_b, _ = walls[b]
            if normal_a @ normal_b > OPPOSED_COS:
                continue
            between = centre_b - centre_a
            gap = abs(between @ normal_a)
            offset = np.linalg.norm(between - (between @ normal_a) * normal_a)
            if low < gap < high and offset < PAIR_OFFSET_MM:
                pairs.append((a, b, (centre_a + centre_b) / 2))
    return pairs


def find_holes(mesh: trimesh.Trimesh) -> list[Hole]:
    """The switch holes of the mesh. A pair of walls with no crossing pair is no hole."""
    walls = _hole_walls(mesh)
    pairs = _opposed_pairs(walls)
    holes: list[Hole] = []
    taken: set[int] = set()
    for first in range(len(pairs)):
        if first in taken:
            continue
        a, b, mid_first = pairs[first]
        across = walls[a][1]
        for second in range(first + 1, len(pairs)):
            if second in taken:
                continue
            c, d, mid_second = pairs[second]
            along = walls[c][1]
            if abs(across @ along) > CROSSED_COS:
                continue
            if np.linalg.norm(mid_second - mid_first) > SHARED_CENTRE_MM:
                continue
            taken.update((first, second))
            axis = np.cross(across, along)
            axis /= np.linalg.norm(axis)
            along = np.cross(axis, across)
            # Each pair fixes the centre across its own walls; the depth is settled later.
            centre = (mid_first + mid_second) / 2
            centre = centre + ((mid_first - centre) @ across) * across
            centre = centre + ((mid_second - centre) @ along) * along
            points = np.vstack([walls[i][2] for i in (a, b, c, d)])
            holes.append(Hole(centre, across, along, axis, points))
            break
    return holes


def split_halves(holes: list[Hole], path: Path) -> dict[str, list[Hole]]:
    """The openings of a model holding both halves, parted at the widest gap along x.

    The model is taken as drawn: the left half toward its lower x.
    """
    ordered = sorted(holes, key=lambda hole: hole.centre[0])
    gaps = [b.centre[0] - a.centre[0] for a, b in zip(ordered, ordered[1:])]
    if not gaps:
        raise ShellReadError(f"{path}: one opening cannot be parted into two halves")
    cut = max(range(len(gaps)), key=gaps.__getitem__) + 1
    return {"left": ordered[:cut], "right": ordered[cut:]}


def _spacings(holes: list[Hole]) -> np.ndarray:
    """Every distance between two of the openings, in order: a group's shape, however it lies."""
    centres = np.array([hole.centre for hole in holes])
    apart = np.linalg.norm(centres[:, None, :] - centres[None, :, :], axis=2)
    return np.sort(apart[np.triu_indices(len(centres), k=1)])


def named_half(holes: list[Hole], hand: str, path: Path) -> list[Hole]:
    """The openings of the one half a declaration names.

    A model declared as one half may still hold the pair laid out for making, the second
    turned to nest. When its openings part at the widest gap into two groups of one shape,
    the named hand's group is taken, the left toward the lower x.
    """
    if len(holes) < 2:
        return holes
    left, right = split_halves(holes, path).values()
    if len(left) != len(right):
        return holes
    if np.abs(_spacings(left) - _spacings(right)).max() > SAME_SHAPE_MM:
        return holes
    return left if hand == "left" else right
