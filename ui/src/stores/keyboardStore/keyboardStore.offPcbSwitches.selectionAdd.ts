/**
 * Add on the SELECTION SET: the switches one add gesture places, for whatever scope
 * produced the selection. Pure; the store action commits the result and the
 * viewport's plus buttons evaluate what the commit writes in the layout shown
 * (`AdjacencyOverlay.freeDirections.ts`), so a plus and the add it performs
 * can never disagree.
 *
 * EVERY SWITCH IS A GRID OPERATION (`keyboardStore.offPcbSwitches.cells.ts`): one cell from its own parent along the
 * parent's axes, the cell naming the switch (a deleted file switch's cell brings that switch back). A cell a switch
 * stands in takes none: that member is skipped, and an add left with no switch is refused. The cell alone decides:
 * nothing posed is measured, and what a new key strikes once added is the collisions bar's to name. The set a Row or
 * Column scope acts on is the one selected set
 * (`options.members`, `selectionActions.scopeSet.ts`), the one the highlight shows.
 *
 * - One key selected (key scope, or a row/column scope whose set is that one key): the cell one step from it.
 * - Column selected, beside: a NEW column, the cell beside each member.
 * - Column selected, above/below: ONE switch extending the column at that end.
 * - Row selected, above/below: a NEW row, the cell above or below each member.
 * - Row selected, left/right: ONE switch extending the row at that end (the key-scope add on the end member).
 * - A THUMB key: in key scope the cell beside, above or below it. In row scope the thumb row is a unit too:
 *   left/right ONE switch past the row's END key; above/below one switch per member of the row.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillSwitch } from '@/types/lykillBoard';
import type { SelectionScope } from '@/types/keyboardTypes';
import { offPcbSeatAt, onePerColumn, onePerRow, resolveColumnMembers, resolveRowMembers } from './keyboardStore.offPcbSwitches.placement';
import { planCellAdd, type AddGrid } from './keyboardStore.offPcbSwitches.cells';
import { stepSwitchesClearOfPcb, type PcbSeatClearance } from './keyboardStore.offPcbSwitches.pcbClearance';
import type { PitchMm } from '@/data/keyPitch.footprints';
import { chainOrder } from '@/components/viewport/fingerColumnKinematics/fingerColumnKinematics.columnIdentity';

/** The scopes an add distinguishes; cluster and layer act on the one key. */
export type SelectionAddScope = 'key' | 'row' | 'column';

type SelectionAddKind =
  | 'key' | 'new_row' | 'new_column' | 'extend_row' | 'extend_column' | 'thumb_key' | 'extend_thumb_row';

export type SelectionAddResult =
  | { ok: true; kind: SelectionAddKind; anchorIds: string[]; switches: LykillSwitch[] }
  | { ok: false; reason: string; inBar?: boolean };

export interface SelectionAddOptions {
  /** The current switch's effective pitch (`effectivePitchMm`): every seat steps by it. */
  pitch: PitchMm;
  /**
   * A flat board's PCB outline rule. Every new seat the add plans that overlaps the outline steps outward from its
   * anchor until clear: placement, never a refusal (`keyboardStore.offPcbSwitches.pcbClearance.ts`).
   * Absent where the rule does not apply (welled layouts, no PCB rendered).
   */
  pcb?: PcbSeatClearance;
  /**
   * The Row or Column scope's selected set, the one the highlight shows (`resolveScopeSetIds`), `anchor`
   * among them. Absent: the matrix rule's set (`resolveSelectionMembers`).
   */
  members?: readonly LykillSwitch[];
  /** The board's grid: every switch's cell, the cell an add makes. */
  grid: AddGrid;
  /** The file's switches the user deleted, as the layout the add is made in shows them: the cell of one brings it back. */
  deleted: readonly LykillSwitch[];
}

export function toSelectionAddScope(scope: SelectionScope | null | undefined): SelectionAddScope {
  return scope === 'row' || scope === 'column' ? scope : 'key';
}

/**
 * The selection set the scope produced, one switch per distinct column (row
 * scope) or row (column scope) -- the same membership `getSelectionHighlight`
 * shows. A thumb anchor, or a scope whose set is empty, is the anchor alone.
 */
function resolveSelectionMembers(
  all: readonly LykillSwitch[], anchor: LykillSwitch, scope: SelectionAddScope,
): LykillSwitch[] {
  const members = scope === 'row'
    ? onePerColumn(resolveRowMembers(all, anchor))
    : scope === 'column' ? onePerRow(resolveColumnMembers(all, anchor)) : [];
  return members.length > 0 ? members : [anchor];
}

/**
 * The member furthest along (dx, dy): the end a one-key extension grows from. Where every member has a cell, by the
 * grid (above the highest row, inboard the column or thumb key furthest toward the pointer), so a key's own turn picks
 * no other end; else in the anchor's frame.
 */
function endMember(
  members: readonly LykillSwitch[], anchor: LykillSwitch, dx: number, dy: number, pitch: PitchMm, grid: AddGrid,
): LykillSwitch {
  const cells = members.map((sw) => grid.cellOf(sw.id));
  const [ex, ey] = offPcbSeatAt(anchor, dx, dy, 1, pitch);
  const reach = cells.every((c) => c !== undefined)
    ? (i: number) => {
      const c = cells[i]!;
      const across = c.kind === 'thumb' ? c.key : chainOrder(c.column) ?? 0;
      return Math.sign(dx) * across + Math.sign(dy) * c.row;
    }
    : (i: number) => (members[i].x - anchor.x) * (ex - anchor.x) + (members[i].y - anchor.y) * (ey - anchor.y);
  let best = 0;
  for (let i = 1; i < members.length; i++) if (reach(i) > reach(best)) best = i;
  return members[best];
}

/** The switch the cell one step from `anchor` takes, or why it takes none. */
function singleKey(
  all: readonly LykillSwitch[], anchor: LykillSwitch, dx: number, dy: number,
  kind: SelectionAddKind, options: SelectionAddOptions,
): SelectionAddResult {
  const planned = planCellAdd(options.grid, anchor, dx, dy, all, options.deleted, options.pitch);
  if (!planned.ok) return planned;
  return { ok: true, kind, anchorIds: [anchor.id], switches: [planned.switch] };
}

/**
 * One switch per member, the cell one step from it; `pool` grows with each, so a cell two members reach is taken
 * once. A member whose cell a switch stands in is skipped; none left is a refusal.
 */
function perMember(
  all: readonly LykillSwitch[], members: readonly LykillSwitch[], dx: number, dy: number,
  kind: SelectionAddKind, options: SelectionAddOptions,
): SelectionAddResult {
  const pool = [...all];
  const switches: LykillSwitch[] = [];
  const anchorIds: string[] = [];
  let firstRefused: string | null = null;
  for (const member of members) {
    const planned = planCellAdd(options.grid, member, dx, dy, pool, options.deleted, options.pitch);
    if (!planned.ok) { firstRefused ??= planned.reason; continue; }
    switches.push(planned.switch);
    anchorIds.push(member.id);
    pool.push(planned.switch);
  }
  if (switches.length === 0) return { ok: false, reason: firstRefused ?? 'the selection has no key to add from' };
  return { ok: true, kind, anchorIds, switches };
}

/**
 * The switches an add in direction (dx, dy) places for the selection
 * anchored on `anchor` in `scope`. `dx > 0` is inboard on either body,
 * `dy > 0` above. Pure. With `options.pcb` the new seats then clear the
 * PCB outline, the one place that rule is applied; a deleted file switch brought back keeps its place.
 */
export function buildSelectionAdd(
  all: readonly LykillSwitch[],
  anchor: LykillSwitch,
  scope: SelectionAddScope,
  dx: number,
  dy: number,
  options: SelectionAddOptions,
): SelectionAddResult {
  const plan = planSelectionAdd(all, anchor, scope, dx, dy, options);
  if (!plan.ok || !options.pcb) return plan;
  return steppedClearOfPcb(plan, all, anchor, options.deleted, options.pcb);
}

/**
 * `plan` with every new seat stepped clear of the PCB outline, each from the key it was planned from (a deleted switch
 * brought back stays), or why the step cannot be made.
 */
function steppedClearOfPcb(
  plan: Extract<SelectionAddResult, { ok: true }>, all: readonly LykillSwitch[], anchor: LykillSwitch,
  deleted: readonly LykillSwitch[], pcb: PcbSeatClearance,
): SelectionAddResult {
  const back = new Set(deleted.map((sw) => sw.id));
  const fresh = plan.switches.map((_, i) => i).filter((i) => !back.has(plan.switches[i].id));
  if (fresh.length === 0) return plan;
  const anchors = fresh.map((i) => all.find((sw) => sw.id === plan.anchorIds[i]) ?? anchor);
  const stepped = stepSwitchesClearOfPcb(fresh.map((i) => plan.switches[i]), anchors, pcb);
  if (!stepped.ok) return stepped;
  const movedAt = new Map(fresh.map((i, n) => [i, stepped.switches[n]]));
  return { ...plan, switches: plan.switches.map((sw, i) => movedAt.get(i) ?? sw) };
}

function planSelectionAdd(
  all: readonly LykillSwitch[],
  anchor: LykillSwitch,
  scope: SelectionAddScope,
  dx: number,
  dy: number,
  options: SelectionAddOptions,
): SelectionAddResult {
  const sdx = Math.sign(dx);
  const sdy = Math.sign(dy);
  const { pitch } = options;
  if (sdx === 0 && sdy === 0) return { ok: false, reason: 'no add direction given' };

  const members = scope === 'key' ? [anchor]
    : options.members && options.members.length > 0 ? options.members : resolveSelectionMembers(all, anchor, scope);

  // A thumb anchor adds the cell beside it (key and column scope); in row scope its row is the
  // unit: one switch past the row's END key, or one per member across the row.
  if (anchor.isThumb) {
    if (scope === 'row' && sdx === 0) return perMember(all, members, 0, sdy, 'thumb_key', options);
    const from = scope === 'row' && sdy === 0 ? endMember(members, anchor, sdx, 0, pitch, options.grid) : anchor;
    return singleKey(all, from, sdx, sdy, scope === 'row' ? 'extend_thumb_row' : 'thumb_key', options);
  }

  if (members.length <= 1 || scope === 'key') {
    return singleKey(all, anchor, sdx, sdy, 'key', options);
  }
  if (sdx !== 0 && sdy !== 0) {
    return { ok: false, reason: `a ${scope} add goes along one axis, not diagonally` };
  }

  if (scope === 'row') {
    if (sdx !== 0) {
      return singleKey(all, endMember(members, anchor, sdx, 0, pitch, options.grid), sdx, 0, 'extend_row', options);
    }
    return perMember(all, members, 0, sdy, 'new_row', options);
  }

  if (sdy !== 0) {
    return singleKey(all, endMember(members, anchor, 0, sdy, pitch, options.grid), 0, sdy, 'extend_column', options);
  }
  return perMember(all, members, sdx, 0, 'new_column', options);
}
