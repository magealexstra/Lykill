/**
 * projectFileService.kinds -- what Load tells apart in a pick, by each file's content and never its name: a board
 * project has `formatVersion` and `state`, a craft file `kind` and `panels`, a hand profile `facts` and `preferences`.
 * A file that is none of them is refused by name and the rest of the pick still loads. The order a pick loads in (the
 * project first, then the crafts and hand profiles as picked) and the next free id a file whose id the app already has
 * takes (`astvaldr-2`) are here too. A leaf: it imports nothing.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

/** The three kinds of file Load opens. */
export type LoadedKind = 'project' | 'craft' | 'skra';

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The kind `raw` (a file's parsed JSON) is by its content, or null when it is none of the three. */
export function kindOfContent(raw: unknown): LoadedKind | null {
  if (!isRecord(raw)) return null;
  if ('formatVersion' in raw && 'state' in raw) return 'project';
  if ('kind' in raw && 'panels' in raw) return 'craft';
  if ('facts' in raw && 'preferences' in raw) return 'skra';
  return null;
}

/** One file of a pick as read: its name, and its content with its kind, or why it is refused. */
export type PickedFile =
  | { fileName: string; kind: LoadedKind; raw: unknown }
  | { fileName: string; refusal: string };

/** A file of a pick read from its text: parsed and told apart by content, or refused by name. */
export function pickedFileOf(fileName: string, text: string): PickedFile {
  let raw: unknown;
  try {
    raw = JSON.parse(text) as unknown;
  } catch (err) {
    return { fileName, refusal: `${fileName} is refused: it cannot be read as JSON (${err instanceof Error ? err.message : String(err)}).` };
  }
  const kind = kindOfContent(raw);
  if (kind === null) {
    return { fileName, refusal: `${fileName} is refused: it is not a board project, a craft file or a hand profile.` };
  }
  return { fileName, kind, raw };
}

/**
 * A pick in the order it loads: its one project first (a further project in the same pick is refused by name), then
 * the crafts and hand profiles in the order picked. The refusals keep the pick's order.
 */
export function orderedPick(files: readonly PickedFile[]): {
  project: Extract<PickedFile, { kind: LoadedKind }> | null;
  rest: Array<Extract<PickedFile, { kind: LoadedKind }>>;
  refusals: string[];
} {
  let project: Extract<PickedFile, { kind: LoadedKind }> | null = null;
  const rest: Array<Extract<PickedFile, { kind: LoadedKind }>> = [];
  const refusals: string[] = [];
  for (const file of files) {
    if ('refusal' in file) refusals.push(file.refusal);
    else if (file.kind !== 'project') rest.push(file);
    else if (project === null) project = file;
    else refusals.push(`${file.fileName} is refused: one board project loads per pick, and ${project.fileName} is this pick's.`);
  }
  return { project, rest, refusals };
}

/** `id` when the app has none of that id; else the first of `<id>-2`, `<id>-3`, ... it has none of. */
export function nextFreeId(id: string, taken: (id: string) => boolean): string {
  if (!taken(id)) return id;
  for (let n = 2; ; n += 1) {
    const next = `${id}-${n}`;
    if (!taken(next)) return next;
  }
}

/** The number `nextFreeId` gave `id` for `base` (`astvaldr-2` is 2), or null where `id` is `base` itself. */
export function besideNumberOf(base: string, id: string): number | null {
  return id === base ? null : Number(id.slice(base.length + 1));
}
