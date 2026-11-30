/**
 * keyboardStore.floorClamps -- the floors and ranges `updateParams` holds a write to (wall, baseplate, under-PCB
 * clearance, PCB Margin, Plate Rim band; the minimum cavity height), the same floors held on a case that lands whole
 * and on a write of the M3 insert's length, on the flat engine only (`caseHeldOnLoad`, `caseHeldOnOpen`,
 * `caseHeldOnFlatEntry`, `caseHeldOnInsertWrite`), the flat case's line those holds write and the bar shows on the flat
 * engine only (`flatCaseLineShown`), and the tent and the tilt held at zero without the wedge. It does not import the
 * store (`index.ts`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { KeyboardState } from './types';
import type { LykillBoard } from '@/types/lykillBoard';
import { wallThicknessMinFor } from '@/components/viewport/flat/flatEdits/flatEdits.fasteners';
import { BASEPLATE_THICKNESS_RANGE_MM } from '@/components/viewport/shell/shellHeadRecess';
import { pcbMarginMinFor, underPcbClearanceMinFor } from '@/components/viewport/flat/flatEdits/flatEdits.caseStack';
import { resolveLoadedBoard } from './keyboardStore.offPcbSwitches';
import { selectIsPcbRendered } from './keyboardStore.pcbMode';
import { plateRimMinFor } from '@/components/viewport/flat/flatPlate/flatPlate.rim';
import { partsUnderPcbOf } from '@/components/viewport/flat/flatEdits/flatEdits.partsUnderPcb';
import { clearanceReadsShort } from '@/components/viewport/validation/clearanceReading';
import { isSculptedEngineBoard } from '@/components/viewport/sculpted/sculptedShell/sculptedShell.engine';
import { resolveInsertHardware } from '@/data/hardwareCatalog';

/** The minimum cavity height's range, mm. */
const MIN_CAVITY_HEIGHT_RANGE_MM = { min: 8.0, max: 20.0 } as const;

/** `value` held to `range`. */
function clampToRange(value: number, range: { readonly min: number; readonly max: number }): number {
  return Math.max(range.min, Math.min(range.max, value));
}

/** The fields the wall's floor reads (`wallThicknessMinFor`): both joints' screws, and what decides whether the baseplate's screw counts (the joint's fastener and the PCB mount). */
const WALL_FLOOR_INPUTS: ReadonlyArray<keyof KeyboardState> = [
  'wallThicknessMm', 'faceplateScrewSize', 'baseplateScrewSize', 'fastenerMode', 'pcbMountDestination',
];

/** The fields the under-PCB clearance's floor reads (`underPcbClearanceMinFor`): a write of any re-clamps it. */
const UNDER_PCB_FLOOR_INPUTS: ReadonlyArray<keyof KeyboardState> = [
  'underPcbClearanceMm', 'faceplateScrewSize', 'baseplateScrewSize', 'baseplateScrewHeadStyle',
  'draftAngle', 'baseplateThicknessMm', 'useStandardPcb', 'isCustomErgoUnlocked',
  'socketVariant', 'switchType', 'pcbMountDestination', 'fastenerMode', 'parts', 'hasRubberFeet', 'legsEnabled',
];

/** The fields the PCB Margin's floor reads (`pcbMarginMinFor`): a write of any re-clamps the margin. */
const PCB_MARGIN_FLOOR_INPUTS: ReadonlyArray<keyof KeyboardState> = [
  'pcbToleranceMarginMm', 'screwPerimeterMode', 'faceplateScrewSize', 'baseplateScrewSize',
  'draftAngle', 'wallThicknessMm', 'baseplateThicknessMm', 'baseplateScrewHeadStyle',
  'underPcbClearanceMm', 'useStandardPcb', 'isCustomErgoUnlocked', 'hiddenFaceplateScrews',
  'pcbMountDestination', 'switchType', 'fastenerMode', 'hasRubberFeet', 'legsEnabled',
];

/** The fields the Plate Rim band's floor reads (`plateRimMinFor`): a write of any re-clamps the band. */
const PLATE_RIM_FLOOR_INPUTS: ReadonlyArray<keyof KeyboardState> = [
  'plateRimMm', 'rimThicknessMm', 'useStandardPcb', 'socketVariant', 'switchType',
];

/**
 * Holds the minimum cavity height in a write (`params`) to its fixed range, then raises, in place, every dependent
 * field to its floor, read against the state the write lands on top of (`current`): the wall, the baseplate, the
 * under-PCB clearance, the PCB Margin, the Plate Rim band. A value is held to its floor as the checks read a clearance
 * (`clearanceReadsShort`, to 0.1 mm): one under it by less than the print can show is left as written. A lower floor
 * never lowers a value.
 */
export function applyStackFloors(current: KeyboardState, params: Partial<KeyboardState>, board: LykillBoard | null = resolveLoadedBoard()): void {
  // The fixed range: a write of the field is held to it.
  if (typeof params.minCavityHeightMm === 'number') {
    params.minCavityHeightMm = clampToRange(params.minCavityHeightMm, MIN_CAVITY_HEIGHT_RANGE_MM);
  }
  // The wall floor follows the screws that size the wall bosses (both joints' bosses merge into the one wall): a
  // write of the wall, either screw or the boss override raises the wall to the floor
  // in the same write when it would sit below it. Moving to a smaller screw never lowers the wall.
  if (WALL_FLOOR_INPUTS.some((key) => key in params)) {
    const next = { ...current, ...params };
    const floor = wallThicknessMinFor({ ...next, baseplateFastenerMode: next.fastenerMode });
    const wall = params.wallThicknessMm ?? current.wallThicknessMm;
    if (typeof wall === 'number' && clearanceReadsShort(wall, floor)) params.wallThicknessMm = floor;
  }
  // The baseplate's thickness is held to the slider's range.
  if (typeof params.baseplateThicknessMm === 'number') params.baseplateThicknessMm = clampToRange(params.baseplateThicknessMm, BASEPLATE_THICKNESS_RANGE_MM);
  // The height follows the stack the same way: a write of the clearance,
  // a screw, the PCB mode or anything else the stack reads raises the under-PCB clearance to
  // `underPcbClearanceMinFor` in the same write; a lower floor never lowers it.
  if (UNDER_PCB_FLOOR_INPUTS.some((key) => key in params)) {
    const next = { ...current, ...params };
    const floor = underPcbClearanceMinFor({
      ...next, baseplateFastenerMode: next.fastenerMode, hasPcb: selectIsPcbRendered(next), partsUnderPcb: partsUnderPcbOf(board, next),
    });
    if (typeof next.underPcbClearanceMm === 'number' && clearanceReadsShort(next.underPcbClearanceMm, floor)) params.underPcbClearanceMm = floor;
  }
  // With the outline growing, the PCB Margin follows every boss the same way (`pcbMarginMinFor`); read after the
  // clearance above, whose height it takes.
  if (PCB_MARGIN_FLOOR_INPUTS.some((key) => key in params)) {
    const next = { ...current, ...params };
    const floor = pcbMarginMinFor({ ...next, baseplateFastenerMode: next.fastenerMode });
    if (typeof next.pcbToleranceMarginMm === 'number' && clearanceReadsShort(next.pcbToleranceMarginMm, floor)) params.pcbToleranceMarginMm = floor;
  }
  // A thicker plate edge needs a wider rim band, so the taper finishes
  // before the wall; the band follows the rim thickness the way the PCB Margin follows its bosses.
  if (PLATE_RIM_FLOOR_INPUTS.some((key) => key in params)) {
    const next = { ...current, ...params };
    const floor = plateRimMinFor(next);
    if (typeof next.plateRimMm === 'number' && clearanceReadsShort(next.plateRimMm, floor)) params.plateRimMm = floor;
  }
}

/** Every field the floors and ranges read, so a state that lands whole (a board's load, a project open) runs all of them. */
const ALL_FLOOR_INPUTS: ReadonlyArray<keyof KeyboardState> = [...new Set<keyof KeyboardState>([
  ...WALL_FLOOR_INPUTS, ...UNDER_PCB_FLOOR_INPUTS, ...PCB_MARGIN_FLOOR_INPUTS, ...PLATE_RIM_FLOOR_INPUTS,
  'minCavityHeightMm', 'baseplateThicknessMm',
])];

/** The fields `applyStackFloors` writes: the only ones a case held on landing can raise. */
type HeldField = 'wallThicknessMm' | 'underPcbClearanceMm' | 'pcbToleranceMarginMm' | 'plateRimMm' | 'baseplateThicknessMm'
  | 'minCavityHeightMm';

/**
 * Each held field by the label its slider wears on the flat cards, so the bar's line names the knob the user sees:
 * the Walls card's (`WallsDimensionsCard.tsx`: the under-PCB clearance is its Cavity Depth) and the Border card's
 * (`BorderSculptingCard.tsx`: the PCB Margin, named Outline Margin on a board with no PCB, as that card names it
 * `selectIsPcbBuild`). The minimum cavity height has no slider: named in plain words.
 */
const HELD_FIELD_LABELS: Record<HeldField, (state: Pick<KeyboardState, 'hardwareCategory' | 'useStandardPcb'>) => string> = {
  wallThicknessMm: () => 'Wall Thickness',
  underPcbClearanceMm: () => 'Cavity Depth',
  pcbToleranceMarginMm: (s) => (s.hardwareCategory === 'pcb' || s.useStandardPcb === true ? 'PCB Margin' : 'Outline Margin'),
  plateRimMm: () => 'Plate Rim',
  baseplateThicknessMm: () => 'Baseplate Thickness',
  minCavityHeightMm: () => 'minimum cavity height',
};

/** A held figure as the line gives it: mm, to 0.01, no trailing zeros (`6.7`, `7`). */
const heldFigure = (value: unknown): string => (typeof value === 'number' ? String(Math.round(value * 100) / 100) : String(value));

/** The held fields `state` takes at the floors: each field `applyStackFloors` raises when the whole case is written, by its value. */
function floorRaisesOf(state: KeyboardState, board: LykillBoard | null): Partial<Record<HeldField, unknown>> {
  const params: Record<string, unknown> = Object.fromEntries(ALL_FLOOR_INPUTS.map((key) => [key, state[key]]));
  applyStackFloors(state, params as unknown as Partial<KeyboardState>, board);
  const raises: Partial<Record<HeldField, unknown>> = {};
  for (const key of Object.keys(HELD_FIELD_LABELS) as HeldField[]) {
    if (!Object.is(params[key], state[key])) raises[key] = params[key];
  }
  return raises;
}

/** The line a hold's raise adds to the flat case's line in `state` (`flatCaseLine`), as the field to write. */
const flatCaseLineWith = (state: KeyboardState, line: string): Pick<KeyboardState, 'flatCaseLine'> =>
  ({ flatCaseLine: state.flatCaseLine ? `${state.flatCaseLine} ${line}` : line });

/**
 * What a case that lands whole on `state` (a board's load over `board`, a project open) is held to, as the writes that
 * hold it: every floor and range `applyStackFloors` holds a write to, run on the values it brings, and the tenting wedge
 * switched on for a saved tent or tilt (the wedge is a session switch, off at a load, and a tent stands only with it:
 * `holdTentWithoutWedge`).
 *
 * THE FLOORS ARE THE FLAT ENGINE'S: they hold the flat case's stack (its cavity under the plate, its walls, its rim).
 * A board shown on the sculpted engine never reads them, so there they are left exactly as saved and nothing is said;
 * they are held when the flat engine is entered on the board (`caseHeldOnFlatEntry`). A field the floors raise is said
 * by its slider's label (`HELD_FIELD_LABELS`) in the flat case's line (`flatCaseLine`, after the line it already
 * holds), which the bar shows while the board is on the flat engine (`flatCaseLineShown`): the saved figure is not the
 * one the board opens with. `lead`: what the line says was held (a landing's, else the flat engine's entry,
 * `caseHeldOnFlatEntry`, or a new M3 insert length, `caseHeldOnInsertWrite`). `named`: whether a raised field's figure
 * was saved; one that was not (a field a board's file leaves out, `caseHeldOnOpen`) is raised and not said.
 */
export function caseHeldOnLoad(
  state: KeyboardState, board: LykillBoard | null, lead = 'The saved case stood under its floors and was raised',
  named: (key: HeldField) => boolean = () => true,
): Partial<KeyboardState> {
  const writes: Record<string, unknown> = {};
  if (!state.showTentingWedge && (state.tentingAngle !== 0 || state.tiltAngle !== 0)) writes.showTentingWedge = true;
  if (board !== null && isSculptedEngineBoard(state, board)) return writes as Partial<KeyboardState>;
  const raises = floorRaisesOf(state, board);
  const raised: string[] = [];
  for (const [key, value] of Object.entries(raises) as [HeldField, unknown][]) {
    writes[key] = value;
    if (named(key)) raised.push(`${HELD_FIELD_LABELS[key](state)} ${heldFigure(state[key])} to ${heldFigure(value)} mm`);
  }
  if (raised.length > 0) Object.assign(writes, flatCaseLineWith(state, `${lead}: ${raised.join('; ')}.`));
  return writes as Partial<KeyboardState>;
}

/**
 * A board's open (`board`'s file read into `state`, its `case` block written over the store's initial case): the
 * writes that hold the case to the floors. A FIELD THE FILE LEAVES OUT was never saved, so it opens at the floors on
 * either engine, with no line: the store's initial figure raised where it stands under them. A field the file holds is
 * held as a landing holds it (`caseHeldOnLoad`): on the flat engine, its raise said in the flat case's line. A Save
 * reads the same open to tell a field the user changed from the open's fill (`boardSave.silent.ts`).
 */
export function caseHeldOnOpen(state: KeyboardState, board: LykillBoard): Partial<KeyboardState> {
  const saved = (board.case ?? {}) as Record<string, unknown>;
  const filled = Object.fromEntries(Object.entries(floorRaisesOf(state, board)).filter(([key]) => !(key in saved))) as Partial<KeyboardState>;
  return { ...filled, ...caseHeldOnLoad({ ...state, ...filled }, board, undefined, (key) => key in saved) };
}

/**
 * The flat case's line as the bar shows it: the line the floors' holds wrote on the open board (`flatCaseLine`), while
 * `board` is shown on the flat engine, whose case the floors hold; null on the sculpted engine, which reads no flat
 * floor, and with no board. The line is the board's open's: kept across the engines, so it shows again on a return to
 * the flat engine, and cleared by the next open.
 */
export function flatCaseLineShown(
  state: Pick<KeyboardState, 'flatCaseLine'> & Parameters<typeof isSculptedEngineBoard>[0], board: LykillBoard | null,
): string | null {
  if (state.flatCaseLine === null || board === null || isSculptedEngineBoard(state, board)) return null;
  return state.flatCaseLine;
}

/**
 * The flat engine's entry on the board shown (`board`, the loaded one): the writes that hold its flat case to the
 * floors (`caseHeldOnLoad`, the raise said in the bar) when an edit takes the board from the sculpted engine in
 * `current` to the flat engine in `current` with `edit` written (the mode set Flat, a PCB shown, an assignment taken
 * away), folded into the edit's own write so its undo takes both; none otherwise.
 */
export function caseHeldOnFlatEntry(current: KeyboardState, edit: Partial<KeyboardState>, board: LykillBoard | null = resolveLoadedBoard()): Partial<KeyboardState> {
  if (board === null || !isSculptedEngineBoard(current, board)) return {};
  const next = { ...current, ...edit };
  if (isSculptedEngineBoard(next, board)) return {};
  // The wedge is the landing's (a saved tent at open); an entry changes no tent.
  const held = caseHeldOnLoad(next, board, 'The flat case stood under its floors when the flat engine opened on this board, and was raised');
  delete held.showTentingWedge;
  return held;
}

/** The M3 insert's length the bosses are cut for under `tolerances` (the Export tab's M3 Insert Length, else the
 * card's), mm. */
const m3LengthOf = (tolerances: KeyboardState['insertBoreToleranceMm']): number => resolveInsertHardware('M3', tolerances).pilotDepth;

/**
 * A write (`params`, over `current`) that changes the M3 insert's length (the Export tab's M3 Insert Length, or its
 * Reset): every flat floor reads the insert as the bosses cut it (`flatEdits.caseStack.ts`), so a longer insert raises
 * them. On the flat engine of the board shown (`board`), the writes that hold the case to the floors it lands on
 * (`caseHeldOnLoad`), each knob raised named in the bar by its slider, for `updateParams` to fold into the write so its
 * undo takes both. None for any other write, and none on the sculpted engine, whose case reads no flat floor (the
 * flat engine's entry holds it, `caseHeldOnFlatEntry`).
 */
export function caseHeldOnInsertWrite(
  current: KeyboardState, params: Partial<KeyboardState>, board: LykillBoard | null = resolveLoadedBoard(),
): Partial<KeyboardState> {
  if (!('insertBoreToleranceMm' in params)) return {};
  const lengthMm = m3LengthOf(params.insertBoreToleranceMm);
  if (lengthMm === m3LengthOf(current.insertBoreToleranceMm)) return {};
  const next = { ...current, ...params };
  if (board !== null && isSculptedEngineBoard(next, board)) return {};
  const held = caseHeldOnLoad(next, board, `The flat case stood under its floors with the ${lengthMm} mm M3 insert, and was raised`);
  // The wedge is the landing's; a length changes no tent.
  delete held.showTentingWedge;
  return held;
}

/**
 * A flat half carries no tent without the tenting wedge: with the wedge off after `params` is written, the tent and
 * the tilt are held at 0 in the same write, so neither the viewport nor an export can show a half turned with nothing
 * under it. The angles are the wedge's own: its switch sets the tent when it goes on with both at 0.
 */
export function holdTentWithoutWedge(current: KeyboardState, params: Partial<KeyboardState>): void {
  if (params.showTentingWedge ?? current.showTentingWedge) return;
  if ((params.tentingAngle ?? current.tentingAngle) !== 0) params.tentingAngle = 0;
  if ((params.tiltAngle ?? current.tiltAngle) !== 0) params.tiltAngle = 0;
}
