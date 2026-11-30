# morph -- ts-morph commands

One command per structural edit. Run from `ui/`. Every command loads the same project:
`ui/tsconfig.json` plus every `scripts/<name>/tsconfig.json` (`plateCheck`,
`socketMeasure`), so a rename, move or extract also updates script-only uses. Each prints what
it did and exits non-zero on any unresolved import. Never write a throwaway ts-morph script for these jobs.

| Job | Command |
| :-- | :-- |
| Rename a symbol, a type member, a local or a parameter everywhere | `npm run morph:rename -- <file-or-folder> <name> <newName> [--every] [--line <n>] [--dry]` |
| Split a file into a module directory | `npm run morph:split -- <file> --map <suffix>=<declA>,<declB> ... [--rest <suffix>] [--dry]` |
| Move or rename a file or a directory | `npm run morph:move -- <from> <to> [--dry]` |
| Move declarations to a sibling file | `npm run morph:extract -- <sourceFile> <targetFile> <name> [<name> ...] [--dry-run]` |
| List every reference to a symbol | `npm run morph:refs -- <name> [--file <declaring-file>]` |
| List a type's members nothing reads | `npm run morph:unread -- <TypeName> --file <declaring-file> [--all]` |
| Drop an `export` nothing outside its file reads | `npm run morph:unexport -- <name> --file <file> [--dry]`, or `--list <listing>` |
| Verify every import resolves | `npm run morph:check -- [--forbid <old-file>]` |

Every command takes `--root <ui-dir>` to run against another checkout (a scratch copy).

## morph.rename

```
npm run morph:rename -- src/stores/keyboardStore/keyboardStore.offPcbSwitches.ts resolveLoadedBoard resolveActiveLoadedBoard
```

Renames through the language service: only true references change, never a same-named
local function elsewhere, never comments or strings. `Container.member` renames an interface,
class, enum or type-alias member (`KeyboardState.keepOutMm`). Shorthand properties keep their
shape (`{ old }` becomes `{ newName: old }`). String-literal mentions and the comment lines that
name the symbol are listed, not changed: change them by hand (for a store field, its name in
`stores/projectStore.ts` and `stores/keyboardHistory.ts`). A renamed store field needs no migration
entry. `--dry` lists the files first.

A name that is not a top-level declaration of the file is looked for as a LOCAL: a variable, a
function, a parameter or a destructured binding, at any depth. A folder in place of the file
searches every file under it. Each declaration is its own symbol with its own references:

```
npm run morph:rename -- src/stores/keyboardStore/index.ts mutateAndCompute writeEdit --line 76
npm run morph:rename -- src/stores/keyboardStore mutateAndCompute writeEdit --every
```

One declaration found is renamed. Several found (the same parameter name in many functions) are
listed and nothing is renamed, until `--every` takes them all or `--line <n>` takes the one on that
line. A rename is REFUSED when the new name is already declared in a file it would change: a
reference could then bind to the other declaration with no type error to show it.

## morph.split

```
npm run morph:split -- src/components/viewport/adjacencySolver.ts \
  --map types=MIN_KEY_CLEARANCE_MM,CandidateAdjacency,DeleteCandidate,AdjacencySolveResult,MatrixKinematicsParams \
  --map geometry=computeMinDistanceToNodes,isValidCandidateClearance,computePinnedPosition,hasNodeInDirection,computeCentroid \
  --map matrixKinematics=DEG2RAD,evaluateMatrixKeyPosition \
  --map candidates=computeCandidateAdjacencies \
  --map actions=executeAddAction,executeDeleteAction
```

QUEST_MANUAL Section 2 convention: `adjacencySolver.ts` becomes `adjacencySolver/` with
`adjacencySolver.<suffix>.ts` submodules (`.tsx` when a submodule holds JSX) and an `index.ts`
that re-exports the original public API, so no importer changes. Declarations move byte for
byte with their JSDoc; each submodule gets exactly the imports it uses (relative paths
re-based) and sibling imports for the rest. A non-exported helper used across submodules gains
`export` but stays out of `index.ts`. Every top-level declaration must be mapped, or pass
`--rest <suffix>`. The original file is moved to `_temp_trash/morph.split/`, never deleted.
Prints line counts per file (flags any over 800), the public-API comparison (must be
`missing []; extra []`), and the import check.
Each submodule gets a two-line stub header; write its real responsibility into it afterwards.

## morph.extract

```
npm run morph:extract -- \
  src/components/viewport/sculpted/sculptedEdits/sculptedEdits.types.ts \
  src/components/viewport/sculpted/sculptedEdits/sculptedEdits.defaults.ts \
  DEFAULT_SCULPTED_FLANGE_STORE_FIELDS DEFAULT_SCULPTED_EDITS_STORE_FIELDS
```

Moves one or more named top-level declarations (const, function, type, interface, class, enum)
from the source file to a sibling file in the same directory -- new, or an existing file the
declarations are appended to. Declaration text (with its JSDoc and `export` modifier) moves byte
for byte. An import the moved declarations need moves with them; an import the source no longer
uses afterward is dropped from the source. If a moved declaration still uses a name that stays in
the source, the target gets `import { name } from './source'` (the source's declaration gains
`export` if it lacked it); if something left in the source also still needs a moved name, that is
printed as a `[WARNING]` new source<->target cycle rather than built silently. An existing target
drops every import of a name it now declares (it never imports its own declarations back).

Every importer of a moved name is re-pointed to the target: a direct `import` or `export ... from`
naming the source file has the moved names split out into a specifier for the target (same alias
style -- `@/...` stays `@/...`, relative stays relative -- merged into an existing import of the
target if there is one; an `import type` stays type-only); names that did not move keep importing
from the source unchanged. An
importer that reached a moved name through the directory's own barrel (`export * from './source'`
or a named `export { name } from './source'` in that directory's `index.ts`) is not touched -- the
barrel loses the moved name from its old line (removed entirely if that empties it) and gains
`export { name } from './target'` (`export type { name } from './target'`, on a line of its own, for a type).
Nothing is left exported from the source at the old path. A type-only name is written into an importer as
`import type { X }`, or as `type X` inside a value import of the target. A file whose first statement is
removed keeps its header comment. A
dynamic `import()` or an `import('...').T` type naming the source is not rewritten (it cannot tell
which names it wants); it is listed as a `[WARNING]` for a by-hand check. A new target's header is a
stub naming the moved declarations: write the file's real responsibility into it afterwards.

`--dry-run` prints the full plan (drops, carries, re-points, cycle warning) and writes nothing.
Refuses (exit 2) a name that is not a top-level declaration of the source file -- not found, or a
`Container.member` address, which this command does not extract. Exit 0 done, 1 unresolved imports
after save, 2 usage error / refusal.

## morph.move

```
npm run morph:move -- src/components/viewport/MatrixWiringHUD.tsx \
  src/components/viewport/KeyboardCanvas/KeyboardCanvas.wiringLegend.tsx
```

Moves a file (`SourceFile.move`) or a whole directory (`Directory.move`) and renames it in the
same step. Every importer's path is re-pointed (imports, `export ... from`, `import()`,
`import('x').T`): ts-morph re-points the relative ones, and the command sets each `@/` one to the
new path after the move (ts-morph leaves those as they were). Then the import check runs against
the old paths. `<to>` is the new path; an existing directory
(or a trailing `/`) keeps the source's name inside it. It refuses a target that exists. The symbols inside a moved file keep their names (`morph:rename` renames those). `--dry` lists
every specifier that will be rewritten and every comment or string that mentions the old file
name, which no tool rewrites: change those by hand. The old path is gone after the move (git
reads it as a rename). After a move the dev server needs a restart. Exit 0 done, 1 unresolved
imports after save, 2 usage error / refusal.

## morph.refs

```
npm run morph:refs -- keepOutSeparationMm
npm run morph:refs -- KeyboardState.thumbKeyCount --file src/types/keyboardTypes.ts
```

Read-only. Definitions, then references grouped by file with the source line, then
string-literal mentions. Replaces grep for "who uses this".

## morph.unexport

```
npm run morph:unexport -- usePartMaterial --file src/components/viewport/keyModels/keyModels.switchLoader.tsx
npm run dead > listing.txt && npm run morph:unexport -- --list listing.txt --dry
```

Removes the `export` keyword from a declaration every reference to which is in its own file, and a name from
an export list (`export { a, b } from './x'`) no file takes through that list. Each one is confirmed by the type
checker first; a refusal is printed with its reason: read in another file, no use at all (dead: without its
`export` it would stop the build), taken through an `export *`, or the last names of a list whose removal would
stop the file loading the module it re-exports from. `--list` takes lines `name | path`; the lines of
`npm run dead` are accepted as they are. Run `npm run gate` after it.

## morph.checkImports

```
npm run morph:check
npm run morph:check -- --forbid src/components/viewport/adjacencySolver.ts
```

Resolves every relative and `@/` specifier in imports, `export ... from`, `import()`,
`import('x').T` types. `--forbid` also fails anything still resolving to
a moved file. Exit 0 clean, 1 on any unresolved or forbidden specifier.

## Related (not ts-morph)

- `npm run graph -- <file-or-dir> [--depth N]` -- transitive importers (blast radius) and
  rule violations touching the file (`scripts/graph/graph.importers.mjs`).
- `npm run dead` -- knip: unused files, exports, dependencies.
- `npm run lint`, `npm run gate` (tsc, lint).
