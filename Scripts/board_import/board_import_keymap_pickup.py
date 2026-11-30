"""Picks up a board's QMK files from its sources folder when its `info.md` names none.

A board's folder in the sources store holds a `qmk-reference`: the keyboard's folder as
QMK has it, with every variant the keyboard has (a revision, a controller) and their
default keymaps. Which variant is this board is not written anywhere, so each is tried:
the default keymaps are read against every keyboard definition that could give their
key order, and the one that fits the board best is kept. A tie is said, never hidden.

With `stage`, the definition and the keymap that were kept are placed in the board's own
folder (`qmk/`) and named in its `info.md`, so the next run reads them as declared.
"""

from __future__ import annotations

import shutil
import sys
from datetime import date
from pathlib import Path
from typing import Any, Optional

from Scripts.board_import.board_import_declaration_provenance import BoardDeclaration
from Scripts.board_import.board_import_keymap import (
    is_qmk_json_keymap, load_json_lenient, read_keymap_source, read_qmk_keymap_scored,
)

REFERENCE_DIR = "qmk-reference"
_DEFINITION_NAMES = ("keyboard.json", "info.json")


def _default_keymaps(reference: Path) -> list[Path]:
    found = [
        path for path in sorted(reference.rglob("keymap.*"))
        if path.parent.name == "default" and path.parent.parent.name == "keymaps"
        and (path.suffix.lower() == ".c" or is_qmk_json_keymap(path))
    ]
    return found


def _definitions(reference: Path) -> list[Path]:
    """Every keyboard definition under the reference that gives a key order."""
    found: list[Path] = []
    for name in _DEFINITION_NAMES:
        for path in sorted(reference.rglob(name)):
            try:
                content = load_json_lenient(path)
            except (ValueError, OSError):
                continue
            if isinstance(content, dict) and content.get("layouts"):
                found.append(path)
    return found


def _belong(keymap: Path, definition: Path) -> bool:
    """Whether a definition is of the keyboard a keymap is written for: it lies above the
    keymap's `keymaps` folder, beside it, or in a variant's folder below it."""
    keyboard = keymap.parents[2]
    return definition.parent == keyboard or keyboard in definition.parents \
        or definition.parent in keyboard.parents


def _named_for(definition: Path, reference: Path, hints: list[str]) -> bool:
    """Whether a folder on the way to a definition is named in one of the hints: a board
    whose PCB file is `redox_rev1` is the `rev1` variant."""
    folders = definition.relative_to(reference).parent.parts[1:]
    return any(folder.lower() in hint.lower() for folder in folders for hint in hints)


def _best(reference: Path, switches: list[dict[str, Any]], hints: list[str]):
    """The keymap and definition that fit the board best, with the keymap block read from
    them, and the others that fit as well; None when none fits. Among those that fit
    alike, one whose variant the board's own file names is taken first."""
    fits = []
    for keymap in _default_keymaps(reference):
        for definition in _definitions(reference):
            if not _belong(keymap, definition):
                continue
            scored = read_qmk_keymap_scored(keymap, switches, definition, lambda _: None)
            if scored is not None:
                fits.append((scored[0], keymap, definition, scored[1]))
    if not fits:
        return None
    top = max(fit[0] for fit in fits)
    best = sorted((fit for fit in fits if fit[0] == top),
                  key=lambda fit: not _named_for(fit[2], reference, hints))
    return best[0], best[1:]


def _declare(info_path: Path, lines: list[str]) -> None:
    """Add lines to the `Source Files` list of an `info.md`."""
    text = info_path.read_text(encoding="utf-8").split("\n")
    try:
        at = next(i for i, line in enumerate(text) if line.strip().lower() == "## source files")
    except StopIteration:
        text += ["", "## Source Files"]
        at = len(text) - 1
    end = at + 1
    while end < len(text) and (text[end].startswith("- ") or text[end].startswith("  ")):
        end += 1
    info_path.write_text("\n".join(text[:end] + lines + text[end:]), encoding="utf-8")


def _stage(board_dir: Path, reference: Path, keymap: Path, definition: Path) -> Path:
    """Place the two files in the board's folder, name them in its `info.md`, and return
    the keymap's new path."""
    qmk = board_dir / "qmk"
    placed_keymap = qmk / "keymaps" / "default" / keymap.name
    placed_keymap.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(definition, qmk / "keyboard.json")
    shutil.copy2(keymap, placed_keymap)
    _declare(board_dir / "info.md", [
        f"- **Keymap Source:** `{placed_keymap.relative_to(board_dir).as_posix()}`",
        f"- **QMK Reference:** `qmk/keyboard.json` and the keymap above, picked up by the "
        f"import on {date.today().isoformat()} from the board's sources folder",
        f"  (`{definition.relative_to(reference).as_posix()}`, "
        f"`{keymap.relative_to(reference).as_posix()}`; QMK firmware, GPL-2.0-or-later).",
    ])
    return placed_keymap


def keymap_for_board(
    board_dir: Path, declaration: Optional[BoardDeclaration], switches: list[dict[str, Any]],
    sources_dir: Optional[Path], stage: bool,
) -> Optional[dict[str, Any]]:
    """The board's `keymap` block: from the keymap its `info.md` names, or, when it names
    none and `sources_dir` holds a QMK reference, from the variant there that fits it.
    A board with no declaration (`None`, one made in the app) names no keymap.

    `stage` places the files picked up in the board's folder and declares them; without
    it they are read where they lie and the board's folder is not touched.
    """
    if declaration is not None and declaration.keymap_source:
        return read_keymap_source(board_dir, declaration, switches)
    if sources_dir is None:
        if declaration is None:
            return None
        return read_keymap_source(board_dir, declaration, switches)
    reference = sources_dir / REFERENCE_DIR
    if not reference.is_dir():
        print(f"  [warn] no {REFERENCE_DIR} in {sources_dir}; keymap block omitted.",
              file=sys.stderr)
        return None
    hints = [board_dir.name] + [path.stem for path in board_dir.glob("*.kicad_pcb")]
    found = _best(reference, switches, hints)
    if found is None:
        print(f"  [warn] no QMK variant in {reference} fits this board; keymap block "
              f"omitted rather than guessed.", file=sys.stderr)
        return None
    (score, keymap, definition, block), ties = found
    print(
        f"  QMK picked up: {definition.relative_to(reference)} with "
        f"{keymap.relative_to(reference)} (key order {score[0]:.2f}, matrix {score[1]:.2f})",
        file=sys.stderr,
    )
    for _, other_keymap, other_definition, _ in ties:
        print(
            f"  [warn] fits as well, not taken: {other_definition.relative_to(reference)} "
            f"with {other_keymap.relative_to(reference)}", file=sys.stderr,
        )
    if stage:
        _stage(board_dir, reference, keymap, definition)
    return block
