/**
 * Align's CRAFT SOURCE (`AlignSource`, `EditNudgeSection.alignSelection.ts`): a craft's group (THE GROUP, `craftStore.ts`)
 * as the Align buttons read it, through the one seam the keyboard's selection does not need.
 *
 * - THE READ: every part of the group in the craft frame the Nudge Frame selector names (`craftFrameOf`: Panel the
 *   panel's own x and y, Part turned by the anchor part's yaw, `craftFrameTurnDeg`): its place carried into the frame
 *   and its yaw read there. A SWITCH is read by its cap (`unitWidth` x `unitHeight` at the MX pitch, the maths' cap
 *   rule, so switches pack at cap width plus the MX cap gap as keys do, whatever their standard); ANY OTHER PART by its band (its socket's
 *   band, with its primary face flush, `resolveCraftParts`), as a faceplate part of the keyboard is (THE GAP RULE).
 * - THE CONTEXT: the MX standard and its pitch for every group (every board aligns to the MX pitch), the run of a free
 *   group read from its extent, no heights (a panel holds none), and the edges along the run pack.
 * - THE WRITE: each place the maths came to carried back out of the frame and written as the part's x and y, at the
 *   file's precision, every part in one edit (one undo step); a press that moves no part says so.
 * - THE SCOPES: the group is the set the store holds (`craftGroupIdsOf`): a Ctrl-click group, else the anchor's Row, Column
 *   or Layer set read from where the switches stand (`craftStore.scope.ts`). A Row or Column scope's set runs along the
 *   frame's x or y as on a keyboard (`run`), so two switches in it read a direction.
 * - OFF ON A CRAFT: Step (a panel holds no height) is hidden.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useMemo } from 'react';
import { useCraftStore } from '@/stores/craftStore';
import { useKeyboardStore } from '@/stores/keyboardStore';
import type { LykillSmid, SmidPart } from '@/types/lykillSmid';
import type { SwitchType } from '@/types/keyboardTypes.catalogEnums';
import { ALL_SWITCH_TYPES } from '@/data/partCatalog.keyParts';
import { switchPitchMm } from '@/data/keyPitch';
import { round2, withPartsPlaced, type CraftPartPlace } from '@/components/studio/craft/craftPartEdits';
import { resolveCraftParts } from '@/components/viewport/CraftCanvas/craftPanel.parts';
import { faceplateBandRectOf } from '@/components/viewport/mountToWall/mountToWall.faceplate';
import type { CraftGroupMember } from '@/components/studio/craft/craftPlacing';
import { craftFrameOf, craftFrameTurnDeg, turnedBy, useCraftEditSource, type CraftFrame } from './EditKeyTab.group';
import { ALIGN_MOVED_NOTHING, type AlignSource } from './EditNudgeSection.alignSelection';
import { freeRunAxis, type AlignKey, type AlignOp, type AlignPositions, type RunAxis } from './EditNudgeSection.alignMath';

/** The ops a craft never takes: Step steps heights, and a panel holds none. */
const CRAFT_HIDDEN_OPS: readonly AlignOp[] = ['step'];

/** The standard every group is aligned at, whatever its switches: every board aligns to the MX pitch and cap gap (a
 * pair with a band in it is spaced by the bands alone). */
const ALIGN_STANDARD: SwitchType = 'MX';

/** A craft switch's cap as Align reads it: its standard (`type`) and its cap size in key units; null for a part that is
 * no switch (`kind` not `switch`), a line for a switch that cannot be read. */
function switchCapOf(part: SmidPart): { switchType: SwitchType; unitWidth: number; unitHeight: number } | string | null {
  if (part.kind !== 'switch') return null;
  const switchType = ALL_SWITCH_TYPES.find((t) => t === part.type);
  const unitWidth = 'unitWidth' in part ? part.unitWidth : undefined;
  const unitHeight = 'unitHeight' in part ? part.unitHeight : undefined;
  if (switchType === undefined) return `Align is off: switch ${part.id} names ${part.type}, which is not a switch standard (${ALL_SWITCH_TYPES.join(', ')}).`;
  if (typeof unitWidth !== 'number' || typeof unitHeight !== 'number') return `Align is off: switch ${part.id} carries no cap size, so its cap cannot be read.`;
  return { switchType, unitWidth, unitHeight };
}

/** `member` read in a frame turned `turnDeg` from its panel's axes: its centre and its yaw there. */
function framedAt(member: CraftGroupMember, turnDeg: number): Pick<AlignKey, 'id' | 'x' | 'y' | 'rotationDeg'> {
  const at = turnedBy(member.place, -turnDeg);
  return { id: member.part.id, x: at.x, y: at.y, rotationDeg: member.place.yawDeg - turnDeg };
}

/**
 * The craft's group `group` (the anchor first) of `file` as Align's source in `frame` (see the header). A group of fewer
 * than two parts and a part Align cannot size are refused with the reason.
 */
export function craftAlignSourceOf(
  file: LykillSmid | null, group: readonly CraftGroupMember[], frame: CraftFrame, run: RunAxis | null = null,
): AlignSource {
  const anchor = group[0];
  const refuse = (refused: string): AlignSource => ({ noun: 'parts', hiddenOps: CRAFT_HIDDEN_OPS, set: { refused }, write: () => refused });
  if (file === null || anchor === undefined || group.length < 2) {
    return refuse('Align is off: Ctrl-click two or more parts on one panel to make a group, or tap a switch with the Row, Column or Layer scope on a panel of two or more switches.');
  }
  const turnDeg = craftFrameTurnDeg(frame, anchor);
  const keys: AlignKey[] = [];
  const others: CraftGroupMember[] = [];
  for (const member of group) {
    const cap = switchCapOf(member.part);
    if (typeof cap === 'string') return refuse(cap);
    if (cap === null) {
      others.push(member);
      continue;
    }
    keys.push({ ...framedAt(member, turnDeg), unitWidth: cap.unitWidth, unitHeight: cap.unitHeight });
  }
  const resolved = resolveCraftParts(file, anchor.face, others.map((m) => m.part), undefined).placed;
  for (const member of others) {
    const faced = resolved.find((p) => p.part.id === member.part.id)?.faced ?? null;
    if (faced === null) return refuse(`Align is off: part ${member.part.id} (${member.part.kind}:${member.part.type}) declares no band, so its size cannot be read.`);
    const band = faceplateBandRectOf(faced.option.mount);
    keys.push({
      ...framedAt(member, turnDeg), unitWidth: 0, unitHeight: 0,
      band: { widthMm: band.maxXMm - band.minXMm, heightMm: band.maxYMm - band.minYMm },
    });
  }
  const ctx = { switchType: ALIGN_STANDARD, pitch: switchPitchMm(ALIGN_STANDARD), fallback: run ?? freeRunAxis(keys), heights: false, edgesPack: true };
  const write = (positions: AlignPositions): string | null => {
    const places = new Map<string, Partial<CraftPartPlace>>();
    for (const member of group) {
      const to = positions[member.part.id];
      if (to === undefined) continue;
      const at = turnedBy(to, turnDeg);
      const [x, y] = [round2(at.x), round2(at.y)];
      if (x !== member.place.x || y !== member.place.y) places.set(member.part.id, { x, y });
    }
    if (places.size === 0) return ALIGN_MOVED_NOTHING;
    useCraftStore.getState().editOpenFile((f) => withPartsPlaced(f, anchor.face, places));
    return null;
  };
  return { noun: 'parts', hiddenOps: CRAFT_HIDDEN_OPS, set: { keys, ctx }, write };
}

/** The Align source while a craft is open (its group in the frame the selector names); undefined with none open, where
 * Align reads the keyboard's selection. */
export function useCraftAlignSource(): AlignSource | undefined {
  const craft = useCraftEditSource();
  const frame = useKeyboardStore((s) => craftFrameOf(s.nudgeFrame));
  const file = useCraftStore((s) => s.open?.file ?? null);
  // A scope's set (one part chosen, a Row or Column scope on) runs along the frame as the keyboard's scope set does.
  const scope = useCraftStore((s) => (s.groupPartIds.length === 0 ? s.scope : 'key'));
  const run: RunAxis | null = scope === 'row' ? 'x' : scope === 'column' ? 'y' : null;
  return useMemo(() => (craft === null ? undefined : craftAlignSourceOf(file, craft.group, frame, run)), [craft, file, frame, run]);
}
