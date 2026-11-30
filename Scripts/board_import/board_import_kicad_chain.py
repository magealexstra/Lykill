"""Chains polyline segments into closed loops and measures polygons."""

from __future__ import annotations

import math


def chain_segments_to_cycles(
    segments: list[list[tuple[float, float]]], tol: float = 0.25
) -> list[list[tuple[float, float]]]:
    """Chain unordered polyline segments into closed cycles of vertices.

    Segments that already close on themselves are skipped; the caller separates
    those out first. `tol` is the endpoint connection tolerance in mm.
    """
    vertices: list[tuple[float, float]] = []

    def get_vid(pt: tuple[float, float]) -> int:
        """Find or register a vertex id within tolerance."""
        for vid, v in enumerate(vertices):
            if math.hypot(pt[0] - v[0], pt[1] - v[1]) <= tol:
                return vid
        vertices.append((round(pt[0], 4), round(pt[1], 4)))
        return len(vertices) - 1

    adj: dict[int, list[tuple[int, int, bool, list[tuple[float, float]]]]] = {}
    for seg_idx, seg in enumerate(segments):
        v1 = get_vid(seg[0])
        v2 = get_vid(seg[-1])
        if v1 == v2:
            continue
        adj.setdefault(v1, []).append((v2, seg_idx, True, seg))
        adj.setdefault(v2, []).append((v1, seg_idx, False, list(reversed(seg))))

    visited_edges: set[int] = set()
    cycles: list[list[tuple[float, float]]] = []

    for v_start in range(len(vertices)):
        for v_next, seg_idx, is_fwd, pts in adj.get(v_start, []):
            if seg_idx in visited_edges:
                continue
            cycle_pts = list(pts)
            cycle_edges = [seg_idx]
            visited_edges.add(seg_idx)
            curr_v = v_next
            prev_seg = seg_idx
            while curr_v != v_start:
                next_edges = [
                    e
                    for e in adj.get(curr_v, [])
                    if e[1] != prev_seg
                    and e[1] not in visited_edges
                    and e[1] not in cycle_edges
                ]
                if not next_edges:
                    closing = [
                        e
                        for e in adj.get(curr_v, [])
                        if e[0] == v_start
                        and e[1] not in visited_edges
                        and e[1] not in cycle_edges
                    ]
                    if closing:
                        e = closing[0]
                        cycle_edges.append(e[1])
                        visited_edges.add(e[1])
                        cycle_pts.extend(e[3][1:])
                        curr_v = v_start
                    break
                e = next_edges[0]
                cycle_edges.append(e[1])
                visited_edges.add(e[1])
                cycle_pts.extend(e[3][1:])
                curr_v = e[0]
                prev_seg = e[1]
            if curr_v == v_start and len(cycle_edges) >= 3:
                if (
                    math.hypot(
                        cycle_pts[-1][0] - cycle_pts[0][0],
                        cycle_pts[-1][1] - cycle_pts[0][1],
                    )
                    <= tol
                ):
                    cycle_pts = cycle_pts[:-1]
                cycles.append(cycle_pts)
    return cycles


def compute_polygon_area(pts: list[tuple[float, float]]) -> float:
    """Signed area of a polygon by the shoelace formula: positive when counter-clockwise."""
    if len(pts) < 3:
        return 0.0
    a = 0.0
    for i in range(len(pts)):
        p1 = pts[i]
        p2 = pts[(i + 1) % len(pts)]
        a += p1[0] * p2[1] - p2[0] * p1[1]
    return a * 0.5


def ensure_ccw(pts: list[tuple[float, float]]) -> list[tuple[float, float]]:
    """The polygon's vertices ordered counter-clockwise."""
    if compute_polygon_area(pts) < 0:
        return list(reversed(pts))
    return pts
