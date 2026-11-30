/**
 * boardBuild.checks -- the checks a save's fields pass.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { KEYCAP_PROFILE_IDS, isKeycapProfile } from '../boardLoader.validation';
import { catalogPartKindsOf } from '../partCatalog.options';
import { keyRotaryPartsOf } from '../partCatalog.keyParts';
import type { PeripheralCatalogEntry } from '../peripheralCatalog';
import { LYKILL_SWITCH_COMPATIBILITY } from '../../types/lykillBoard';
import type { PartKindOptions } from '../boardLoader.validation.parts';
import { BoardBuildError, isObject, without, type Json } from './boardBuild.types';

/** The part kinds the catalog's part folders declare, as the app's catalog lists them: what the loader's rule checks a
 * board's parts against. */
export function partKindsOf(catalog: readonly PeripheralCatalogEntry[]): PartKindOptions {
  return catalogPartKindsOf(catalog).kinds;
}

/**
 * A save's parts (`boardParts`; absent: keep the file's): the board's list; an empty list takes the file's parts out.
 * The loader's rule (`validateBoardParts`) judges the file the save writes.
 */
export function checkBoardParts(parts: unknown): Json[] | undefined {
  if (parts === undefined) return undefined;
  if (!Array.isArray(parts)) throw new BoardBuildError('The board parts must be a list.');
  return parts as Json[];
}

/** The board with its `parts` replaced (an empty list: taken out); the board itself for `undefined`. */
export function withBoardParts(board: Json, parts: Json[] | undefined): Json {
  if (parts === undefined) return board;
  return parts.length === 0 ? without(board, ['parts']) : { ...board, parts };
}

/** A save's halves for the picked encoder (absent: none sent). */
export function checkHalves(halves: unknown): 'left' | 'both' | 'right' | undefined {
  if (halves === undefined) return undefined;
  if (halves !== 'left' && halves !== 'both' && halves !== 'right') throw new BoardBuildError('The halves must be left, both or right.');
  return halves;
}

/** The rotary parts the catalog's part folders declare, by family. */
export function rotaryFamiliesOf(catalog: readonly PeripheralCatalogEntry[]): string[] {
  return Object.keys(keyRotaryPartsOf(catalog));
}

/** A save's picked encoder part (absent: none sent): a rotary part of `families`, or `none`. */
export function checkEncoderPart(part: unknown, families: readonly string[]): string | undefined {
  if (part === undefined) return undefined;
  if (part !== 'none' && !(typeof part === 'string' && families.includes(part))) throw new BoardBuildError('The encoder part must be a rotary part or none.');
  return part;
}

/**
 * The board with the picked encoder part written on the encoder records of its halves (`none` takes it off). A board
 * with no encoder records is returned as it is.
 */
export function withEncoderPart(board: Json, part: string | undefined, halves: 'left' | 'both' | 'right' | undefined): Json {
  const records = Array.isArray(board.peripherals) ? board.peripherals : undefined;
  if (!records || part === undefined || halves === undefined) return board;
  const peripherals = records.map((r) => {
    if (!isObject(r) || r.type !== 'encoder' || !(halves === 'both' || r.side === halves || r.side === 'center')) return r;
    return part === 'none' ? without(r, ['part']) : { ...r, part };
  });
  return { ...board, peripherals };
}

/**
 * A save's pose defaults (absent: keep the file's). The build holds no rule of its own for the block: the loader's
 * rule (`validateBoardPoseDefaults`) judges the file the save writes, whole, before anything is written.
 */
export function checkPoseDefaults(poseDefaults: unknown): Json | undefined {
  if (poseDefaults === undefined) return undefined;
  if (!isObject(poseDefaults)) throw new BoardBuildError('The pose defaults must be an object.');
  return poseDefaults;
}

/** The board with its `poseDefaults` block replaced (the board itself for `undefined`, or when the file's block is the same). */
export function withPoseDefaults(board: Json, poseDefaults: Json | undefined): Json {
  if (poseDefaults === undefined || JSON.stringify(board.poseDefaults) === JSON.stringify(poseDefaults)) return board;
  return { ...board, poseDefaults };
}

/**
 * A save's `case` block (absent: none sent, the file keeps its own). The loader's rule (`validateBoardCase`: every key
 * a field of the board's case, every value the kind the store holds there) judges the file the save writes.
 */
export function checkCase(caseBlock: unknown): Json | undefined {
  if (caseBlock === undefined) return undefined;
  if (!isObject(caseBlock)) throw new BoardBuildError('The case must be an object.');
  return caseBlock;
}

/** The board with its `case` block replaced (the board itself for `undefined`, or when the file's block is the same). */
export function withCase(board: Json, caseBlock: Json | undefined): Json {
  if (caseBlock === undefined || JSON.stringify(board.case) === JSON.stringify(caseBlock)) return board;
  return { ...board, case: caseBlock };
}

/**
 * A save's keymap (absent: none sent, the file keeps its own): the board's keymap as shown. The loader's rule
 * (`keymapProblem`: one layer, known fields) judges the file the save writes.
 */
export function checkKeymap(keymap: unknown): Json | undefined {
  if (keymap === undefined) return undefined;
  if (!isObject(keymap)) throw new BoardBuildError('The keymap must be an object.');
  return keymap;
}

/** The board with its `keymap` block replaced (the board itself for `undefined`, or when the file's block is the same). */
export function withKeymap(board: Json, keymap: Json | undefined): Json {
  if (keymap === undefined || JSON.stringify(board.keymap) === JSON.stringify(keymap)) return board;
  return { ...board, keymap };
}

/**
 * A save's textures (`textures`; absent: none sent, the file keeps its own block): the block of `LykillTextures`. The
 * loader's rule (`validateBoardTextures`: a key that is no piece, a value that is no texture) judges the file the save
 * writes. `{}` is the board with no block.
 */
export function checkTextures(textures: unknown): Json | undefined {
  if (textures === undefined) return undefined;
  if (!isObject(textures)) throw new BoardBuildError('The textures must be an object.');
  return textures;
}

/** The board with its `textures` block replaced (the board itself for `undefined`, or when the file's block is the same; an empty block takes it out). */
export function withTextures(board: Json, textures: Json | undefined): Json {
  if (textures === undefined) return board;
  if (Object.keys(textures).length === 0) return board.textures === undefined ? board : without(board, ['textures']);
  if (JSON.stringify(board.textures) === JSON.stringify(textures)) return board;
  return { ...board, textures };
}

/**
 * A save's accepted cautions (`acceptedCautions`; absent: none sent, the file keeps its own list): the list of
 * `LykillAcceptedCaution`. The loader's rule (`acceptedCautionsProblem`) judges the file the save writes. `[]` is the
 * board with no list.
 */
export function checkAcceptedCautions(list: unknown): Json[] | undefined {
  if (list === undefined) return undefined;
  if (!Array.isArray(list)) throw new BoardBuildError('The accepted cautions must be a list.');
  return list as Json[];
}

/** The board with its `acceptedCautions` list replaced (the board itself for `undefined`, or when the file's list is the
 * same; an empty list takes it out). */
export function withAcceptedCautionList(board: Json, list: Json[] | undefined): Json {
  if (list === undefined) return board;
  if (list.length === 0) return board.acceptedCautions === undefined ? board : without(board, ['acceptedCautions']);
  if (JSON.stringify(board.acceptedCautions) === JSON.stringify(list)) return board;
  return { ...board, acceptedCautions: list };
}

/** The hands block of an assignment. The loader's rule (`validateBoardAssignment`: left / right only, every key a switch of the board, each once) judges the file the save writes. */
export function checkHands(hands: unknown): Json {
  if (!isObject(hands)) throw new BoardBuildError('The assignment needs a hands block.');
  return hands;
}

/** The placements block of a save: absent is none; else every key a switch of the board, each with finite `x`, `y`, `rotationDeg`. */
export function checkPlacements(placements: unknown, board: Json): Json {
  if (placements === undefined) return {};
  if (!isObject(placements)) throw new BoardBuildError('The placements must be an object.');
  const switchIds = new Set((Array.isArray(board.switches) ? board.switches : []).map((sw) => (sw as Json).id));
  for (const [keyId, p] of Object.entries(placements)) {
    if (!switchIds.has(keyId)) throw new BoardBuildError(`A placement names ${keyId}, which is not a switch of the board.`);
    const ok = isObject(p) && [p.x, p.y, p.rotationDeg].every((v) => typeof v === 'number' && Number.isFinite(v));
    if (!ok) throw new BoardBuildError(`The placement of ${keyId} needs a finite x, y and rotationDeg.`);
  }
  return Object.fromEntries(Object.entries(placements).map(([keyId, p]) => {
    const { x, y, rotationDeg } = p as Json;
    return [keyId, { x, y, rotationDeg }];
  }));
}


/** `block` when it holds a field, else undefined (a block that holds nothing is no block). */
const heldOrUndefined = (block: unknown): Json | undefined => (isObject(block) && Object.keys(block).length > 0 ? block : undefined);

/**
 * A save's flat engine section (`flat`; absent: none sent, the file keeps its own block): its board height. `{}` is the
 * board with no block. The loader's rule (`flatLayoutProblem`) judges the file the save writes.
 */
export function checkFlat(flat: unknown): Json | undefined {
  if (flat === undefined) return undefined;
  if (!isObject(flat)) throw new BoardBuildError('flat must be an object.');
  return flat;
}

/** The board with its `flat` block replaced (the board itself for `undefined`, or when the file's block is the same; an empty block takes it out). */
export function withFlat(board: Json, flat: Json | undefined): Json {
  if (flat === undefined) return board;
  if (Object.keys(flat).length === 0) return board.flat === undefined ? board : without(board, ['flat']);
  if (JSON.stringify(board.flat) === JSON.stringify(flat)) return board;
  return { ...board, flat };
}

/** A save's welled layout, the board's hand-free welled data: each part undefined when the request has none. */
export interface WelledInput {
  seats?: Json;
  thumbShape?: Json;
}

const WELLED_FIELDS = ['seats', 'thumbShape'] as const;

/**
 * The `welled` block of a save (undefined: none): `seats` (absent: the first build, the seats are copied from the
 * switches written) and `thumbShape` (a block that holds nothing is none). Everything posed under a hand is in the
 * save's hand set (`handSet`), never here. The build holds no rule of its own for a block's content: the loader's rule
 * (`validateBoardWelled`) judges the file the save writes.
 */
export function checkWelled(welled: unknown): WelledInput {
  if (welled === undefined) return {};
  if (!isObject(welled)) throw new BoardBuildError('The welled block must be an object.');
  for (const field of Object.keys(welled)) {
    if (!(WELLED_FIELDS as readonly string[]).includes(field)) throw new BoardBuildError(`welled.${field} is not a field of the welled block (${WELLED_FIELDS.join(', ')}): what is posed under a hand is in ${__LYKILL_SITE__ ? 'the export\'s' : 'the save\'s'} hand set.`);
  }
  return { seats: welled.seats as Json | undefined, thumbShape: heldOrUndefined(welled.thumbShape) };
}


/** The switch a save's positions are at (undefined: keep the file's list); a non-empty list of the standards the loader holds (`LYKILL_SWITCH_COMPATIBILITY`). */
export function checkSwitchCompatibility(list: unknown): string[] | undefined {
  if (list === undefined) return undefined;
  if (!Array.isArray(list) || list.length === 0 || !list.every((e) => (LYKILL_SWITCH_COMPATIBILITY as readonly unknown[]).includes(e))) {
    throw new BoardBuildError(`switchCompatibility must be a non-empty list of ${LYKILL_SWITCH_COMPATIBILITY.join(', ')}.`);
  }
  return list as string[];
}

/**
 * The save's per-key parts (absent: none): switch id -> `{ part, socket, unitWidth?, unitHeight?, keycapProfile? }`,
 * each key a switch of the board; `part` and `socket` come together, each a non-empty string (the app
 * resolves them against the parts' list, `resolveKeyPart`), or both `null` (the key's own cleared: the board's); the cap
 * size, when given, is a positive number; the cap style one of the app's profiles (the loader's rule,
 * `isKeycapProfile`). A key names a part, a cap size, a cap style, or any of them.
 */
export function checkParts(parts: unknown, board: Json): Json {
  if (parts === undefined) return {};
  if (!isObject(parts)) throw new BoardBuildError('The parts must be an object.');
  const switchIds = new Set((Array.isArray(board.switches) ? board.switches : []).map((sw) => (sw as Json).id));
  const out: Json = {};
  for (const [keyId, p] of Object.entries(parts)) {
    if (!switchIds.has(keyId)) throw new BoardBuildError(`parts: ${keyId} is not a switch of the board.`);
    if (!isObject(p)) throw new BoardBuildError(`parts.${keyId} must be an object.`);
    const entry: Json = {};
    if (p.part === null && p.socket === null) {
      entry.part = null;
      entry.socket = null;
    } else if (p.part !== undefined || p.socket !== undefined) {
      if (typeof p.part !== 'string' || p.part === '' || typeof p.socket !== 'string' || p.socket === '') {
        throw new BoardBuildError(`parts.${keyId} must name a part and a socket, or clear both (null).`);
      }
      entry.part = p.part;
      entry.socket = p.socket;
    }
    if (p.keycapProfile !== undefined) {
      if (!isKeycapProfile(p.keycapProfile)) {
        throw new BoardBuildError(`parts.${keyId}.keycapProfile must be one of ${KEYCAP_PROFILE_IDS.join(', ')}.`);
      }
      entry.keycapProfile = p.keycapProfile;
    }
    for (const field of ['unitWidth', 'unitHeight'] as const) {
      const size = p[field];
      if (size === undefined) continue;
      if (typeof size !== 'number' || !Number.isFinite(size) || size <= 0) {
        throw new BoardBuildError(`parts.${keyId}.${field} must be a positive number.`);
      }
      entry[field] = size;
    }
    if (Object.keys(entry).length > 0) out[keyId] = entry;
  }
  return out;
}
