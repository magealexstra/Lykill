"""A tokenizer and tree parser for the S-expressions of a `.kicad_pcb` file."""

from __future__ import annotations

from typing import Any


def tokenize_sexpr(text: str) -> list[str]:
    """Split S-expression text into parentheses, quoted strings and symbols."""
    tokens: list[str] = []
    i = 0
    n = len(text)
    while i < n:
        c = text[i]
        if c.isspace():
            i += 1
            continue
        if c in "()":
            tokens.append(c)
            i += 1
        elif c == '"':
            j = i + 1
            while j < n and text[j] != '"':
                if text[j] == "\\":
                    j += 1
                j += 1
            tokens.append(text[i + 1: j])
            i = j + 1
        else:
            j = i
            while j < n and not text[j].isspace() and text[j] not in '()"':
                j += 1
            tokens.append(text[i:j])
            i = j
    return tokens


def parse_sexpr(tokens: list[str]) -> list[Any]:
    """Build the nested list tree of a token list."""
    stack: list[list[Any]] = [[]]
    for tok in tokens:
        if tok == "(":
            new_list: list[Any] = []
            stack[-1].append(new_list)
            stack.append(new_list)
        elif tok == ")":
            if len(stack) > 1:
                stack.pop()
        else:
            stack[-1].append(tok)
    return stack[0][0] if stack[0] else []


def find_sub(tree: list[Any], tag: str) -> list[Any] | None:
    """The first child list of a node whose head is `tag`, or None."""
    for item in tree:
        if isinstance(item, list) and item and item[0] == tag:
            return item
    return None


def find_all_subs(tree: list[Any], tag: str) -> list[list[Any]]:
    """Every child list of a node whose head is `tag`."""
    return [item for item in tree if isinstance(item, list) and item and item[0] == tag]
