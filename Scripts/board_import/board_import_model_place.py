"""Builds a PCB's body and places it in the app's body frame.

The body is one rule for every board: the board's face, less every hole the file's footprints
drill that the face lacks, extruded to the finished board's thickness. The face is the board's own
face in
kicad-cli's board-only STEP (it carries the holes kicad-cli cut, vias and pads included), or,
where the STEP has no face spanning the outline, the outline less its cut-outs. The export's
shells are never read as the body: a stray edge on the edge layer leaves them unsewn, with no
solid, or leaves a small fragment beside them as the one solid in the file; and kicad-cli's
face builder can drop a hole's edges (its `BOPAlgo_AlertFaceBuilderUnusedEdges`), which the
footprints' own holes put back.

A body's origin is the centroid of its switches, the same point the board file's
coordinates are taken from, so a PCB model lands exactly where the board file says the
outline is.
"""

from __future__ import annotations

import sys
from pathlib import Path

import build123d as b3d

from Scripts.board_import.board_import_kicad_build import PCB_THICKNESS_MM, BoardImportError
from Scripts.board_import.board_import_kicad_cli import (
    export_drill_holes, export_footprints, run_kicad_cli,
)
from Scripts.board_import.board_import_kicad_contour import BoardContour
from Scripts.board_import.board_import_kicad_file import read_kicad_file
from Scripts.board_import.board_import_kicad_switches import identify_switches, owned_by_file

# How far the board face's span may stand from the outline's: the outline's arcs are read as
# chords, the STEP's as arcs.
_SPAN_MATCH_MM = 0.1


def body_centre_mm(pcb_path: Path, contour: BoardContour) -> tuple[float, float]:
    """Where the outline's bounding-box centre sits relative to the switch centroid."""
    switches = identify_switches(
        export_footprints(pcb_path), export_drill_holes(pcb_path),
        owned_by_file(read_kicad_file(pcb_path)),
    ).switches
    if not switches:
        raise BoardImportError(f"{pcb_path}: no switches identified.")
    cx = sum(s.footprint.x for s in switches) / len(switches)
    cy = sum(s.footprint.y for s in switches) / len(switches)
    xs = [p[0] - cx for p in contour.outer]
    ys = [p[1] - cy for p in contour.outer]
    return (min(xs) + max(xs)) / 2.0, (min(ys) + max(ys)) / 2.0


def export_board_step(pcb_path: Path, step_path: Path) -> None:
    """Write kicad-cli's board-only STEP, with via holes cut into the body."""
    run_kicad_cli(
        [
            "kicad-cli", "pcb", "export", "step",
            "--board-only", "--cut-vias-in-body", "--force",
            "-o", str(step_path), str(pcb_path),
        ],
        pcb_path,
        "the board STEP",
    )


def board_face(step_path: Path, contour: BoardContour) -> b3d.Face | None:
    """The STEP's board face: the flat face on its underside whose span is the outline's (the
    largest, should two qualify), or None when no face spans the outline."""
    shape = b3d.import_step(str(step_path))
    underside = shape.bounding_box().min.Z
    width = max(p[0] for p in contour.outer) - min(p[0] for p in contour.outer)
    height = max(p[1] for p in contour.outer) - min(p[1] for p in contour.outer)

    def spans_outline(face: b3d.Face) -> bool:
        box = face.bounding_box()
        return (face.geom_type == b3d.GeomType.PLANE and box.size.Z < 1e-6
                and abs(box.min.Z - underside) < 1e-6
                and abs(box.size.X - width) <= _SPAN_MATCH_MM
                and abs(box.size.Y - height) <= _SPAN_MATCH_MM)

    faces = [face for face in shape.faces() if spans_outline(face)]
    return max(faces, key=lambda f: f.area) if faces else None


def outline_face(contour: BoardContour) -> b3d.Face | b3d.Sketch:
    """The board's face from its own outline, less its cut-outs."""
    face = b3d.make_face(b3d.Polyline(*[(x, y) for x, y in contour.outer], close=True))
    cutouts = [
        b3d.make_face(b3d.Polyline(*[(x, y) for x, y in cutout.points], close=True))
        for cutout in contour.cutouts if len(cutout.points) >= 3
    ]
    return face - cutouts if cutouts else face


def drilled_body(face: b3d.Face | b3d.Sketch, pcb_path: Path,
                 centre_mm: tuple[float, float]) -> b3d.Solid:
    """The face less every hole the file's footprints drill that the face does not already
    have (board stands at the hole's centre; round, or a slot along its own turn), extruded up
    to `PCB_THICKNESS_MM` (kicad-cli's board-only export models only the dielectric core,
    thinner than the finished board), its bottom at Z = 0 and its bounding-box centre at
    `centre_mm` in XY. A hole the face has is never cut twice: a cut on its own edge leaves
    slivers that will not tessellate. Returned bare: a compound will not write back to STEP."""
    plane_z = face.bounding_box().min.Z
    faces = face.faces()
    holes: list[b3d.Sketch] = []
    for footprint in read_kicad_file(pcb_path).footprints:
        for hole in footprint.holes:
            if not any(f.is_inside((hole.x, hole.y, plane_z)) for f in faces):
                continue
            if hole.slot_length_mm is not None:
                holes.append(b3d.Pos(hole.x, hole.y) * b3d.SlotOverall(
                    hole.slot_length_mm, hole.drill_mm, rotation=hole.slot_rotation_deg or 0.0))
            else:
                holes.append(b3d.Pos(hole.x, hole.y) * b3d.Circle(hole.drill_mm / 2.0))
    if holes:
        print(f"  Model: {len(holes)} footprint holes the face lacks are cut.", file=sys.stderr)
        face = face - holes
    body = b3d.extrude(face, amount=PCB_THICKNESS_MM, dir=(0, 0, 1))
    box = body.bounding_box()
    shift = (
        centre_mm[0] - (box.min.X + box.max.X) / 2.0,
        centre_mm[1] - (box.min.Y + box.max.Y) / 2.0,
        -box.min.Z,
    )
    return body.moved(b3d.Location(shift)).solid()


def mirror_solid(solid: b3d.Solid) -> b3d.Solid:
    """The solid mirrored across the YZ plane, X to -X."""
    return solid.mirror(b3d.Plane.YZ)
