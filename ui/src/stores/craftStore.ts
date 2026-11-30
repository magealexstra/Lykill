/**
 * The craft store: the Craft tab's level, the open craft, its view and its stage, the panel and the parts (or the
 * Cutter's hole) the Edit menu and the edit bar act on, and the file's undo history. Its own store: opening a craft writes nothing to the keyboard
 * store but letting its selection go, so the board stands as it was and comes back when Matrix is tapped (which closes
 * the craft). While a craft is open the viewport shows the craft scene and the stages show the craft's cards.
 *
 * THE GROUP: the parts selected together on the chosen panel, the one set the highlight, the Nudge card, the gizmo,
 * Align, Change Switch, the Part Fit card and delete act on (`craftGroupIdsOf`). Its anchor is `selectedPartId` (the part
 * the set's Part frame is read from), the rest `groupPartIds` in the order they were added. A tap selects one part
 * (`choosePanel`), a plus's add holds the switches it made (`chooseParts`); a Ctrl-click adds a part or takes it out (`toggleGroupPart`), the gesture keys use, and a second part
 * sets the keyboard's Nudge Frame to Board and its Group / Solo pill to Group, as a keyboard's second member does. A group is one
 * panel's: a Ctrl-click on another panel's part starts a group there. A part seated in a corner is kept out: it slides
 * along its corner alone, so a Ctrl-click on it adds nothing and the collisions bar says why (`GROUP_FAILURES`).
 *
 * THE SCOPE: with one part selected and the edit bar's Row, Column or Layer scope on, the set is that scope's set of the
 * anchor (`craftStore.scope.ts`, read from where the switches stand), the way a keyboard's key scope holds a row; a
 * Ctrl-click group is its members alone, as on a keyboard the scope buttons do not apply to a group. `craftGroupIdsOf`
 * is that one set; `craftHeldIdsOf` is the parts the tap and Ctrl-clicks chose. The scope and the frame are the keyboard
 * store's (`scope`, `frame` below are only its values read through, kept current by one subscription).
 *
 * EVERY EDIT of the file goes through `editOpenFile` (or `editFile`): the file before it is one undo step, unless a
 * gesture runs (`beginGesture` to `endGesture`: a gizmo drag, a slider drag), which is one step whole
 * (`craftHistory.ts`). Undo and redo restore the file alone; a selected part the restored file does not hold is let go.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { create } from 'zustand';
import type * as THREE from 'three';
import type { CraftHoleShape, LykillSmid, LykillSmidKind, SmidBoxFace, SmidPanel } from '../types/lykillSmid';
import { loadCraft } from '../data/smidLoader';
import type { PartLayer } from '../data/partCatalog.categories';
import { useKeyboardStore } from './keyboardStore';
import type { SelectionScope } from '../types/keyboardTypes';
import type { CaseCollisionType, LineFix } from '../components/viewport/validation/types';
import { craftScopeIdsOf, type CraftScopeFrame } from './craftStore.scope';
import {
  EMPTY_CRAFT_HISTORY, historyAfterEdit, historyBegun, historyCommitted, historyRedone, historyUndone, type CraftHistory,
} from './craftHistory';

/** The Craft tab's drill-down: the two buttons, or the picker of one kind. */
export type CraftLevel = 'top' | LykillSmidKind;

/** A box's two views: its panels laid out as the box's net, or assembled. */
export type BoxView = 'flat' | 'assembled';

/** The craft scene's layers the HUD shows and hides, each a chip of the HUD's one set: the faceplate (a Panel, a box's
 * top), a box's four sides (the front and back with their corner blocks) and its baseplate, and the part bodies by their
 * catalog category (`partLayerOf`). */
export type CraftLayer = 'face' | 'front' | 'back' | 'left' | 'right' | 'base' | PartLayer;

/** The layer of a craft's panel `face`: the top is the faceplate, Face; a side its own. */
export const craftFaceLayerOf = (face: SmidBoxFace): CraftLayer => (face === 'top' ? 'face' : face);

/** How far a craft is built, the header's stage pills: its panels alone, or with a box's corner blocks and baseplate. */
export type CraftStage = 'plate' | 'hardware';

/**
 * The craft opened: its id, the kind it was opened as, and its file once loaded. `file` and `refusal` are both null
 * while the file loads; a refused file leaves `file` null and its line in `refusal`, for the collisions bar.
 */
export interface OpenCraft {
  id: string;
  kind: LykillSmidKind;
  file: LykillSmid | null;
  refusal: string | null;
}

/**
 * One piece the scene shows, as built: the solid the viewport draws and the export writes (the same object), with the
 * genus the printed piece stands at (the export's tripwire).
 */
export interface BuiltPanel {
  geometry: THREE.BufferGeometry;
  expectedGenus: number;
}

/** The craft's panels as last built from the open file, by face, and the stage they were built at (a carrying face has its
 * corner blocks at `hardware`); a face that could not be built is absent. */
export interface BuiltFaces {
  stage: CraftStage;
  faces: Readonly<Partial<Record<SmidBoxFace, BuiltPanel>>>;
}

interface CraftState {
  level: CraftLevel;
  open: OpenCraft | null;
  /** The panel edits act on: the top until another is chosen in the viewport. */
  chosenPanel: SmidBoxFace;
  /** The part selected on the chosen panel (its id, unique in the file), the group's anchor; null with none. */
  selectedPartId: string | null;
  /** The group's other parts on the chosen panel, in the order they were added; empty with one part selected or none. */
  groupPartIds: readonly string[];
  /** The edit bar's selection scope, the keyboard store's own value read through (never set here). */
  scope: SelectionScope;
  /** The craft frame the Nudge Frame selector names, the keyboard store's value read through (never set here). */
  frame: CraftScopeFrame;
  /** The Cutter's hole selected on the chosen panel (its id, unique in the file); null with none. A hole and a part are
   * never selected together. */
  selectedHoleId: string | null;
  /** The Create Hole card's shape and size for the next hole (session). */
  holeDraft: CraftHoleShape;
  history: CraftHistory;
  boxView: BoxView;
  /** The craft's stage, read and written by the header's Hardware pill: a box's corner blocks and baseplate exist only at
   * `hardware` (`plate` when a craft opens, as the keyboard's stages start), so the panels are worked on alone first. */
  stage: CraftStage;
  /** Whether the HUD shows each layer; the keyboard's own show and hide are not touched by a craft. */
  shown: Readonly<Record<CraftLayer, boolean>>;
  /** The panels as last built from the open file, which the export writes; null while they build. */
  builtFaces: BuiltFaces | null;
  /** The box's baseplate as last built from the open file; null for a Panel, while it builds, or when it could not be
   * built. It is built at every stage, and the export writes it at the Hardware stage. */
  builtBaseplate: BuiltPanel | null;
  /** What the craft refused or could not do, one line each under the source that reported it (the build, a part's
   * model, a save, an export, the 3D engine's load), for the collisions bar and the scene. A source with no line is absent. */
  failures: CraftFailures;
  /** The collision check as the viewport last ran it (`craftBox.clearance.ts`, published by `CraftCanvas.tsx`): every
   * line it put in the bar and the parts they name, for the dev API; null while none has run on the open file. */
  checked: CraftChecked | null;

  enterCraftLevel: (level: CraftLevel) => void;
  /** Opens craft `id` as `kind` (the picker's kind): its level, the top panel chosen, the box's net shown, then the
   * file loaded and validated. */
  openCraft: (id: string, kind: LykillSmidKind) => Promise<void>;
  closeCraft: () => void;
  setBoxView: (view: BoxView) => void;
  setStage: (stage: CraftStage) => void;
  toggleLayer: (layer: CraftLayer) => void;
  /** `face` chosen, its part `partId` selected alone (null: none); no hole selected. */
  choosePanel: (face: SmidBoxFace, partId?: string | null) => void;
  /** `face` chosen, its parts `ids` held, the first the anchor (a plus's new switches, as a keyboard's add selects
   * what it made); the Nudge Frame and the pill stay as they are; no hole selected. */
  chooseParts: (face: SmidBoxFace, ids: readonly string[]) => void;
  /** A Ctrl-click on part `partId` of panel `face` (see THE GROUP in the header): taken out of the group where it is in
   * it, else added to it; on another panel than the group's, a group of it alone there. A corner part is never added. */
  toggleGroupPart: (face: SmidBoxFace, partId: string) => void;
  /** `face` chosen, its hole `holeId` selected (null: none); no part selected. */
  chooseHole: (face: SmidBoxFace, holeId: string | null) => void;
  /** The Create Hole card's settings for the next hole. */
  setHoleDraft: (draft: Partial<CraftHoleShape>) => void;
  /** An edit: the open craft's file made `file` (the same craft), which the build follows. */
  editFile: (file: LykillSmid) => void;
  /** An edit: the open craft's file made `edit` of it, read fresh so a drag's frames never edit a stale file;
   * nothing while no file is open. */
  editOpenFile: (edit: (file: LykillSmid) => LykillSmid) => void;
  /** A gesture's edits are one undo step: begun at its first edit (a second begin is nothing), ended at its release. */
  beginGesture: () => void;
  endGesture: () => void;
  undo: () => void;
  redo: () => void;
  setBuiltFaces: (built: BuiltFaces | null) => void;
  setChecked: (checked: CraftChecked | null) => void;
  setBuiltBaseplate: (built: BuiltPanel | null) => void;
  /** `source`'s lines replaced; none clears the source. */
  setFailures: (source: string, lines: readonly CraftFailure[]) => void;
}

/**
 * One line the craft reports to the collisions bar. A line that names a part carries its id (`partId`, unique in the
 * file): the bar lists it as a collision of that part, and the scene lights the part for as long as the line stands.
 * A line with no part (a panel not built, a refused save or export, the file's refusal) is a board warning, unless it
 * carries a `kind`: then the bar lists it as a line of that kind though it names no part (the 3D engine that did not
 * load, an error counted in the pill), with its `recommendation` and `fix` where its own differ from its kind's.
 */
export interface CraftFailure {
  message: string;
  partId?: string;
  kind?: CaseCollisionType;
  recommendation?: string;
  fix?: LineFix;
}

/** The craft's lines by the source that reported them. */
type CraftFailures = Readonly<Record<string, readonly CraftFailure[]>>;

/** The ids of the parts a craft's lines name, each once. */
export function collidingPartIdsOf(failures: CraftFailures): ReadonlySet<string> {
  const ids = new Set<string>();
  for (const lines of Object.values(failures)) for (const line of lines) if (line.partId !== undefined) ids.add(line.partId);
  return ids;
}

/** The collision check's outcome as the dev API reads it: the bar's lines and the parts they name. */
export interface CraftChecked {
  lines: string[];
  partIds: string[];
}

/** The source the panels' build reports under. */
export const BUILD_FAILURES = 'build';
/** The source a box's corner blocks and baseplate report under. */
export const BOX_FAILURES = 'box';
/** The source a save or an export reports under. */
export const ACTION_FAILURES = 'action';
/** The source the group reports under: why a Ctrl-click added nothing. The next change of the selection clears it. */
export const GROUP_FAILURES = 'group';
/** The source the 3D engine's load reports under (`useManifoldModule`): its line stands while the load stands failed. */
export const ENGINE_FAILURES = 'engine';

/** Why a corner part `id` joins no group. */
const cornerKeptOutLine = (id: string): CraftFailure => ({
  message: `Part ${id} is seated in a corner: it slides along its corner alone, so it joins no group. Tap it to select it on its own, or take it out of its corner (the face selector) to group it.`,
});

/** The parts the tap and the Ctrl-clicks chose, anchor first. Empty with none selected. */
export function craftHeldIdsOf(s: Pick<CraftState, 'selectedPartId' | 'groupPartIds'>): string[] {
  return s.selectedPartId === null ? [] : [s.selectedPartId, ...s.groupPartIds];
}

/** The parts the store's selection holds, anchor first: the one set the highlight, the Nudge card, the gizmo, Align and
 * delete act on (THE SCOPE in the header: a Ctrl-click group as chosen, else the anchor's scope set). Empty with none
 * selected. */
export function craftGroupIdsOf(s: Pick<CraftState, 'selectedPartId' | 'groupPartIds' | 'scope' | 'frame' | 'open' | 'chosenPanel'>): string[] {
  const held = craftHeldIdsOf(s);
  const file = s.open?.file;
  if (held.length !== 1 || !file || s.scope === 'key') return held;
  return craftScopeIdsOf(file, s.chosenPanel, held[0], s.scope, s.frame);
}

/** The parts of panel `face` of `file`; none for a face the craft does not have. */
function facePartsOf(file: LykillSmid, face: SmidBoxFace): SmidPanel['parts'] {
  if (file.kind === 'panel') return face === 'top' ? file.panels.top.parts : [];
  return file.panels[face].parts;
}

/** The selection after a Ctrl-click on part `partId` of panel `face` (THE GROUP, see the header), and the group's line. */
function toggledGroup(s: CraftState, face: SmidBoxFace, partId: string): Partial<CraftState> {
  const file = s.open?.file;
  if (!file) return {};
  const parts = facePartsOf(file, face);
  const part = parts.find((p) => p.id === partId);
  if (part === undefined) return {};
  const members = s.chosenPanel === face ? craftHeldIdsOf(s) : [];
  const failures = withoutSource(s.failures, GROUP_FAILURES);
  const selection = (ids: readonly string[]): Partial<CraftState> => ({
    chosenPanel: face, selectedPartId: ids[0] ?? null, groupPartIds: ids.slice(1), selectedHoleId: null,
  });
  if (members.includes(partId)) return { ...selection(members.filter((id) => id !== partId)), failures };
  if (part.corner !== undefined) return { failures: { ...failures, [GROUP_FAILURES]: [cornerKeptOutLine(partId)] } };
  // A corner part selected alone by a tap leaves when a second part joins it.
  const cornered = members.filter((id) => parts.find((p) => p.id === id)?.corner !== undefined);
  return {
    ...selection([...members.filter((id) => !cornered.includes(id)), partId]),
    failures: cornered.length === 0 ? failures : { ...failures, [GROUP_FAILURES]: cornered.map(cornerKeptOutLine) },
  };
}

export const useCraftStore = create<CraftState>()((set, get) => ({
  level: 'top',
  open: null,
  chosenPanel: 'top',
  selectedPartId: null,
  groupPartIds: [],
  scope: useKeyboardStore.getState().selectionScope,
  frame: craftScopeFrameOf(useKeyboardStore.getState().nudgeFrame),
  selectedHoleId: null,
  holeDraft: { shape: 'circle', sizeMm: 5 },
  history: EMPTY_CRAFT_HISTORY,
  boxView: 'flat',
  stage: 'plate',
  shown: { face: true, front: true, back: true, left: true, right: true, base: true, parts: true, hat: true, sbc: true },
  builtFaces: null,
  builtBaseplate: null,
  failures: {},
  checked: null,

  enterCraftLevel: (level) => set({ level }),
  openCraft: async (id, kind) => {
    // The keyboard's selection is let go: while a craft is open the one edit module acts on the craft's part alone.
    useKeyboardStore.getState().setSelectedKey(null);
    set({
      level: kind, open: { id, kind, file: null, refusal: null }, chosenPanel: 'top', selectedPartId: null, groupPartIds: [], selectedHoleId: null,
      history: EMPTY_CRAFT_HISTORY, boxView: 'flat', stage: 'plate', builtFaces: null, builtBaseplate: null, failures: {}, checked: null,
    });
    const result = await loadCraft(id);
    // A craft opened or closed while this one loaded keeps the store.
    if (get().open?.id !== id) return;
    // A loaded file's own kind stands (the index may be older than the file).
    set('craft' in result
      ? { level: result.craft.kind, open: { id, kind: result.craft.kind, file: result.craft, refusal: null } }
      : { open: { id, kind, file: null, refusal: result.refusal } });
  },
  closeCraft: () => set({ open: null, selectedPartId: null, groupPartIds: [], selectedHoleId: null, history: EMPTY_CRAFT_HISTORY, builtFaces: null, builtBaseplate: null, failures: {}, checked: null }),
  setBoxView: (view) => set({ boxView: view }),
  setStage: (stage) => set({ stage }),
  toggleLayer: (layer) => set((s) => ({ shown: { ...s.shown, [layer]: !s.shown[layer] } })),
  choosePanel: (face, partId = null) => set((s) => ({
    chosenPanel: face, selectedPartId: partId, groupPartIds: [], selectedHoleId: null, failures: withoutSource(s.failures, GROUP_FAILURES),
  })),
  chooseParts: (face, ids) => set((s) => ({
    chosenPanel: face, selectedPartId: ids[0] ?? null, groupPartIds: ids.slice(1), selectedHoleId: null,
    failures: withoutSource(s.failures, GROUP_FAILURES),
  })),
  toggleGroupPart: (face, partId) => {
    const before = craftHeldIdsOf(get()).length;
    set((s) => toggledGroup(s, face, partId));
    // A second part sets the Nudge Frame to Board (the panel's) and the act to Group, as a keyboard's second member does.
    if (before === 1 && craftHeldIdsOf(get()).length === 2) {
      const keyboard = useKeyboardStore.getState();
      keyboard.setNudgeFrame('board');
      keyboard.setSelectionPivot('group');
    }
  },
  chooseHole: (face, holeId) => set((s) => ({
    chosenPanel: face, selectedPartId: null, groupPartIds: [], selectedHoleId: holeId, failures: withoutSource(s.failures, GROUP_FAILURES),
  })),
  setHoleDraft: (draft) => set((s) => ({ holeDraft: { ...s.holeDraft, ...draft } })),
  editFile: (file) => set((s) => (
    s.open !== null && s.open.file !== null && s.open.id === file.id
      ? {
        open: { ...s.open, file },
        history: historyAfterEdit(s.history, s.open.file, file),
        failures: withoutSource(s.failures, ACTION_FAILURES),
      }
      : {}
  )),
  editOpenFile: (edit) => {
    const { open, editFile } = get();
    if (open?.file) editFile(edit(open.file));
  },
  beginGesture: () => set((s) => (s.open?.file ? { history: historyBegun(s.history, s.open.file) } : {})),
  endGesture: () => set((s) => (s.open?.file ? { history: historyCommitted(s.history, s.open.file) } : {})),
  undo: () => set((s) => {
    const file = s.open?.file;
    if (!s.open || !file) return {};
    // Undo during a gesture puts the file back where the gesture began, and the gesture closes with no step.
    const base = s.history.transactionBase;
    if (base !== null) return restored(s, base, { ...s.history, transactionBase: null });
    const step = historyUndone(s.history, file);
    return step === null ? {} : restored(s, step.file, step.history);
  }),
  redo: () => set((s) => {
    const file = s.open?.file;
    if (!s.open || !file || s.history.transactionBase !== null) return {};
    const step = historyRedone(s.history, file);
    return step === null ? {} : restored(s, step.file, step.history);
  }),
  setBuiltFaces: (builtFaces) => set({ builtFaces }),
  setChecked: (checked) => set((s) => (JSON.stringify(s.checked) === JSON.stringify(checked) ? {} : { checked })),
  setBuiltBaseplate: (builtBaseplate) => set({ builtBaseplate }),
  setFailures: (source, lines) => set((s) => {
    const same = JSON.stringify(s.failures[source] ?? []) === JSON.stringify(lines);
    if (same) return {};
    return { failures: lines.length === 0 ? withoutSource(s.failures, source) : { ...s.failures, [source]: lines } };
  }),
}));

/** The craft frame the keyboard store's Nudge Frame names: Part, else the panel's (World and Board read as Panel). */
function craftScopeFrameOf(nudgeFrame: string): CraftScopeFrame {
  return nudgeFrame === 'part' ? 'part' : 'panel';
}

// The scope and the frame are the keyboard store's: a change of either is read through, so every reader of the set
// follows the edit bar's scope buttons and the Nudge Frame selector.
useKeyboardStore.subscribe((k, prev) => {
  if (k.selectionScope === prev.selectionScope && k.nudgeFrame === prev.nudgeFrame) return;
  useCraftStore.setState({ scope: k.selectionScope, frame: craftScopeFrameOf(k.nudgeFrame) });
});

/** `failures` without `source`'s lines: the same object where it has none, so a selection change redraws no bar. */
function withoutSource(failures: CraftFailures, source: string): CraftFailures {
  if (!(source in failures)) return failures;
  return Object.fromEntries(Object.entries(failures).filter(([key]) => key !== source));
}

/** The store with `file` restored and `history` after it; each selected part, or the hole, let go where the file does not
 * hold it (the group's next part the anchor where the anchor went). */
function restored(s: CraftState, file: LykillSmid, history: CraftHistory): Partial<CraftState> {
  if (s.open === null) return {};
  const panels: readonly SmidPanel[] = file.kind === 'panel' ? [file.panels.top] : Object.values(file.panels);
  const held = craftHeldIdsOf(s).filter((id) => facePartsOf(file, s.chosenPanel).some((part) => part.id === id));
  const holeHeld = s.selectedHoleId !== null && panels.some((p) => (p.cutter ?? []).some((h) => h.id === s.selectedHoleId));
  return {
    open: { ...s.open, file }, history, selectedPartId: held[0] ?? null, groupPartIds: held.slice(1),
    selectedHoleId: holeHeld ? s.selectedHoleId : null,
  };
}
/** The open craft's kind, or null with no craft open. */
export const selectOpenCraftKind = (s: CraftState): LykillSmidKind | null => s.open?.kind ?? null;
