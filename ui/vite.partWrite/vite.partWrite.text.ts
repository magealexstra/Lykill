/**
 * vite.partWrite -- text: a part's `dimensions.json` changed in its own text. The public API is re-exported from `index.ts`.
 *
 * A JSON round-trip would lay out every inline array (`"categories": ["microcontrollers"]`) on lines of its own, so the
 * file is read as text instead: a scanner finds the members of the objects on the path to the mount block, and
 * only the figures' values and the source line are overwritten or inserted there. Every other byte of the file is kept.
 */

import { BoardWriteError } from '../vite.boardWrite/vite.boardWrite.types';
import { SOURCE_KEY, type FitFigures } from './vite.partWrite.types';

interface Member {
  key: string;
  keyStart: number;
  valueStart: number;
  valueEnd: number;
}

interface Edit {
  at: number;
  end: number;
  insert: string;
}

const unreadable = (): BoardWriteError => new BoardWriteError('The part file is not in a shape the fit write can read; not rewriting it.', 500);

const isSpace = (c: string): boolean => c === ' ' || c === '\n' || c === '\r' || c === '\t';

function skipSpace(text: string, from: number): number {
  let i = from;
  while (i < text.length && isSpace(text[i])) i += 1;
  return i;
}

/** The index after the string that opens at `open`. */
function stringEnd(text: string, open: number): number {
  for (let i = open + 1; i < text.length; i += 1) {
    if (text[i] === '\\') i += 1;
    else if (text[i] === '"') return i + 1;
  }
  throw unreadable();
}

/** The index after the value that begins at `from`. */
function valueEndOf(text: string, from: number): number {
  const first = text[from];
  if (first === '"') return stringEnd(text, from);
  if (first === '{' || first === '[') {
    let depth = 0;
    for (let i = from; i < text.length; i += 1) {
      const c = text[i];
      if (c === '"') i = stringEnd(text, i) - 1;
      else if (c === '{' || c === '[') depth += 1;
      else if (c === '}' || c === ']') {
        depth -= 1;
        if (depth === 0) return i + 1;
      }
    }
    throw unreadable();
  }
  let i = from;
  while (i < text.length && !isSpace(text[i]) && text[i] !== ',' && text[i] !== '}' && text[i] !== ']') i += 1;
  return i;
}

/** The members of the object that opens at `open`, in the file's order. */
function membersOf(text: string, open: number): Member[] {
  if (text[open] !== '{') throw unreadable();
  const members: Member[] = [];
  let i = skipSpace(text, open + 1);
  while (text[i] !== '}') {
    if (text[i] !== '"') throw unreadable();
    const keyEnd = stringEnd(text, i);
    const key = JSON.parse(text.slice(i, keyEnd)) as string;
    const colon = skipSpace(text, keyEnd);
    if (text[colon] !== ':') throw unreadable();
    const valueStart = skipSpace(text, colon + 1);
    const valueEnd = valueEndOf(text, valueStart);
    members.push({ key, keyStart: i, valueStart, valueEnd });
    i = skipSpace(text, valueEnd);
    if (text[i] === ',') i = skipSpace(text, i + 1);
    else if (text[i] !== '}') throw unreadable();
  }
  return members;
}

/** The index of the object at `path` (keys from the file's root), or null where the path is not in the file. */
function objectAt(text: string, path: readonly string[]): number | null {
  let open = skipSpace(text, 0);
  for (const key of path) {
    const member = membersOf(text, open).find((m) => m.key === key);
    if (!member || text[member.valueStart] !== '{') return null;
    open = member.valueStart;
  }
  return open;
}

/** The leading whitespace of the line `member`'s key starts. */
function indentOf(text: string, member: Member): string {
  const lineStart = text.lastIndexOf('\n', member.keyStart) + 1;
  const lead = text.slice(lineStart, member.keyStart);
  if (!/^[ \t]*$/.test(lead)) throw unreadable();
  return lead;
}

/** A new line `"key": value` placed before `member`, or, when `member` is the last one, after it. */
function insertAfter(text: string, members: Member[], index: number, lines: string[]): Edit {
  const member = members[index];
  const next = members[index + 1];
  const indent = indentOf(text, member);
  if (next) return { at: next.keyStart, end: next.keyStart, insert: lines.map((l) => `${l},\n${indent}`).join('') };
  return { at: member.valueEnd, end: member.valueEnd, insert: lines.map((l) => `,\n${indent}${l}`).join('') };
}

/**
 * `text` with the three figures and the source line set in the object at `path` (the mount block): a figure the block
 * has is overwritten where it stands (left alone when the number is the same, so a `3.0` is kept as `3.0`); a figure it lacks is
 * inserted (`boardSeatXMm` before `boardSeatYMm`, `boardSeatZMm` and the source line after the last of the figures the
 * block has), in the indentation of its neighbours. Null where the block is not in the file or has no `boardSeatYMm`
 * to anchor the figures.
 */
export function withFitFigures(text: string, path: readonly string[], figures: FitFigures, source: string): string | null {
  const open = objectAt(text, path);
  if (open === null) return null;
  const members = membersOf(text, open);
  const indexOf = (key: string): number => members.findIndex((m) => m.key === key);
  const y = indexOf('boardSeatYMm');
  if (y === -1) return null;
  const edits: Edit[] = [];
  const set = (key: string, literal: string, same?: number): boolean => {
    const at = indexOf(key);
    if (at === -1) return false;
    const m = members[at];
    if (same === undefined || Number(text.slice(m.valueStart, m.valueEnd)) !== same) edits.push({ at: m.valueStart, end: m.valueEnd, insert: literal });
    return true;
  };
  if (!set('boardSeatXMm', String(figures.boardSeatXMm), figures.boardSeatXMm)) {
    const indent = indentOf(text, members[y]);
    edits.push({ at: members[y].keyStart, end: members[y].keyStart, insert: `"boardSeatXMm": ${figures.boardSeatXMm},\n${indent}` });
  }
  set('boardSeatYMm', String(figures.boardSeatYMm), figures.boardSeatYMm);
  const added: string[] = [];
  if (!set('boardSeatZMm', String(figures.boardSeatZMm), figures.boardSeatZMm)) added.push(`"boardSeatZMm": ${figures.boardSeatZMm}`);
  if (!set(SOURCE_KEY, JSON.stringify(source))) added.push(`${JSON.stringify(SOURCE_KEY)}: ${JSON.stringify(source)}`);
  if (added.length > 0) {
    const anchor = Math.max(y, indexOf('boardSeatZMm'));
    edits.push(insertAfter(text, members, anchor, added));
  }
  return [...edits].sort((a, b) => b.at - a.at).reduce((out, e) => out.slice(0, e.at) + e.insert + out.slice(e.end), text);
}
