"""Writes an njosn as text: one item a line, so the file is short and a change to one
footprint or hole is one changed line."""

from __future__ import annotations

import json
from typing import Any


def _line(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False, separators=(", ", ": "))


def _block(value: Any, indent: int) -> str:
    """A list or a dict whose members are each written on one line."""
    pad = " " * (indent + 2)
    close = " " * indent
    if isinstance(value, list):
        if not value:
            return "[]"
        return "[\n" + ",\n".join(pad + _line(item) for item in value) + f"\n{close}]"
    if not value:
        return "{}"
    return "{\n" + ",\n".join(
        f"{pad}{_line(key)}: {_line(item)}" for key, item in value.items()
    ) + f"\n{close}}}"


def njosn_text(njosn: dict[str, Any]) -> str:
    """The njosn as JSON text. The edge and the conclusions are written one level deeper
    than the rest: their members are themselves lists of items."""
    parts: list[str] = []
    for key, value in njosn.items():
        if key in ("edge", "concluded"):
            inner = ",\n".join(
                f"    {_line(name)}: {_block(member, 4)}" for name, member in value.items()
            )
            parts.append(f"  {_line(key)}: {{\n{inner}\n  }}")
        elif isinstance(value, (list, dict)):
            parts.append(f"  {_line(key)}: {_block(value, 2)}")
        else:
            parts.append(f"  {_line(key)}: {_line(value)}")
    return "{\n" + ",\n".join(parts) + "\n}\n"
