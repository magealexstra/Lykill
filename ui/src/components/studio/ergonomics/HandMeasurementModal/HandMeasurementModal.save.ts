/**
 * The hand profile as a file: the measurement window's Save, Save Offsets to Profile's, and the Export tab's Export hand
 * profile. A profile is the name given, the facts, the person's settings as they stand in the store and the line about
 * the hand, checked whole (`validateSkra`).
 *
 * THE SAVE (`saveSkra`), in the repository version: the profile written as `assets/skra/<id>-lykill-skra.json` through
 * the dev server's writer (`vite.skraWrite`), joined to the profile list at once (`registerSkra`) and picked. In the
 * site version, which writes no file, the same Save joins the profile to the list for the session, picks it and
 * downloads it, as Export hand profile does.
 *
 * THE NAME RULE: the id is the name's slug (`data/fileIdSlug.ts`); a name with no letter or digit is refused, a preset's
 * id is refused (a preset is never written over: saving with one selected makes a personal profile), a taken id is
 * written over only when the person confirms. A personal profile in hand saves over its own file. Export hand profile
 * takes any name with a letter or a digit: it only downloads.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { SaveNameCheck, SaveNameMessages } from '@/components/common/SaveNameForm';
import { FILE_ID_PATTERN, fileIdOf } from '@/data/fileIdSlug';
import { hasSkra, loadSkra, registerSkra } from '@/data/skraLoader';
import { isSkraPresetId } from '@/data/skraLoader.presets';
import { validateSkra } from '@/data/skraLoader.validation';
import { downloadJsonFile } from '@/services/projectFileService';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { SKRA_FILE_SUFFIX, type LykillSkra, type SkraFacts, type SkraPreferences } from '@/types/lykillSkra';

export type SkraSaveOutcome = { ok: true; skraId: string } | { ok: false; reason: string };

/** What the name `name` would write (the name rule). */
export function skraNameCheck(name: string): SaveNameCheck {
  const trimmed = name.trim();
  if (trimmed === '') return { kind: 'empty' };
  const id = fileIdOf(trimmed);
  if (!FILE_ID_PATTERN.test(id)) return { kind: 'invalid' };
  if (isSkraPresetId(id)) return { kind: 'refused', id };
  return { kind: hasSkra(id) ? 'taken' : 'free', id };
}

/** What the name `name` would export as: any name with a letter or a digit gives its file. */
export function skraExportNameCheck(name: string): SaveNameCheck {
  const trimmed = name.trim();
  if (trimmed === '') return { kind: 'empty' };
  const id = fileIdOf(trimmed);
  return FILE_ID_PATTERN.test(id) ? { kind: 'free', id } : { kind: 'invalid' };
}

/** The person's settings as they stand: the preferences a saved profile holds. */
function preferencesOfStore(): SkraPreferences {
  const k = useKeyboardStore.getState();
  return {
    rowGapMm: k.rowGapMm,
    columnGapMm: k.columnGapMm,
    heightDisparityScale: k.heightDisparityScale,
    staggerDisparityScale: k.staggerDisparityScale,
    fingerArcOffsetDeg: { ...k.fingerArcOffsetDeg },
    fingerSplayDeg: { ...k.fingerSplayDeg },
    extendedSplayDeg: { ...k.extendedSplayDeg },
    tipOffsets: k.tipOffsets,
  };
}

/** The profile `name` of `facts`, the store's preferences and `description`, checked whole; throws naming the field. */
function skraOf(name: string, facts: SkraFacts, description: string | null): LykillSkra {
  const trimmed = name.trim();
  return validateSkra({ name: trimmed, description, facts, preferences: preferencesOfStore() }, `${fileIdOf(trimmed)}${SKRA_FILE_SUFFIX}`);
}

/** `skra` downloaded as `<id>-lykill-skra.json`, the file a Load reads back. */
const downloadSkra = (id: string, skra: LykillSkra): void => downloadJsonFile(skra, `${id}${SKRA_FILE_SUFFIX}`);

/** The repository version's write: `skra` posted to the dev server's writer; the id written, or why not. */
async function writeSkraFile(skra: LykillSkra, overwrite: boolean): Promise<SkraSaveOutcome> {
  try {
    const res = await fetch('/api/skra-write/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: skra.name, skra, ...(overwrite ? { overwrite: true } : {}) }),
    });
    const text = await res.text();
    let parsed: { ok?: boolean; skraId?: string; error?: string } | null = null;
    try {
      parsed = JSON.parse(text) as { ok?: boolean; skraId?: string; error?: string };
    } catch {
      parsed = null;
    }
    if (!(res.ok && parsed?.ok && parsed.skraId)) {
      return { ok: false, reason: parsed?.error ?? `The save did not reach the profile writer (the dev server answered ${res.status}); the profile was not written.` };
    }
    return { ok: true, skraId: parsed.skraId };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * The Save of `facts` and the store's preferences as the profile `name` (`overwrite` writes over a profile already
 * there; see the file's head for each version), then lists and picks it. `description` is the profile's line, kept from
 * the file it saves over.
 */
export async function saveSkra(
  name: string, facts: SkraFacts, description: string | null, overwrite: boolean,
): Promise<SkraSaveOutcome> {
  let skra: LykillSkra;
  try {
    skra = skraOf(name, facts, description);
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
  const outcome: SkraSaveOutcome = __LYKILL_SITE__ ? { ok: true, skraId: fileIdOf(skra.name) } : await writeSkraFile(skra, overwrite);
  if (!outcome.ok) return outcome;
  registerSkra(outcome.skraId, skra);
  useKeyboardStore.getState().pickSkra(outcome.skraId);
  if (__LYKILL_SITE__) downloadSkra(outcome.skraId, skra);
  return outcome;
}

/**
 * Export hand profile: the profile in hand (its facts as they stand, the store's preferences and its line) under the
 * name `name`, written into the file, downloaded as `<id>-lykill-skra.json`. Nothing is registered or written.
 */
export function exportSkra(name: string): SkraSaveOutcome {
  const { skraId, skraFacts } = useKeyboardStore.getState();
  const description = hasSkra(skraId) ? loadSkra(skraId).description : null;
  try {
    const skra = skraOf(name, skraFacts, description);
    const id = fileIdOf(skra.name);
    downloadSkra(id, skra);
    return { ok: true, skraId: id };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}

export const NAME_MESSAGES: SaveNameMessages = {
  empty: 'The profile needs a name.',
  invalid: 'The name needs at least one letter or digit.',
  refused: (id) => `${id} is a preset; save under another name.`,
  taken: (id) => `A profile ${id} already exists.`,
  free: (id) => (__LYKILL_SITE__ ? `Keeps it here and downloads ${id}-lykill-skra.json` : `Saves as ${id}-lykill-skra.json`),
};

/** Export hand profile's lines under its name field. */
export const EXPORT_NAME_MESSAGES: SaveNameMessages = {
  ...NAME_MESSAGES,
  free: (id) => `Downloads ${id}-lykill-skra.json`,
};
