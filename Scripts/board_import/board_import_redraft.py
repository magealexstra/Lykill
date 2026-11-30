"""Redrafts a PCB board's file: the import run again over a board file that holds work.

A board file is the record of what was selected, added, confirmed and mapped for a board.
A redraft refreshes what comes from the PCB and carries everything else across:

- The user's blocks are kept as they are: the finger assignment, the welled layout, the
  pose defaults, the flat-only mark, the marks named or set aside and the
  marks made from pads and holes, each whole. The names given pads (`padNames`) are kept for
  the pads the re-imported njosn still has, and each name whose pad is gone is printed and
  dropped: the file records no drop. The parts list is the import's: a stock board
  file holds nothing made by hand, except the parts the user stood on a mark of their own
  (a part whose `footprint` is the id of a mark in `userMarks`), which are kept with the mark.
- A list of controllers, parts or used holes the user has confirmed or changed any record
  of is kept whole; an untouched list is the import's again.
- Every switch keeps its id. A switch whose place the PCB puts elsewhere stops the
  redraft; a switch the PCB does not have is the user's and is kept, unless it stands on a
  footprint the njosn concludes is an alternate key position; the part and the socket
  chosen for a key are kept.
- Any other block of the file the import does not write is kept. The keymap is the
  import's when it reads one, the file's own otherwise.
"""

from __future__ import annotations

from typing import Any

from Scripts.board_import.board_import_kicad_njosn import ALTERNATE_WHY

# The blocks that are the user's work wherever the file carries them.
_OURS = (
    "assignment", "welled", "poseDefaults", "flatOnly", "marks", "userMarks",
)
# A pad's id is its footprint's id and its place in the footprint's list of pads, from 1.
_PAD_ID_SEPARATOR = ".p"
# What a user chooses for one key.
_KEY_CHOICES = ("part", "socket")
_PLACE_TOL = 0.001


class RedraftError(RuntimeError):
    """The board file and the PCB disagree where a redraft must not choose."""


def _touched(records: list[dict[str, Any]]) -> bool:
    """Whether the user has confirmed or changed any record of a list."""
    return any(r.get("confirmed") is True or r.get("decidedBy") == "user" for r in records)


def _moved(old: dict[str, Any], new: dict[str, Any]) -> bool:
    return (
        old.get("side") != new.get("side")
        or abs(float(old["x"]) - float(new["x"])) > _PLACE_TOL
        or abs(float(old["y"]) - float(new["y"])) > _PLACE_TOL
        or abs(float(old["rotationDeg"]) - float(new["rotationDeg"])) > _PLACE_TOL
    )


def alternate_footprint_ids(njosn: dict[str, Any]) -> set[str]:
    """The njosn ids of the key footprints the import concluded are alternate positions."""
    return {
        footprint_id for footprint_id, entry in njosn["concluded"]["footprints"].items()
        if entry["category"] == "key" and entry["why"].startswith(ALTERNATE_WHY)
    }


def _switches(
    existing: list[dict[str, Any]], fresh: list[dict[str, Any]], alternates: set[str],
    notes: list[str],
) -> list[dict[str, Any]]:
    old_by_id = {s["id"]: s for s in existing}
    moved = [s["id"] for s in fresh if s["id"] in old_by_id and _moved(old_by_id[s["id"]], s)]
    if moved:
        raise RedraftError(
            f"{len(moved)} switch ids would move ({', '.join(moved[:6])}): the board file "
            f"and the PCB put them in different places. Nothing was written."
        )
    merged = []
    for switch in fresh:
        old = old_by_id.get(switch["id"], {})
        merged.append({**switch, **{k: old[k] for k in _KEY_CHOICES if k in old}})
    fresh_ids = {s["id"] for s in fresh}
    dropped = [s for s in existing if s.get("njosn") in alternates and s["id"] not in fresh_ids]
    if dropped:
        notes.append(f"dropped {len(dropped)} switches on alternate positions "
                     f"({', '.join(s['id'] for s in dropped[:6])})")
    added = [s for s in existing if s["id"] not in fresh_ids and s not in dropped]
    if added:
        notes.append(f"kept {len(added)} switches the PCB does not have "
                     f"({', '.join(s['id'] for s in added[:6])})")
    new_ids = fresh_ids - set(old_by_id)
    if new_ids:
        notes.append(f"{len(new_ids)} switches are new from the PCB")
    return merged + added


def _pad_exists(njosn: dict[str, Any], pad_id: str) -> bool:
    """Whether the njosn has the pad `pad_id` (`<footprint>.p<n>`: the footprint's n-th pad)."""
    footprint, separator, place = pad_id.rpartition(_PAD_ID_SEPARATOR)
    if not separator or not place.isdigit():
        return False
    return 1 <= int(place) <= len(njosn["pads"].get(footprint, []))


def _pad_names(
    existing: list[dict[str, Any]], njosn: dict[str, Any], notes: list[str]
) -> list[dict[str, Any]]:
    """The named pads whose pads the re-imported njosn still has. Each dropped name is a line
    of `notes`, printed to the terminal; nothing of it is written to the file."""
    kept = []
    for record in existing:
        if _pad_exists(njosn, record["padId"]):
            kept.append(record)
        else:
            notes.append(
                f"dropped the name {record['name']!r} of pad {record['padId']} "
                f"({record['side']} half): the re-imported PCB has no such pad"
            )
    return kept


def _parts_on_user_marks(existing: dict[str, Any]) -> list[dict[str, Any]]:
    """The parts of the file that stand on a mark the user made: their `footprint` is the id
    of a record of `userMarks`. The import writes no mark of that kind, so no such part is
    the import's."""
    made = {mark["id"] for mark in existing.get("userMarks", [])}
    return [p for p in existing.get("parts", []) if p.get("footprint") in made]


def redraft(
    existing: dict[str, Any], fresh: dict[str, Any], njosn: dict[str, Any]
) -> tuple[dict[str, Any], list[str]]:
    """The board file to write, and one line for each thing carried across. `njosn` is the
    one written with `fresh`.

    Raises `RedraftError` when a switch id would move, or the id of a part on a user's mark is
    one the import writes for a part of its own.
    """
    notes: list[str] = []
    board = dict(fresh)
    board["switches"] = _switches(
        existing.get("switches", []), fresh["switches"], alternate_footprint_ids(njosn), notes
    )

    for key in _OURS:
        if key in existing:
            board[key] = existing[key]
            notes.append(f"kept {key}")

    if "padNames" in existing:
        names = _pad_names(existing["padNames"], njosn, notes)
        if names:
            board["padNames"] = names
            notes.append(f"kept {len(names)} pad names")

    on_marks = _parts_on_user_marks(existing)
    if on_marks and "parts" in board:
        taken = {p["id"] for p in board["parts"]}
        clash = [p["id"] for p in on_marks if p["id"] in taken]
        if clash:
            raise RedraftError(
                f"the import writes a part with the id of {len(clash)} parts the user stood on "
                f"their own marks ({', '.join(clash[:6])}). Nothing was written."
            )
        board["parts"] = [*board["parts"], *on_marks]
        notes.append(f"kept {len(on_marks)} parts on the user's marks")

    old_geometry = existing.get("geometry", {})
    geometry = dict(fresh["geometry"])
    for key in ("mcus", "mountingHoles"):
        if _touched(old_geometry.get(key, [])):
            geometry[key] = old_geometry[key]
            notes.append(f"kept geometry.{key}: the user has confirmed or changed it")
    board["geometry"] = geometry
    if _touched(existing.get("peripherals", [])):
        board["peripherals"] = existing["peripherals"]
        notes.append("kept peripherals: the user has confirmed or changed them")

    for key, value in existing.items():
        if key not in board and key != "padNames":
            board[key] = value
            notes.append(f"kept {key}: the import wrote none")
    return board, notes
