/**
 * EditPartInfo.read -- what the part-info card shows of the one selection, read once for every mode: the identity (the
 * name, the matrix seat, the body) and the chart's two rows over the six axes X, Y, Z, pitch, roll, yaw.
 *
 * - Board: where the board declares the member. A key: its switch in the board file (Z and the two tilts only on a
 *   board whose file sets the pose; a flat file has none). A part: the seat its offset is read against
 *   (`referenceSeatOf`). A craft part: its place on its panel (X, Y and yaw), each part of a craft's group a member. A
 *   foot or a hole: its place on its plane (X
 *   and Y).
 * - Offset: the manual delta over that. A key: its override, a loaded board's thumb switch its delta. A part: its
 *   offset from its reference (`partSeatOffset`). A craft part has none. A fingertip dot: its tip offset (spread,
 *   setback and height in the X, Y and Z columns), over the hand model's rest (no Board row).
 *
 * A cell that does not apply to the mode, the board or the member reads n/a (a PCB part moves on the board's plane: X,
 * Y and yaw; a craft part stands in its panel). With several members a cell shows the value they share, mixed when they
 * differ (one n/a among values is a difference).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useMemo, useSyncExternalStore } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { useGeometryStore } from '@/stores/geometryStore';
import { selectedPartOf } from '@/stores/keyboardStore/selectionActions/selectionActions.group';
import { resolveThumbAdjustTarget, readThumbDelta } from '@/stores/keyboardStore/selectionActions';
import { moveBaseOf, moveOnBase } from '@/stores/keyboardStore/selectionActions/selectionActions.boardAdjustments';
import { keyMoveViewOf, moveLevelShown } from '@/stores/keyboardStore/selectionActions/selectionActions.keyPlaces';
import { getEffectiveSwitches, pickEffectiveSwitchState } from '@/stores/keyboardStore/keyboardStore.offPcbSwitches';
import { readThumbClusterFilesVersion, subscribeThumbClusterFiles } from '@/data/thumbClusterLoader';
import { partNameOn } from '@/data/wallPartKinds';
import { fileSetsPose, type LykillSwitch } from '@/types/lykillBoard';
import type { LykillSmidKind, SmidBoxFace } from '@/types/lykillSmid';
import type { SelectedPart } from '@/types/keyboardTypes.partSeat';
import { currentPartSeat, partCategoryOf } from '@/components/viewport/mountToWall/mountToWall.standing';
import { craftPartNameOf } from '@/components/studio/craft/craftPlacing';
import { useMarkName } from '@/components/viewport/pcb/pcbZones.hooks';
import { useCraftEditSource, usePlaneEditSource } from './EditKeyTab.group';
import { partSeatOffset, referenceSeatOf } from './EditPartInfo.partOffset';
import type { LykillSide } from '@/types/lykillBoard.side';
import { useSelectionGroup, type KeyMove } from '@/stores/keyboardStore/selectionActions/selectionActions.groupView';

/** The chart's six columns: the move field each reads, whether it is an angle (shown in degrees). */
export const CHART_AXES: ReadonlyArray<{ label: string; field: keyof KeyMove; angle: boolean }> = [
  { label: 'X', field: 'offsetX', angle: false },
  { label: 'Y', field: 'offsetY', angle: false },
  { label: 'Z', field: 'offsetZ', angle: false },
  { label: 'Pitch', field: 'rotX', angle: true },
  { label: 'Roll', field: 'rotY', angle: true },
  { label: 'Yaw', field: 'rotZ', angle: true },
];

/** One cell: a value (mm, or degrees for an angle), a difference across the members, or not applicable. */
export type ChartCell = { kind: 'value'; value: number } | { kind: 'mixed' } | { kind: 'na' };

/** One member's six cells (null: n/a), and its matrix seat. */
interface MemberRows {
  board: (number | null)[];
  offset: (number | null)[];
  row: number | null;
  col: number | null;
}

/** What the card shows. `name` null: nothing selected. */
interface PartInfo {
  name: string | null;
  /** The members' ids, listed in the group's popover; null for one member. */
  memberIds: string[] | null;
  row: ChartCell;
  col: ChartCell;
  body: string;
  board: ChartCell[];
  offset: ChartCell[];
  /** Per column: some member's offset on that axis is off zero, so the column's Reset acts. */
  offAxis: boolean[];
  /** Every selected member is a part with no seat read (its box cannot be made, or no engine answered): the chart says so. */
  unseated: boolean;
}

const RAD_TO_DEG = 180 / Math.PI;
const NA_SIX: (number | null)[] = [null, null, null, null, null, null];
/** The axes a PCB part and a craft part move on: X, Y and yaw. */
const PLANE_AXES = [true, true, false, false, false, true];

/** The shared cell of `values`: n/a when none applies, mixed when two differ (to the shown 0.01). */
function sharedCell(values: readonly (number | null)[]): ChartCell {
  if (values.length === 0 || values.every((v) => v === null)) return { kind: 'na' };
  if (values.some((v) => v === null)) return { kind: 'mixed' };
  const shown = values.map((v) => (v as number).toFixed(2));
  return shown.every((v) => v === shown[0]) ? { kind: 'value', value: values[0] as number } : { kind: 'mixed' };
}

/** A move's six fields as the chart shows them, its angles in degrees. */
const moveCells = (move: KeyMove): number[] => CHART_AXES.map(({ field, angle }) => move[field] * (angle ? RAD_TO_DEG : 1));

/** `cells` with every axis `applies` leaves out read n/a. */
const masked = (cells: (number | null)[], applies: readonly boolean[]): (number | null)[] =>
  cells.map((v, i) => (applies[i] ? v : null));

/** A key's rows: its switch as the board file declares it, and its delta. */
function keyRows(sw: LykillSwitch | undefined, move: KeyMove, posed: boolean): MemberRows {
  const board = sw
    ? [sw.x, sw.y, posed ? sw.z : null, posed ? sw.tiltXDeg ?? 0 : null, posed ? sw.tiltYDeg ?? 0 : null, sw.rotationDeg]
    : NA_SIX;
  return { board, offset: moveCells(move), row: sw?.row ?? null, col: sw?.col ?? null };
}

/** A part's rows: its reference seat and its offset from it, on the axes its category moves on. */
function partRows(part: SelectedPart): MemberRows {
  const applies = partCategoryOf(useKeyboardStore.getState(), part) === 'pcb' ? PLANE_AXES : PLANE_AXES.map(() => true);
  const ref = referenceSeatOf(part);
  const off = partSeatOffset(part);
  return {
    board: ref ? masked([ref.x, ref.y, ref.z, ref.pitchDeg ?? 0, ref.rollDeg ?? 0, ref.yawDeg], applies) : NA_SIX,
    offset: off ? masked(moveCells(off), applies) : NA_SIX,
    row: null,
    col: null,
  };
}

/** A half's name as the card reads it. */
const bodyLabel = (side: LykillSide | null | undefined): string =>
  side === 'left' ? 'Left Half' : side === 'right' ? 'Right Half' : side === 'center' ? 'Board' : 'n/a';

/** A craft part's body: its panel ("Front Panel"; a Panel's "Panel"). */
function craftPanelLabel(kind: LykillSmidKind, face: SmidBoxFace | null): string {
  if (face === null) return 'n/a';
  return kind === 'panel' ? 'Panel' : `${face.charAt(0).toUpperCase()}${face.slice(1)} Panel`;
}

/** What the selection holds, counted: "3 Keys", "2 Parts", or "2 Keys, 1 Part" for a mix. */
function selectionCountLabel(keys: number, parts: number): string {
  const word = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
  return [keys > 0 ? word(keys, 'Key') : null, parts > 0 ? word(parts, 'Part') : null].filter(Boolean).join(', ');
}

/** The card's rows over `members`. */
function infoOf(
  name: string | null, memberIds: string[] | null, body: string, members: readonly MemberRows[],
): PartInfo {
  const column = (rows: 'board' | 'offset', i: number) => sharedCell(members.map((m) => m[rows][i]));
  return {
    name,
    memberIds,
    body,
    row: sharedCell(members.map((m) => m.row)),
    col: sharedCell(members.map((m) => m.col)),
    board: CHART_AXES.map((_, i) => column('board', i)),
    offset: CHART_AXES.map((_, i) => column('offset', i)),
    offAxis: CHART_AXES.map(({ angle }, i) => members.some((m) => Math.abs(m.offset[i] ?? 0) > (angle ? 0.01 : 0.001))),
    unseated: false,
  };
}

/** THE PART-INFO READ: the one selection (or a craft's selected part, through the craft seam) as the card shows it. */
export function usePartInfo(): PartInfo {
  const keyboard = useKeyboardStore(useShallow((s) => ({
    ...pickEffectiveSwitchState(s),
    selectedKeyId: s.selectedKeyId,
    selectionScope: s.selectionScope,
    thumbSwitchDeltas: s.thumbSwitchDeltas,
    keyOverrides: s.keyOverrides,
    // The base a finger key stands on where the pose lays the file's adjustments under the user's move.
    boardCurvedAdjustments: s.boardCurvedAdjustments,
    boardHandPoseMoves: s.boardHandPoseMoves,
    flatHandPose: s.flatHandPose,
    ergonomicMode: s.ergonomicMode,
    useStandardPcb: s.useStandardPcb,
    isCustomErgoUnlocked: s.isCustomErgoUnlocked,
  })));
  // Read for the refresh of a part's rows: the project's seats and parts, and the engines' answers.
  useKeyboardStore((s) => s.partSeatsByBoard);
  useKeyboardStore((s) => s.parts);
  useGeometryStore((s) => s.wallMountsLeft);
  useGeometryStore((s) => s.wallMountsRight);
  useGeometryStore((s) => s.faceplatePartsLeft);
  useGeometryStore((s) => s.faceplatePartsRight);
  const selectedPartName = useKeyboardStore((s) => {
    const part = selectedPartOf(s);
    return part ? partNameOn(s.parts, part.id, part.side) : '';
  });
  const selectedZone = useKeyboardStore((s) => s.selectedZone);
  // A selected mark's name, shown beside its id.
  const markName = useMarkName(selectedZone);
  const activeBoard = useBoardStore((s) => s.activeBoard);
  const activeBoardId = useBoardStore((s) => s.activeBoardId);
  const group = useSelectionGroup();
  const craft = useCraftEditSource();
  const foot = usePlaneEditSource();

  // The switches as shown (the user's additions in, the deleted ones out, the shown thumb cluster in place), by id.
  // The thumb cluster files' version stands in for a read the shown board makes off the store.
  const clusterFilesVersion = useSyncExternalStore(subscribeThumbClusterFiles, readThumbClusterFilesVersion);
  const board = activeBoard && activeBoard.id === activeBoardId ? activeBoard : null;
  const switches = useMemo(
    () => new Map((board ? getEffectiveSwitches(keyboard, board) : []).map((sw) => [sw.id, sw])),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the files' version stands in for a read outside the arguments
    [keyboard, board, clusterFilesVersion],
  );

  if (craft && foot) {
    // A craft's hole: its place on its panel's plane.
    return infoOf(foot.name, null, craftPanelLabel(craft.kind, foot.face ?? null), [{ board: [foot.at.x, foot.at.y, null, null, null, null], offset: NA_SIX, row: null, col: null }]);
  }

  if (craft) {
    // Each part of the group where it stands on its panel (a corner part's X and yaw its corner's).
    const { selected, group: members } = craft;
    const rows: MemberRows[] = members.map((m) => (
      { board: masked([m.place.x, m.place.y, null, null, null, m.place.yawDeg], PLANE_AXES), offset: NA_SIX, row: null, col: null }
    ));
    const name = members.length > 1 ? selectionCountLabel(0, members.length) : selected ? craftPartNameOf(selected.part) : null;
    return infoOf(name, null, craftPanelLabel(craft.kind, selected?.face ?? null), rows);
  }

  if (foot?.tip) {
    // A fingertip dot: its offset (spread, setback, height), mm, in the X, Y and Z columns; the hand model is its board.
    const { spreadMm, setbackMm, heightMm } = foot.tip.offset;
    return infoOf(foot.name, null, bodyLabel(foot.side), [{ board: NA_SIX, offset: [spreadMm, setbackMm, heightMm, null, null, null], row: null, col: null }]);
  }

  if (foot) {
    // A member on a plane (a foot, a hole): its place on that plane, nothing else.
    return infoOf(foot.name, null, bodyLabel(foot.side), [{ board: [foot.at.x, foot.at.y, null, null, null, null], offset: NA_SIX, row: null, col: null }]);
  }

  const posed = fileSetsPose(board);
  const { selectedKeyId, keyOverrides } = keyboard;
  const parts = group.parts.map(partRows);
  if (group.isGroup) {
    const keys = group.ids.map((id, i) => {
      const sw = switches.get(id);
      return keyRows(sw, sw?.isThumb ? group.moves[i] : moveOnBase(moveBaseOf(keyboard, board, id), group.moves[i]), posed);
    });
    const ids = [...group.ids, ...group.parts.map((p) => p.id)];
    return infoOf(selectionCountLabel(group.ids.length, group.parts.length), ids, group.sideLabel, [...keys, ...parts]);
  }
  if (selectedKeyId) {
    // A loaded board's thumb switch keeps its adjustment in its delta, read through the target every editor writes.
    const target = resolveThumbAdjustTarget(keyboard);
    const own = keyOverrides[selectedKeyId] ?? {};
    // A finger key's figure is the file's adjustment it stands on with the user's move over it, the one move the
    // pose draws and a save writes.
    const move: KeyMove = target?.kind === 'switch'
      ? readThumbDelta(keyboard.thumbSwitchDeltas, target)
      : moveOnBase(moveBaseOf(keyboard, board, selectedKeyId), keyMoveViewOf(own, moveLevelShown(keyboard, board)));
    const sw = switches.get(selectedKeyId);
    const name = sw?.isThumb ? `${selectedKeyId} (Thumb)` : selectedKeyId;
    return infoOf(name, null, bodyLabel(sw?.side), [keyRows(sw, move, posed)]);
  }
  if (group.parts.length > 0) {
    return { ...infoOf(selectedPartName, null, bodyLabel(group.parts[0].side), parts), unseated: group.parts.every((p) => currentPartSeat(useKeyboardStore.getState(), p) === null) };
  }
  if (selectedZone) return infoOf(markName ? `${selectedZone.id} - ${markName}` : selectedZone.id, null, bodyLabel(selectedZone.side), [{ board: NA_SIX, offset: NA_SIX, row: null, col: null }]);
  return infoOf(null, null, 'n/a', []);
}
