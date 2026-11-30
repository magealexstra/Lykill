"""KiCad extraction through `kicad-cli`, the one boundary through which KiCad data enters.

`kicad-cli` is KiCad's own code, so the format dialects of `.kicad_pcb` files (the
`(module ...)` of pcbnew 5.1 and the `(footprint ...)` of KiCad 9) are its concern and
not ours. Three conventions are fixed here, once:

- Rotation is normalized to (-180, +180] by `normalize_rotation_deg`, the only
  implementation. `kicad-cli` emits unsigned angles: a -12 degree footprint exports as
  348.
- Coordinates are Y up. `kicad-cli`'s position and drill exports both negate KiCad's
  internal Y down, so board content lands at negative Y. Callers convert to the lykill
  frame deliberately; a conversion that negates an axis is a reflection, which negates
  rotation.
- Positions and drills share one frame: a switch footprint sits on its centre-post
  hole to the emitted precision, which is what lets footprints be checked against the
  drill pattern.

Failures name the board file. Nothing here substitutes a default for data it could not
read.
"""

from __future__ import annotations

import csv
import math
import re
import shutil
import subprocess
import tempfile
from dataclasses import dataclass
from pathlib import Path

# `kicad-cli` can be slow on a large board; generous but not unbounded.
_TIMEOUT_SECONDS = 300


class KicadCliError(RuntimeError):
    """kicad-cli is missing, fails, or emits something unreadable."""


def normalize_rotation_deg(deg: float) -> float:
    """Normalize a rotation to the half-open range (-180, +180].

    The range is closed under negation except at 180, so an angle normalized here
    cannot drift as a body is mirrored and normalized again.
    """
    d = math.fmod(float(deg), 360.0)
    if d <= -180.0:
        d += 360.0
    elif d > 180.0:
        d -= 360.0
    # fmod preserves the sign of zero; -0.0 would serialize as "-0.0".
    return round(d + 0.0, 3)


@dataclass(frozen=True)
class Footprint:
    """One placed footprint, as `kicad-cli pcb export pos` reports it.

    `package` is the footprint library identity, for example
    `Kailh_socket_PG1350_optional`. Classification keys on it and not on `ref`,
    because reference designators are a per-designer convention.
    """

    ref: str
    value: str
    package: str
    x: float
    y: float
    rotation_deg: float
    side: str  # "top" or "bottom"


@dataclass(frozen=True)
class DrillHole:
    """One drilled hole or routed slot, from the Excellon export.

    `plated` tells PTH from NPTH. Mounting holes appear as either, depending on the
    board, so both are kept.
    """

    x: float
    y: float
    diameter_mm: float
    plated: bool
    is_slot: bool = False


def require_kicad_cli() -> None:
    """Raise when kicad-cli is not on PATH or will not run."""
    if shutil.which("kicad-cli") is None:
        raise KicadCliError("kicad-cli was not found on PATH.")
    try:
        subprocess.run(
            ["kicad-cli", "version"],
            capture_output=True,
            text=True,
            timeout=_TIMEOUT_SECONDS,
            check=True,
        )
    except (subprocess.SubprocessError, OSError) as exc:
        raise KicadCliError(f"kicad-cli is present but would not run: {exc}") from exc


def run_kicad_cli(args: list[str], pcb_path: Path, what: str) -> None:
    """Run one kicad-cli command, raising an error that names the board and the export."""
    try:
        result = subprocess.run(
            args, capture_output=True, text=True, timeout=_TIMEOUT_SECONDS
        )
    except subprocess.TimeoutExpired as exc:
        raise KicadCliError(
            f"kicad-cli timed out after {_TIMEOUT_SECONDS}s exporting {what} "
            f"from {pcb_path}"
        ) from exc
    except OSError as exc:
        raise KicadCliError(
            f"kicad-cli could not be run for {what} on {pcb_path}: {exc}"
        ) from exc
    if result.returncode != 0:
        raise KicadCliError(
            f"kicad-cli failed exporting {what} from {pcb_path} "
            f"(exit {result.returncode}): {result.stderr.strip() or '(no stderr)'}"
        )


def export_footprints(pcb_path: Path) -> list[Footprint]:
    """Every placed footprint with its position and normalized rotation.

    `pcb export pos` reports both board sides. A footprint marked "exclude from
    position files" is placed on the board but absent here, which is why switch
    counts are checked against the drill pattern and not trusted from this export
    alone.
    """
    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp) / "pos.csv"
        run_kicad_cli(
            [
                "kicad-cli", "pcb", "export", "pos",
                "--format", "csv",
                "--units", "mm",
                "--side", "both",
                "--output", str(out),
                str(pcb_path),
            ],
            pcb_path,
            "footprint positions",
        )
        with out.open(encoding="utf-8") as handle:
            rows = list(csv.DictReader(handle))

    try:
        return [
            Footprint(
                ref=row["Ref"],
                value=row["Val"],
                package=row["Package"],
                x=float(row["PosX"]),
                y=float(row["PosY"]),
                rotation_deg=normalize_rotation_deg(row["Rot"]),
                side=row["Side"],
            )
            for row in rows
        ]
    except (KeyError, TypeError, ValueError) as exc:
        raise KicadCliError(
            f"Unreadable position export for {pcb_path}: {exc!r}"
        ) from exc


# Excellon tool definition, e.g. "T1C0.100" or "T3C1.700F0S0".
_TOOL_RE = re.compile(r"^T(\d+)C([\d.]+)")
# Tool selection in the body, e.g. "T1".
_SELECT_RE = re.compile(r"^T(\d+)$")
# A drilled point, optionally a routed slot: "X1.0Y-2.0" or "X1.0Y-2.0G85X3.0Y-2.0".
_COORD_RE = re.compile(
    r"^X(?P<x>-?[\d.]+)Y(?P<y>-?[\d.]+)"
    r"(?:G85X(?P<x2>-?[\d.]+)Y(?P<y2>-?[\d.]+))?$"
)


def _parse_excellon(path: Path, plated: bool, pcb_path: Path) -> list[DrillHole]:
    """Parse one Excellon file written by kicad-cli with metric decimal output."""
    tools: dict[str, float] = {}
    holes: list[DrillHole] = []
    current: float | None = None
    in_body = False

    for lineno, raw in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        line = raw.strip()
        if not line or line.startswith(";"):
            continue
        if line == "%":
            in_body = True
            continue

        if not in_body:
            match = _TOOL_RE.match(line)
            if match:
                tools[match.group(1)] = float(match.group(2))
            continue

        match = _SELECT_RE.match(line)
        if match:
            if match.group(1) not in tools:
                raise KicadCliError(
                    f"Drill file for {pcb_path} selects undefined tool "
                    f"T{match.group(1)} at {path.name}:{lineno}"
                )
            current = tools[match.group(1)]
            continue

        match = _COORD_RE.match(line)
        if match:
            if current is None:
                raise KicadCliError(
                    f"Drill file for {pcb_path} gives a coordinate before selecting "
                    f"a tool, at {path.name}:{lineno}: {line!r}"
                )
            x, y = float(match.group("x")), float(match.group("y"))
            if match.group("x2") is not None:
                x2, y2 = float(match.group("x2")), float(match.group("y2"))
                holes.append(
                    DrillHole(
                        x=(x + x2) / 2.0, y=(y + y2) / 2.0,
                        diameter_mm=current, plated=plated, is_slot=True,
                    )
                )
            else:
                holes.append(DrillHole(x=x, y=y, diameter_mm=current, plated=plated))
    return holes


def export_drill_holes(pcb_path: Path) -> list[DrillHole]:
    """Every drilled hole and routed slot, with diameter and plating.

    PTH and NPTH are exported separately so plating is known and not inferred. The
    coordinates share the frame of `export_footprints`.
    """
    with tempfile.TemporaryDirectory() as tmp:
        out_dir = Path(tmp)
        run_kicad_cli(
            [
                "kicad-cli", "pcb", "export", "drill",
                "--format", "excellon",
                "--drill-origin", "absolute",
                "--excellon-units", "mm",
                "--excellon-zeros-format", "decimal",
                "--excellon-separate-th",
                "--output", str(out_dir) + "/",
                str(pcb_path),
            ],
            pcb_path,
            "drill holes",
        )
        holes: list[DrillHole] = []
        for drl in sorted(out_dir.glob("*.drl")):
            name = drl.name.upper()
            if name.endswith("-NPTH.DRL"):
                plated = False
            elif name.endswith("-PTH.DRL"):
                plated = True
            else:
                raise KicadCliError(
                    f"Unexpected drill file name for {pcb_path}: {drl.name}. "
                    f"Expected a -PTH.drl / -NPTH.drl pair."
                )
            holes.extend(_parse_excellon(drl, plated, pcb_path))
    # A footprint that draws one hole on both faces drills it twice at one place: one hole.
    return list(dict.fromkeys(holes))
