"""Reads a QMK keymap, `keymap.c` or `keymap.json`, into the `keymap` block of a board file.

The importers pass in their resolved switch list. The reader takes its position order
from the `keyboard.json` (or `info.json`) that sits above the keymap, and returns just
the `keymap` block, or None when the source cannot be read. No binding is ever
fabricated: an absent keymap is preferred to a guessed one.
"""

from __future__ import annotations

import json
import math
import re
import sys
from pathlib import Path
from typing import Any, Callable, Optional

from scipy.optimize import linear_sum_assignment

from Scripts.board_import.board_import_declaration_provenance import BoardDeclaration

# Two keys are level on an axis when they differ by less than this share of the half's extent.
_LEVEL = 0.04
# A match by position stands when this share of the key pairs keep their order.
_ORDER_BAR = 0.9


def load_json_lenient(path: Path) -> Any:
    """QMK's own json.json tolerates trailing commas; Python's json module
    doesn't. Strip them before parsing rather than rejecting real QMK files
    that are perfectly valid to QMK's own tooling."""
    raw = path.read_text(encoding="utf-8", errors="ignore")
    raw = re.sub(r",(\s*[}\]])", r"\1", raw)
    return json.loads(raw)


def split_top_level_commas(s: str) -> list[str]:
    """Split on commas at paren-depth 0 only, so a macro call containing its
    own comma-separated arguments (`LT(1, KC_SPC)`) stays one token instead
    of being split apart."""
    parts, depth, cur = [], 0, []
    for ch in s:
        if ch == "(":
            depth += 1
            cur.append(ch)
        elif ch == ")":
            depth -= 1
            cur.append(ch)
        elif ch == "," and depth == 0:
            parts.append("".join(cur).strip())
            cur = []
        else:
            cur.append(ch)
    if cur:
        parts.append("".join(cur).strip())
    return [p for p in parts if p]


def _find_qmk_keyboard_def(keymap_c_path: Path) -> Optional[Path]:
    """QMK's own keymaps/<name>/keymap.c lives under the keyboard's own
    directory, which carries keyboard.json (or the older info.json) at some
    parent level -- walk upward the same way QMK's own build tooling does,
    rather than requiring a second declared info.md field for it."""
    for parent in keymap_c_path.parents:
        for name in ("keyboard.json", "info.json"):
            candidate = parent / name
            if candidate.is_file():
                return candidate
    return None


def _score_layout(layout_array: list[dict[str, Any]], our_rc: set[tuple[int, int]]) -> float:
    """Jaccard similarity of the two (row, col) SETS.

    Selects which `LAYOUT_*` macro describes this board. It is deliberately
    set-based and therefore **blind to any permutation within a layout** --
    a reversed column order leaves the set identical and scores 1.0. That is
    not a defect in this function, it is its scope; `_geometry_concordance`
    is what distinguishes orderings, and both are required.
    """
    qmk_rc = {tuple(e["matrix"]) for e in layout_array if "matrix" in e}
    if not qmk_rc:
        return 0.0
    inter = qmk_rc & our_rc
    union = qmk_rc | our_rc
    return len(inter) / len(union) if union else 0.0


def _geometry_concordance(
    layout_array: list[dict[str, Any]], rc_to_switch: dict[tuple[int, int], dict[str, Any]]
) -> float:
    """Fraction of same-body switch pairs whose X order matches the layout's own.

    The real check that a candidate mapping is not merely *plausible* but
    *correctly ordered*. QMK's `keyboard.json` declares an `x` per position
    alongside its `matrix` tuple, so a proposed rc -> switch mapping can be
    tested against a second, independent signal: if position P sits left of
    position Q in the source's own coordinates, the switches they map to must
    sit the same way round on that body.

    Compared pairwise within one body only -- a split board's two halves are
    recentred on their own origins, so cross-body X carries no shared meaning.
    Returns 1.0 for a perfectly ordered mapping and ~0.0 for a reversed one,
    which is exactly the discrimination `_score_layout` cannot make.
    """
    by_side: dict[Any, list[tuple[float, float]]] = {}
    for pos in layout_array:
        rc = tuple(pos.get("matrix", []))
        switch = rc_to_switch.get(rc)
        if switch is None or pos.get("x") is None or switch.get("x") is None:
            continue
        by_side.setdefault(switch.get("side"), []).append((float(pos["x"]), float(switch["x"])))

    concordant = discordant = 0
    for pairs in by_side.values():
        for i in range(len(pairs)):
            for j in range(i + 1, len(pairs)):
                d_src = pairs[i][0] - pairs[j][0]
                d_ours = pairs[i][1] - pairs[j][1]
                if d_src == 0.0 or d_ours == 0.0:
                    continue
                if (d_src > 0.0) == (d_ours > 0.0):
                    concordant += 1
                else:
                    discordant += 1
    total = concordant + discordant
    return concordant / total if total else 0.0


_MATRIX_ID_RE = re.compile(r"^[A-Z]+_M(\d+)C(\d+)$")


def _declared_matrix_rc(switch: dict[str, Any]) -> Optional[tuple[int, int]]:
    """This switch's source matrix position, read straight off its own id.

    A layout importer builds ids as `{prefix}_M{matrix_row}C{matrix_col}` from the
    source's own declared matrix, before any reorientation and never rewritten by it,
    so the id keeps the coordinate space of QMK's `keyboard.json` `matrix` field,
    while the `col` field has since been remapped to the outermost-first convention.

    Returns None for id schemes that carry no matrix (a PCB's `SW{n}` designators),
    which fall back to the candidate search.
    """
    m = _MATRIX_ID_RE.match(str(switch.get("id", "")))
    return (int(m.group(1)), int(m.group(2))) if m else None


def _col_flip_variants(switches: list[dict[str, Any]]) -> list[dict[str, bool]]:
    """Column-orientation candidates, the column-axis twin of `_row_offset_variants`.

    A body's columns are numbered so that col 0 is the outermost, which on a split
    board reverses exactly the body whose source numbering ran inward. QMK's matrix
    numbers columns in the firmware's global space, so on a reversed body a direct
    (row, col) match would mirror every binding on that half. Which body was reversed
    is a property of the source's numbering, so every combination is offered and the
    geometry score picks the real one.
    """
    sides = sorted({s["side"] for s in switches if s.get("side")})
    variants: list[dict[str, bool]] = [{}]
    for side in sides:
        variants.append({side: True})
    if len(sides) == 2:
        variants.append({sides[0]: True, sides[1]: True})
    return variants


def _max_col_by_side(switches: list[dict[str, Any]]) -> dict[Any, int]:
    out: dict[Any, int] = {}
    for s in switches:
        side = s.get("side")
        out[side] = max(out.get(side, 0), s["col"])
    return out


def _row_offset_variants(switches: list[dict[str, Any]]) -> list[dict[str, int]]:
    """Row-offset candidates for a split board.

    A split board numbers rows identically on both halves (`0..N-1` on each side,
    told apart by the `side` field), but QMK's firmware matrix numbers both halves'
    rows in one global range (`0..2N-1`). Which side gets the `+N` offset is the
    firmware author's choice, so every direction is offered and the best fit wins. A
    unibody or single-side board gets one empty variant.
    """
    sides = sorted({s["side"] for s in switches if s.get("side")})
    if len(sides) < 2:
        return [{}]
    n = max(s["row"] for s in switches) + 1
    return [{}] + [{side: n} for side in sides]


def _offset_rc(
    switch: dict[str, Any],
    offsets: dict[str, int],
    flips: Optional[dict[str, bool]] = None,
    max_col: Optional[dict[Any, int]] = None,
) -> tuple[int, int]:
    """This switch's (row, col) in the source's own matrix space.

    Undoes the per-side row offset a split firmware numbers globally and the per-side
    column reversal that makes col 0 the outermost column of a body.
    """
    side = switch.get("side")
    col = switch["col"]
    if flips and max_col and flips.get(side):
        col = max_col[side] - col
    return (switch["row"] + offsets.get(side, 0), col)


def _iter_layer_calls(text: str, macro_name: str) -> list[tuple[str, list[str]]]:
    """Find every `[<label>] = <macro_name>(...)` call in file order.

    Each is returned as its label and its flat, paren-aware, top-level-comma-split
    argument list. The label is read as literal text, not as a number: QMK keymaps
    commonly index layers by a named enum constant such as `_BASE`, which is as much a
    layer identity as a number and is kept as the layer's name.
    """
    # A keymap draws its rows in comments between the keys; a comment is no key.
    text = re.sub(r"/\*.*?\*/", " ", text, flags=re.DOTALL)
    text = re.sub(r"//[^\n]*", " ", text)
    results: list[tuple[str, list[str]]] = []
    call_re = re.compile(r"\[\s*(\w+)\s*\]\s*=\s*" + re.escape(macro_name) + r"\s*\(")
    for m in call_re.finditer(text):
        start = m.end()
        depth = 1
        i = start
        while i < len(text) and depth > 0:
            if text[i] == "(":
                depth += 1
            elif text[i] == ")":
                depth -= 1
            i += 1
        body = text[start:i - 1]
        results.append((m.group(1), split_top_level_commas(body)))
    return results


def unit_square(points: list[tuple[float, float]]) -> list[tuple[float, float]]:
    """The points scaled so their own extent is the unit square, whatever their pitch."""
    low_x, low_y = min(p[0] for p in points), min(p[1] for p in points)
    wide = (max(p[0] for p in points) - low_x) or 1.0
    high = (max(p[1] for p in points) - low_y) or 1.0
    return [((x - low_x) / wide, (y - low_y) / high) for x, y in points]


def layout_halves(layout_array: list[dict[str, Any]], sides: list[str]) -> list[list[int]]:
    """The layout's positions, by index, for each of the board's sides in `sides` order
    (left first). A one-body board is one group; a split one is cut at the layout's widest
    gap in x."""
    indices = list(range(len(layout_array)))
    if len(sides) < 2:
        return [indices]
    centre = [pos.get("x", 0.0) + pos.get("w", 1.0) / 2.0 for pos in layout_array]
    ordered = sorted(indices, key=lambda i: centre[i])
    cut = max(range(1, len(ordered)),
              key=lambda k: centre[ordered[k]] - centre[ordered[k - 1]])
    return [ordered[:cut], ordered[cut:]]


def _order_kept(
    drawn: list[tuple[float, float]], placed: list[tuple[float, float]], axis: int
) -> float:
    """The share of key pairs standing the same way round on one axis in the layout and
    on the board. Pairs level on that axis in either are not counted."""
    same = other = 0
    for a in range(len(drawn)):
        for b in range(a + 1, len(drawn)):
            d_drawn = drawn[a][axis] - drawn[b][axis]
            d_placed = placed[a][axis] - placed[b][axis]
            if abs(d_drawn) < _LEVEL or abs(d_placed) < _LEVEL:
                continue
            if (d_drawn > 0) == (d_placed > 0):
                same += 1
            else:
                other += 1
    return same / (same + other) if same + other else 1.0


def _match_by_position(
    layout_array: list[dict[str, Any]], switches: list[dict[str, Any]]
) -> Optional[dict[tuple[int, ...], dict[str, Any]]]:
    """Each layout position's switch, found by where the key sits and not by its matrix.

    A board whose firmware scans a matrix of its own (the nets then name no row or
    column) still draws its keys where they are. A layout's drawing is a sketch: its
    thumb keys sit under the columns, a board's reach out past them. So each half is
    compared in its own extent and its keys are paired as a whole, the pairing that
    moves them least. It stands only when the keys then keep their order, left to right
    and top to bottom, as the drawing has them; otherwise None.
    """
    if any("matrix" not in pos or "x" not in pos or "y" not in pos for pos in layout_array):
        return None
    sides = [side for side in ("left", "center", "right")
             if any(s.get("side") == side for s in switches)]
    matched: dict[tuple[int, ...], dict[str, Any]] = {}
    for side, group in zip(sides, layout_halves(layout_array, sides)):
        own = [s for s in switches if s.get("side") == side]
        # A position wider than one unit stands over more switches than one (a 2u space
        # over two 1u switches): the half may hold that many switches more than positions.
        room = sum(max(round(layout_array[i].get("w", 1.0)) - 1, 0) for i in group)
        if len(own) > len(group) + room:
            return None
        # A layout's y runs down the board; a switch's runs up it.
        drawn = unit_square([
            (layout_array[i]["x"] + layout_array[i].get("w", 1.0) / 2.0,
             -(layout_array[i]["y"] + layout_array[i].get("h", 1.0) / 2.0))
            for i in group
        ])
        placed = unit_square([(float(s["x"]), float(s["y"])) for s in own])
        cost = [[(px - dx) ** 2 + (py - dy) ** 2 for px, py in placed] for dx, dy in drawn]
        rows, cols = linear_sum_assignment(cost)
        paired = [placed[c] for c in cols]
        kept = [drawn[r] for r in rows]
        if min(_order_kept(kept, paired, 0), _order_kept(kept, paired, 1)) < _ORDER_BAR:
            return None
        for row, col in zip(rows, cols):
            matched[tuple(layout_array[group[row]]["matrix"])] = own[col]
    return _under_wide_positions(layout_array, switches, matched)


def _under_wide_positions(
    layout_array: list[dict[str, Any]], switches: list[dict[str, Any]],
    matched: dict[tuple[int, ...], dict[str, Any]],
) -> Optional[dict[tuple[int, ...], dict[str, Any]]]:
    """`matched` with every switch no position took given to the position nearest it in its
    half when that position stands within one key pitch of it (a 2u space the PCB drills as
    two 1u places: the layout draws one position, the board has two switches), keyed by
    that position's cell and its count under it, so it shares the binding. None when such
    a switch has no position that near."""
    # A switch counts as taken when a cell the layout draws holds it; one keyed by a cell
    # the layout has not got (the matrix path keeps every switch) is as free as none.
    cells = {tuple(pos["matrix"]) for pos in layout_array if "matrix" in pos}
    taken = {id(s) for key, s in matched.items() if tuple(key[:2]) in cells}
    if all(id(s) in taken for s in switches):
        return matched
    sides = [side for side in ("left", "center", "right")
             if any(s.get("side") == side for s in switches)]
    for side, group in zip(sides, layout_halves(layout_array, sides)):
        own = [s for s in switches if s.get("side") == side]
        spare = [i for i, s in enumerate(own) if id(s) not in taken]
        if not spare:
            continue
        centres = [
            (layout_array[i]["x"] + layout_array[i].get("w", 1.0) / 2.0,
             -(layout_array[i]["y"] + layout_array[i].get("h", 1.0) / 2.0))
            for i in group
        ]
        drawn = unit_square(centres)
        placed = unit_square([(float(s["x"]), float(s["y"])) for s in own])
        # One key pitch, in the unit square: a unit of the drawing over its extent.
        pitch = max(1.0 / ((max(c[0] for c in centres) - min(c[0] for c in centres)) or 1.0),
                    1.0 / ((max(c[1] for c in centres) - min(c[1] for c in centres)) or 1.0))
        for col in spare:
            px, py = placed[col]
            away = [math.hypot(drawn[r][0] - px, drawn[r][1] - py) for r in range(len(group))]
            if min(away) > pitch * 1.05:
                return None
            # A wide key is drawn from its left edge and keyed by its leftmost cell: of the
            # positions as near as the nearest, the leftmost is the one it stands under.
            near = [r for r in range(len(group)) if away[r] <= min(away) + pitch * 0.05]
            nearest = min(near, key=lambda r: drawn[r][0])
            cell = tuple(layout_array[group[nearest]]["matrix"])
            under = 1 + sum(1 for key in matched if key[:2] == cell)
            matched[(*cell, under)] = own[col]
    return matched


def is_qmk_json_keymap(path: Path) -> bool:
    """Whether the file is a QMK `keymap.json`."""
    return _json_keymap(path) is not None


def _json_keymap(path: Path) -> Optional[dict[str, Any]]:
    """A QMK `keymap.json` as read, or None for a `keymap.c` or a file that is not one."""
    if path.suffix.lower() != ".json":
        return None
    try:
        content = load_json_lenient(path)
    except (json.JSONDecodeError, OSError):
        return None
    if not isinstance(content, dict) or not isinstance(content.get("layers"), list):
        return None
    return content


def _layers_of(
    path: Path, json_keymap: Optional[dict[str, Any]], names: list[str]
) -> list[tuple[str, list[str]]]:
    """Each layer's name and its keys in the layout macro's order. A `keymap.json` numbers
    its layers and names one macro for all of them; a `keymap.c` labels each, under the
    macro's own name or an alias the keyboard definition gives it (`names`)."""
    if json_keymap is not None:
        return [(str(index), [str(key) for key in layer])
                for index, layer in enumerate(json_keymap["layers"])]
    text = path.read_text(encoding="utf-8", errors="ignore")
    return [layer for name in names for layer in _iter_layer_calls(text, name)]


def keymap_layout(path: Path) -> Optional[list[dict[str, Any]]]:
    """The positions of the layout a keymap's first layer is written for: the `layout[]`
    array of that macro in the keyboard definition above the keymap. None when the keymap
    names no macro the definition has, or the definition is not there."""
    def_path = _find_qmk_keyboard_def(path)
    if def_path is None:
        return None
    try:
        layouts = load_json_lenient(def_path).get("layouts") or {}
        aliases = load_json_lenient(def_path).get("layout_aliases") or {}
    except (json.JSONDecodeError, OSError):
        return None
    json_keymap = _json_keymap(path)
    if json_keymap is not None:
        name = json_keymap.get("layout")
    else:
        text = re.sub(r"/\*.*?\*/", " ", path.read_text(encoding="utf-8", errors="ignore"),
                      flags=re.DOTALL)
        text = re.sub(r"//[^\n]*", " ", text)
        called = [m.group(1) for m in re.finditer(r"\[\s*\w+\s*\]\s*=\s*(\w+)\s*\(", text)]
        name = next((aliases.get(c, c) for c in called if aliases.get(c, c) in layouts), None)
    layout = (layouts.get(name) or {}).get("layout")
    return layout if layout else None


def _say(message: str) -> None:
    print(message, file=sys.stderr)


def read_qmk_keymap(
    path: Path, all_switches: list[dict[str, Any]], def_path: Optional[Path] = None,
) -> Optional[dict[str, Any]]:
    """Read a QMK `keymap.c` or `keymap.json` into the `keymap` block, saying why when it
    cannot. `def_path` names the keyboard definition to read the position order from; by
    default it is the one above the keymap."""
    scored = read_qmk_keymap_scored(path, all_switches, def_path, _say)
    return scored[1] if scored else None


def read_qmk_keymap_scored(
    path: Path, all_switches: list[dict[str, Any]], def_path: Optional[Path],
    warn: Callable[[str], None],
) -> Optional[tuple[tuple[float, float], dict[str, Any]]]:
    """The `keymap` block of a QMK keymap and how well it fits the board (key order kept,
    then matrix overlap), or None with the reason given to `warn`.

    Position order comes from a keyboard.json above the keymap: its
    `layouts.<NAME>.layout[]` array. A `keymap.json` names the layout it is written for,
    and only that one is tried.

    The best (layout, row-offset, column-orientation) combination is selected on two
    scores, because neither alone is enough:

    - The Jaccard similarity of the (row, col) sets picks which `LAYOUT_*` macro this
      board is. It is set-based, so it cannot see orderings.
    - The X-order concordance against the layout's own declared positions picks which
      orientation of that macro is real. A reversed column order scores a perfect
      Jaccard of 1.00 and would mirror every binding on that half.

    If nothing clears both bars, nothing is returned rather than a guess.
    """
    def_path = def_path or _find_qmk_keyboard_def(path)
    if def_path is None:
        warn(f"  [warn] Keymap Source {path} is a QMK keymap but no sibling "
             f"keyboard.json/info.json found to supply position order; keymap block omitted.")
        return None
    try:
        content = load_json_lenient(def_path)
    except (json.JSONDecodeError, OSError) as exc:
        warn(f"  [warn] {def_path} unreadable ({exc}); keymap block omitted.")
        return None

    resolvable = [s for s in all_switches if s.get("row") is not None and s.get("col") is not None]

    layouts = content.get("layouts") or {}
    json_keymap = _json_keymap(path)
    if json_keymap is not None and json_keymap.get("layout") in layouts:
        layouts = {json_keymap["layout"]: layouts[json_keymap["layout"]]}
    # A macro's names: its own and every alias the keyboard definition gives it.
    aliases = content.get("layout_aliases") or {}
    names_of = {
        name: [name] + [alias for alias, target in aliases.items() if target == name]
        for name in layouts
    }
    if json_keymap is None:
        # A keymap.c writes its layers in one macro or another: only a macro it uses can
        # bind anything, so only those are tried.
        text = path.read_text(encoding="utf-8", errors="ignore")
        used = {
            name: layout for name, layout in layouts.items()
            if any(_iter_layer_calls(text, called) for called in names_of[name])
        }
        layouts = used or layouts
    max_col = _max_col_by_side(resolvable)

    # Candidate rc-mappings, most authoritative first. When every switch id carries
    # the source's own matrix position, that is the answer: no offsets, no flips,
    # nothing inferred. Everything else is the search.
    candidates: list[dict[tuple[int, int], dict[str, Any]]] = []
    declared: dict[tuple[int, int], dict[str, Any]] = {}
    for s in resolvable:
        rc = _declared_matrix_rc(s)
        if rc is None:
            declared: dict[tuple[int, int], dict[str, Any]] = {}
            break
        declared[rc] = s
    if declared:
        candidates.append(declared)
    for offsets in _row_offset_variants(resolvable):
        for flips in _col_flip_variants(resolvable):
            candidates.append({_offset_rc(s, offsets, flips, max_col): s for s in resolvable})

    best = None       # ((geometry, jaccard), macro_name, arr, rc_to_switch)
    best_jaccard = 0.0
    for macro_name, layout_def in layouts.items():
        arr = layout_def.get("layout") or []
        if not arr:
            continue
        scored_here = []
        for rc_to_switch in candidates:
            jaccard = _score_layout(arr, set(rc_to_switch))
            best_jaccard = max(best_jaccard, jaccard)
            if jaccard >= 0.9:
                scored_here.append((jaccard, rc_to_switch))
        if not scored_here:
            # The board's own matrix is not the firmware's: where the keys sit decides. The
            # fit is the board's switches paired over all of them; a layout may hold
            # positions the board has no switch for.
            by_position = _match_by_position(arr, resolvable)
            if by_position:
                jaccard = len(by_position) / len(resolvable) if resolvable else 0.0
                best_jaccard = max(best_jaccard, jaccard)
                if jaccard >= 0.9:
                    scored_here.append((jaccard, by_position))
        for jaccard, rc_to_switch in scored_here:
            key = (_geometry_concordance(arr, rc_to_switch), jaccard)
            if best is None or key > best[0]:
                best = (key, macro_name, arr, rc_to_switch)

    if best is None:
        got = f"{best_jaccard:.2f}" if layouts else "no layouts present"
        warn(f"  [warn] {def_path} has no LAYOUT matching this board's own matrix closely enough "
             f"(best Jaccard {got}); keymap block omitted rather than guessed.")
        return None

    (geometry, jaccard), macro_name, arr, rc_to_switch = best
    if geometry < 0.9:
        warn(f"  [warn] {def_path}: best orientation of {macro_name} matches this board's matrix "
             f"(Jaccard {jaccard:.2f}) but disagrees with its own declared key positions "
             f"(X-order concordance {geometry:.2f}); keymap block omitted rather than shipped "
             f"mirrored.")
        return None

    # Every switch of a cell, the ones a wide position stands over included (a switch the
    # matrix left out stands under one when the PCB drills a 2u space as two 1u places).
    rc_to_switch = _under_wide_positions(arr, resolvable, dict(rc_to_switch)) or rc_to_switch
    ids_by_rc: dict[tuple[int, ...], list[str]] = {}
    for key, s in rc_to_switch.items():
        ids_by_rc.setdefault(tuple(key[:2]), []).append(s["id"])

    layers_out: list[dict[str, Any]] = []
    for label, tokens in _layers_of(path, json_keymap, names_of.get(macro_name, [macro_name])):
        if len(tokens) != len(arr):
            warn(f"  [warn] {path} layer [{label}] token count ({len(tokens)}) != "
                 f"{macro_name} position count ({len(arr)}); skipping this layer.")
            continue
        bindings: dict[str, str] = {}
        for pos, tok in zip(arr, tokens):
            for sw_id in ids_by_rc.get(tuple(pos.get("matrix", [])), []):
                bindings[sw_id] = tok
        layers_out.append({"name": label, "bindings": bindings})

    # A board file's keymap is one layer (the base layer, the one the keycaps print).
    if not layers_out or not layers_out[0]["bindings"]:
        warn(f"  [warn] {path} parsed as a QMK keymap but resolved no bindings on its base layer; keymap "
             f"block omitted.")
        return None

    return (geometry, jaccard), {"sourceFormat": "qmk", "layers": layers_out[:1]}


def read_keymap_source(
    board_dir: Path, declaration: BoardDeclaration, switches: list[dict[str, Any]]
) -> Optional[dict[str, Any]]:
    """Build the optional `keymap` block from the declared `Keymap Source` file.

    The block is absent, never fabricated, when no `Keymap Source` is declared or the
    file is not a QMK `keymap.c` or `keymap.json`. QMK's reader resolves position through
    the real (row, col) already on every switch.
    """
    if not declaration.keymap_source:
        return None
    path = board_dir / declaration.keymap_source
    if not path.is_file():
        print(
            f"  [warn] Keymap Source '{declaration.keymap_source}' declared but "
            f"not found at {path}; keymap block omitted.",
            file=sys.stderr,
        )
        return None
    if path.suffix.lower() == ".c" or is_qmk_json_keymap(path):
        return read_qmk_keymap(path, switches)
    print(
        f"  [warn] Keymap Source {path} is not a QMK keymap.c or keymap.json; keymap block "
        f"omitted.",
        file=sys.stderr,
    )
    return None
