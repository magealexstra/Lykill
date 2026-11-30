"""Builds the draft board dict of a shell: its switches posed, none assigned."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from Scripts.board_import.board_import_declaration_provenance import BoardDeclaration
from Scripts.board_import.board_import_kicad import board_name_from_id
from Scripts.board_import.board_import_layout_mm import round3
from Scripts.board_import.board_import_pose import default_pose_defaults
from Scripts.shell_read.shell_read_frame import SwitchPose, mirrored

_SIDE_PREFIX = {"left": "L", "right": "R"}
# The step from a key to the next along its column, per switch standard, and the room
# either side of it. Choc keys sit 17 mm apart along a column, MX keys 19.05.
COLUMN_STEP_MM = {"ChocV1": 17.0, "MX": 19.05}
COLUMN_STEP_ROOM_MM = 0.4


def _angle(degrees: float) -> float:
    """An angle as the app saves it: three places, and a zero that carries no sign."""
    return round3(degrees) + 0.0


def _switch(pose: SwitchPose, side: str, index: int) -> dict[str, Any]:
    """One switch. Its column is its place along the half and says nothing of a finger."""
    switch = {
        "id": f"{_SIDE_PREFIX[side]}_SW{index}",
        "side": side,
        "x": round(pose.x, 6),
        "y": round(pose.y, 6),
        "z": round(pose.z, 6),
        "rotationDeg": _angle(pose.rotation_deg),
        "col": index,
        "row": 0,
        "thumbGroupId": None,
        "thumbGroupModular": False,
        "unitWidth": 1,
    }
    if not pose.flat:
        switch["tiltXDeg"] = _angle(pose.tilt_x_deg)
        switch["tiltYDeg"] = _angle(pose.tilt_y_deg)
    return switch


def half_switches(poses: list[SwitchPose], side: str) -> list[dict[str, Any]]:
    """A half's switches, numbered from the half's left to its right, then back to front."""
    return [_switch(pose, side, index) for index, pose in enumerate(_ordered(poses))]


def _ordered(poses: list[SwitchPose]) -> list[SwitchPose]:
    return sorted(poses, key=lambda p: (round(p.x, 1), p.y))


def round_opening_lines(halves: dict[str, list[SwitchPose]]) -> list[str]:
    """One line per round opening: the id its place carries and its diameter."""
    lines = []
    for side in ("left", "right"):
        for switch, pose in zip(half_switches(halves[side], side), _ordered(halves[side])):
            if pose.opening_mm is not None:
                lines.append(f"  Round opening: {switch['id']}  {pose.opening_mm:.1f} mm across")
    return lines


def flat_plate_standard(poses: list[SwitchPose]) -> str | None:
    """The switch standard a flat plate's spacing is drawn at, or None when it shows neither.

    Each key's nearest neighbour is the next key of its own column; the step most of them
    take names the standard. A Choc plate is written as Choc V1: the spacing does not tell
    the two Choc standards apart, and Choc V2 takes the XDA cap, which is wider than a
    17 mm step.
    """
    spots = [(pose.x, pose.y) for pose in poses if pose.opening_mm is None]
    nearest = [
        min(((ax - bx) ** 2 + (ay - by) ** 2) ** 0.5 for bx, by in spots if (bx, by) != (ax, ay))
        for ax, ay in spots
    ]
    counts = {
        standard: sum(1 for d in nearest if abs(d - step) < COLUMN_STEP_ROOM_MM)
        for standard, step in COLUMN_STEP_MM.items()
    }
    standard = max(counts, key=counts.__getitem__)
    return standard if counts[standard] > len(nearest) / 2 else None


def other_hand(side: str) -> str:
    return "right" if side == "left" else "left"


def build_board(
    board_id: str,
    declaration: BoardDeclaration,
    halves: dict[str, list[SwitchPose]],
) -> dict[str, Any]:
    """The draft board dict. A half with no shell of its own is its other hand mirrored."""
    for side in ("left", "right"):
        if side not in halves:
            halves[side] = [mirrored(pose) for pose in halves[other_hand(side)]]
    switches = [s for side in ("left", "right") for s in half_switches(halves[side], side)]
    flat = all(pose.flat for poses in halves.values() for pose in poses)
    pose_block: dict[str, Any] = (
        # A flat plate's switches are seats: the hand model poses the board.
        {"posedBy": "ergonomics"} if flat
        # A shell's switches carry its own 3D pose.
        else {"posedBy": "file", "geometrySource": "generator"}
    )
    hardware: dict[str, Any] = {}
    standard = flat_plate_standard(halves["left"]) if flat else None
    if standard is not None:
        hardware["switchCompatibility"] = [standard]
    return {
        "id": board_id,
        "name": board_name_from_id(board_id),
        "sourceFormat": "manual",
        **pose_block,
        "poseDefaults": default_pose_defaults(),
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "topology": {"isSplit": True, "bodies": ["left", "right"], "isReversible": False},
        "switches": switches,
        "peripherals": [],
        "geometry": {},
        "hardware": hardware,
        "assets": {},
        "catalog": {
            "author": declaration.author,
            "repoUrl": declaration.repository_url,
            "license": declaration.license,
            "commitSha": declaration.commit_sha,
        },
    }
