/**
 * commentCheck.run.mjs -- `npm run comments:check -- <file or folder> ...`: the comments that break the comment
 * standard (QUEST_MANUAL Section 7): a comment says what the code does and why, as it stands, with no history.
 *
 * Reads the comments of each TypeScript, JavaScript and Python file named (a folder is walked) and lists every
 * line that carries a mark of history. Two kinds of mark: IDS (a quest, phase, task or bug id, a date, a person's
 * name), which are never right in a comment, and WORDING (the phrases in `WORDING` below), which usually tells
 * what the code did before and is sometimes plain description: read those before changing them.
 * Prints `file:line [kind] the comment line`, then the counts. Exits 1 when an IDS mark is found, else 0. Reads
 * only. Paths are taken from the folder the command is run in (`ui/` under npm).
 *
 * Strictly zero emojis.
 */

/* global console, process */

import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const SCRIPT_KINDS = new Set(['.ts', '.tsx', '.mts', '.js', '.jsx', '.mjs']);
const SKIP_DIRS = new Set(['node_modules', 'dist', '.git', '.venv', '__pycache__', '_temp_trash', '_temp_run', 'target']);

const IDS = [
  /\bQuest\s+\d{3,4}/i,
  /\b\d{4}(-\d)?\s+(Phase|Task)\s+\d/,
  /\b(Phase|Task|Cleanup|Wave|Batch)\s+[0-9A-Z]{1,3}\b/,
  /\bBUG-\d+/,
  /\b20\d\d-\d\d-\d\d\b/,
  /\bMage\b/,
  /\bthe Architect\b/i,
  /\bP\d-[A-Z]\b/,
];
const WORDING = [
  /\bno longer\b/i,
  /\b(previously|formerly|originally)\b/i,
  /\bused to\b/i,
  /\b(was|were|is|are|been|got) (replaced|removed|retired|renamed|rewritten|superseded|split out|moved|dropped|deleted)\b/i,
  /\b(replaces|replaced by|superseded by|rewritten for|split (out )?from|moved (here )?from|landed|retired)\b/i,
  /\b(legacy|deprecated|backward|backwards)\b/i,
];

/**
 * Every comment of a script file as `{ line, text }` rows, one per source line of the comment. The file is parsed,
 * not scanned token by token, so a template literal with `${...}` substitutions, a regular expression literal and
 * JSX text are each passed over whole. Every comment sits in the trivia before a token: each token's trivia is
 * read (the comments on the previous token's line and those after it), JSX text and the JSDoc nodes (the same
 * comments again, parsed) are not.
 */
function scriptComments(source, file) {
  const sourceFile = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, false);
  const starts = ts.computeLineStarts(source);
  const seen = new Set();
  const rows = [];
  const visit = (node) => {
    if (node.kind >= ts.SyntaxKind.FirstJSDocNode && node.kind <= ts.SyntaxKind.LastJSDocNode) return;
    const children = node.getChildren(sourceFile);
    if (children.length > 0) {
      children.forEach(visit);
      return;
    }
    if (node.kind === ts.SyntaxKind.JsxText || node.kind === ts.SyntaxKind.SyntaxList) return;
    const tokenStart = node.getStart(sourceFile);
    const ranges = [...(ts.getTrailingCommentRanges(source, node.pos) ?? []), ...(ts.getLeadingCommentRanges(source, node.pos) ?? [])];
    for (const range of ranges) {
      if (range.end > tokenStart || seen.has(range.pos)) continue;
      seen.add(range.pos);
      const first = ts.computeLineAndCharacterOfPosition(starts, range.pos).line;
      source.slice(range.pos, range.end).split('\n').forEach((text, offset) => rows.push({ line: first + offset + 1, text }));
    }
  };
  visit(sourceFile);
  return rows;
}

/** Every `#` comment and docstring line of a Python file. A `#` inside a string on a code line is read as one. */
function pythonComments(source) {
  const rows = [];
  let inDoc = null;
  source.split('\n').forEach((text, index) => {
    const quote = /("""|''')/.exec(text)?.[1];
    if (inDoc) {
      rows.push({ line: index + 1, text });
      if (text.includes(inDoc)) inDoc = null;
    } else if (quote && /^\s*[rRbBuU]?("""|''')/.test(text)) {
      rows.push({ line: index + 1, text });
      if (text.indexOf(quote, text.indexOf(quote) + 3) < 0) inDoc = quote;
    } else if (/(^|\s)#/.test(text)) {
      rows.push({ line: index + 1, text: text.slice(text.search(/(^|\s)#/)) });
    }
  });
  return rows;
}

/** The files under `target` this check reads. */
function filesOf(target) {
  const stat = fs.statSync(target);
  if (stat.isFile()) return [target];
  return fs.readdirSync(target, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) return SKIP_DIRS.has(entry.name) ? [] : filesOf(path.join(target, entry.name));
    const kind = path.extname(entry.name);
    return SCRIPT_KINDS.has(kind) || kind === '.py' ? [path.join(target, entry.name)] : [];
  });
}

const targets = process.argv.slice(2);
if (targets.length === 0) {
  console.log('usage: npm run comments:check -- <file or folder> ...');
  process.exit(2);
}

let ids = 0;
let wording = 0;
let filesWithMarks = 0;
const files = targets.flatMap(filesOf);
for (const file of files) {
  const source = fs.readFileSync(file, 'utf8');
  const kind = path.extname(file);
  const comments = kind === '.py' ? pythonComments(source) : scriptComments(source, file);
  let marked = false;
  for (const { line, text } of comments) {
    const mark = IDS.some((re) => re.test(text)) ? 'ids' : WORDING.some((re) => re.test(text)) ? 'wording' : null;
    if (!mark) continue;
    if (mark === 'ids') ids += 1; else wording += 1;
    marked = true;
    console.log(`${file}:${line} [${mark}] ${text.trim().slice(0, 150)}`);
  }
  if (marked) filesWithMarks += 1;
}
console.log(`\n${files.length} files read, ${filesWithMarks} with marks: ${ids} ids, ${wording} wording.`);
process.exit(ids > 0 ? 1 : 0);
