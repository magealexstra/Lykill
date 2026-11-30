"""The KLE cursor: key placement state across the rows of a KLE or Via layout."""

from __future__ import annotations

from typing import Any

from Scripts.board_import.board_import_layout_errors import LayoutImportError


class KleCursor:
    """Tracks cumulative KLE key-placement state across a row.

    The semantics follow the reference deserializer, ijprest/kle-serial:

    * `r`, `rx` and `ry` may appear only on the first key of a row.
    * `x` and `y` are cumulative deltas, never absolute.
    * After a key is placed the cursor advances by that key's width, and width and
      height reset to 1.
    * At the end of a row `y` increments by 1 and `x` returns to the rotation origin
      `rx`, not to zero.

    One deliberate divergence: setting `rx` or `ry` moves the cursor to the rotation
    origin at once, as the KLE editor does, so a new rotation cluster's first row is
    placed at its own origin. Setting only `rx` still resets `y` to the current `ry`,
    because a rotation origin is a point.
    """

    def __init__(self) -> None:
        self.x = 0.0
        self.y = 0.0
        self.r = 0.0
        self.rx = 0.0
        self.ry = 0.0
        self.w = 1.0
        self.h = 1.0
        self.decal = False
        self.keys_placed_in_row = 0

    def apply_props(self, props: dict[str, Any]) -> None:
        rotation_props = [p for p in ("r", "rx", "ry") if p in props]
        if rotation_props and self.keys_placed_in_row > 0:
            raise LayoutImportError(
                f"KLE rotation properties {', '.join(rotation_props)} may only appear on "
                f"the first key of a row; found after {self.keys_placed_in_row} key(s) "
                f"had already been placed"
            )
        if "r" in props:
            self.r = float(props["r"])
        if "rx" in props or "ry" in props:
            if "rx" in props:
                self.rx = float(props["rx"])
            if "ry" in props:
                self.ry = float(props["ry"])
            self.x = self.rx
            self.y = self.ry
        if "x" in props:
            self.x += float(props["x"])
        if "y" in props:
            self.y += float(props["y"])
        if "w" in props:
            self.w = float(props["w"])
        if "h" in props:
            self.h = float(props["h"])
        # `d` marks the next key as a decal: a label drawn on the layout, not a
        # switch. It is per-key state, cleared by `advance`.
        if "d" in props:
            self.decal = bool(props["d"])

    def advance(self) -> None:
        self.x += self.w
        self.w = 1.0
        self.h = 1.0
        self.decal = False
        self.keys_placed_in_row += 1

    def reset_for_new_row(self) -> None:
        self.y += 1.0
        self.x = self.rx
        self.w = 1.0
        self.h = 1.0
        self.decal = False
        self.keys_placed_in_row = 0
