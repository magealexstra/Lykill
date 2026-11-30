"""The pose declarations every `lykill-board.json` carries.

The app's loader refuses a file without `posedBy` and refuses any pose default it does not
have. The values written here are the ones every PCB-born board carries.
"""

from __future__ import annotations

from typing import Any


def default_pose_defaults() -> dict[str, Any]:
    """Medium hand and the knobs at the PCB-born boards' values."""
    return {
        "handSize": "medium",
        "tentDeg": 12,
        "rowGapMm": 0,
        "columnGapMm": 0,
    }
