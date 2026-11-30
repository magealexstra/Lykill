"""Reads a switch's real matrix row and column, and its thumb literal, from the nets.

The nets come from `kicad-cli pcb export ipc2581`, not from the older IPC-D-356 export,
whose fixed-width net-name field silently truncates names over about 14 characters and
would destroy a literal such as `thumb_inner_home`. IPC-2581 keeps every name in full.
The read goes through `kicad-cli`, so board dialect never matters here.
"""

from __future__ import annotations

import re
import tempfile
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Optional

from Scripts.board_import.board_import_kicad_cli import KicadCliError, run_kicad_cli

# A row or column net: `row0`, `COL_3`.
_ROWCOL_NET_RE = re.compile(r"^(row|col)_?(\d+)$", re.IGNORECASE)
# The net KiCad names for the wire between a switch and its diode: `Net-(D19-Pad2)` in
# older files, `Net-(D19-K)` or `Net-(D19-A)` since.
_DIODE_SHARED_NET_RE = re.compile(r"^Net-\((?P<ref>[A-Za-z0-9_]+)-[^)]+\)$", re.IGNORECASE)
_IPC2581_NS = "{http://webstds.ipc.org/2581}"


def export_component_nets(pcb_path: Path) -> dict[str, set[str]]:
    """Every component's connected net names, as `{reference: {net, ...}}`.

    Raises `KicadCliError` on a failed export; the caller treats that as the trace
    being unavailable for this board and falls back to geometric assignment, since
    this data improves on geometry and is not a required field.
    """
    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp) / "netlist.xml"
        run_kicad_cli(
            ["kicad-cli", "pcb", "export", "ipc2581", "--output", str(out), str(pcb_path)],
            pcb_path,
            "an ipc2581 netlist",
        )
        try:
            tree = ET.parse(out)
        except ET.ParseError as exc:
            raise KicadCliError(
                f"ipc2581 netlist for {pcb_path} is not valid XML: {exc}"
            ) from exc

    ref_nets: dict[str, set[str]] = {}
    for net_set in tree.getroot().iter(f"{_IPC2581_NS}Set"):
        net = net_set.get("net")
        if not net:
            continue
        for pinref in net_set.iter(f"{_IPC2581_NS}PinRef"):
            ref = pinref.get("componentRef")
            if ref:
                ref_nets.setdefault(ref, set()).add(net)
    return ref_nets


def trace_switch_identity(
    ref: str, ref_nets: dict[str, set[str]]
) -> tuple[Optional[int], Optional[int], bool]:
    """Resolve one switch's matrix row, column and thumb literal from its own nets.

    Two independent signals, both declared and never inferred.

    The matrix row and column: a switch has two pads. One may resolve directly to a
    `(row|col)N`-shaped net name (`row0`, `COL_3`), case-insensitive. The other typically routes
    through the switch's own diode: it shares an auto-generated net such as
    `Net-(D19-Pad2)` with one of the diode's pads, and the diode's other pad carries
    the real row or column name. Either axis this cannot resolve is None.

    The thumb literal: if "thumb" appears, case-insensitively, anywhere in the chain
    (the switch's own nets, or the diode's when a hop was taken), `is_thumb` is True.
    That is literal text read back from the source, not a guess from position.
    """
    nets = ref_nets.get(ref)
    if not nets:
        return None, None, False

    is_thumb = any("thumb" in n.lower() for n in nets)
    resolved: dict[str, int] = {}
    unresolved: list[str] = []
    for n in nets:
        m = _ROWCOL_NET_RE.match(n)
        if m:
            resolved[m.group(1).lower()] = int(m.group(2))
        else:
            unresolved.append(n)

    for n in unresolved:
        m = _DIODE_SHARED_NET_RE.match(n)
        if not m:
            continue
        diode_nets = ref_nets.get(m.group("ref"), set())
        # A diode is on two nets. A net named for any other part (a key's own light, the
        # next key in a chain of lights) is not the way to this key's row or column.
        if len(diode_nets) != 2:
            continue
        if any("thumb" in dn.lower() for dn in diode_nets):
            is_thumb = True
        for dn in diode_nets:
            mm = _ROWCOL_NET_RE.match(dn)
            if mm:
                resolved[mm.group(1).lower()] = int(mm.group(2))

    return resolved.get("row"), resolved.get("col"), is_thumb
