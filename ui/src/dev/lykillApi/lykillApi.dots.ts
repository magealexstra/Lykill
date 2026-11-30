/**
 * lykillApi.dots -- the fingertip dots' commands: the Ergonomics card's Offsets switch, a press on a dot, the DOF card's
 * step and reset on the selected dot, and a read of every dot the viewport draws with its offset. Each is bound to the
 * store action the control itself calls (`setTipOverlayShown`, `selectTipDot`, `writeTipOffset`), nothing more.
 *
 *   dots on|off                 setTipOverlayShown (the card's Offsets switch; off lets the selected dot go)
 *   dots                        the read: whether shown, the selected dot, each drawn dot's half, target, key, point in
 *                               the half frame (the dot's own lift over its key) and its offset in mm (spread, setback,
 *                               height; an extended column's link), and every offset the project holds
 *   pickDot <side> <target>     selectTipDot (a press on the dot: the rest of the selection let go); `pickDot none`
 *                               lets it go
 *   dot <dx> <dy> <dz>          the DOF card's step on the selected dot, mm along the hand's own axes before its tent
 *                               (x sideways, y along the columns, z up), as the card and the gizmo write it
 *   dot reset x|y|z             the card's Reset on that axis of the selected dot
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useKeyboardStore } from '@/stores/keyboardStore';
import { activeTipDotOf, type SelectedTipDot } from '@/types/keyboardTypes.tipDots';
import type { TipOffsetMm, TipTarget } from '@/types/lykillSkra';
import { isExtendedColumn } from '@/types/keyboardTypes.anatomicalColumn';
import { tipOffsetOf } from '@/components/viewport/boardWellPose';
import { readShownKeyPoses, tipDotPointOf, tipOffsetMovedBy, writeTipOffset } from '@/components/viewport/SelectionGizmo';
import { DOT_CLEAR_MM } from '@/components/viewport/KeyboardCanvas/KeyboardCanvas.tipDots';
import type { CommandOutcome } from './lykillApi.types';

const DIGITS: readonly TipTarget[] = ['pointer', 'middle', 'ring', 'pinky', 'thumb'];

function isTipTarget(text: string): text is TipTarget {
  return DIGITS.includes(text as TipTarget) || isExtendedColumn(text);
}

function isSide(text: string): text is 'left' | 'right' {
  return text === 'left' || text === 'right';
}

/** A target's offset with an extended column's link (null for a digit). */
function offsetReadOf(target: TipTarget): { offset: TipOffsetMm; linked: boolean | null } {
  const offsets = useKeyboardStore.getState().tipOffsets;
  const linked = isExtendedColumn(target) ? offsets.extended[target]?.linked ?? true : null;
  return { offset: tipOffsetOf(offsets, target), linked };
}

function dotsNow(): CommandOutcome {
  const k = useKeyboardStore.getState();
  const shown = readShownKeyPoses();
  const liftMm = k.hRef + DOT_CLEAR_MM;
  const drawn = shown
    ? ([['left', shown.leftNodes], ['right', shown.rightNodes]] as const).flatMap(([side, nodes]) =>
      nodes.filter((n) => n.tipDot !== undefined).map((n) => {
        const p = tipDotPointOf(n, liftMm);
        return { side, target: n.tipDot!, keyId: n.keyId, point: [p.x, p.y, p.z], ...offsetReadOf(n.tipDot!) };
      }))
    : null;
  return {
    shown: k.tipOverlayShown, offsetsEnabled: k.offsetsEnabled, selected: activeTipDotOf(k), selectedTipDot: k.selectedTipDot,
    liftMm, drawn, offsets: k.tipOffsets,
  };
}

function selectedDotOrError(): SelectedTipDot | { error: string } {
  const active = activeTipDotOf(useKeyboardStore.getState());
  return active ?? { error: 'no fingertip dot is selected (pickDot <side> <target> with the dots shown)' };
}

export const DOTS_COMMANDS: Record<string, (args: string[]) => CommandOutcome | Promise<CommandOutcome>> = {
  dots: (args) => {
    if (args.length === 0) return dotsNow();
    if (args.length !== 1 || (args[0] !== 'on' && args[0] !== 'off')) return { error: 'dots takes on, off or nothing' };
    useKeyboardStore.getState().setTipOverlayShown(args[0] === 'on');
    return dotsNow();
  },
  pickDot: (args) => {
    if (args.length === 1 && args[0] === 'none') {
      useKeyboardStore.getState().selectTipDot(null);
      return dotsNow();
    }
    const [side, target] = args;
    if (args.length !== 2 || side === undefined || target === undefined || !isSide(side) || !isTipTarget(target)) {
      return { error: 'pickDot takes <left|right> <pointer|middle|ring|pinky|thumb|an extended column: xpi, xpo, xpi1, xpo1, ...>, or none' };
    }
    const k = useKeyboardStore.getState();
    if (!k.tipOverlayShown) return { error: 'the dots are not shown (dots on)' };
    k.selectTipDot({ side, target });
    return dotsNow();
  },
  dot: (args) => {
    const selected = selectedDotOrError();
    if ('error' in selected) return selected;
    if (args.length === 2 && args[0] === 'reset') {
      const axis = ['x', 'y', 'z'].indexOf(args[1] ?? '');
      if (axis < 0) return { error: 'dot reset takes x, y or z' };
      const { offset } = offsetReadOf(selected.target);
      writeTipOffset(selected.target, {
        spreadMm: axis === 0 ? 0 : offset.spreadMm, setbackMm: axis === 1 ? 0 : offset.setbackMm, heightMm: axis === 2 ? 0 : offset.heightMm,
      });
      return dotsNow();
    }
    const delta = args.map(Number);
    if (args.length !== 3 || delta.some((v) => !Number.isFinite(v))) return { error: 'dot takes <dx> <dy> <dz> in mm, or reset x|y|z' };
    const [dx, dy, dz] = delta as [number, number, number];
    writeTipOffset(selected.target, tipOffsetMovedBy(offsetReadOf(selected.target).offset, [dx, dy, dz], selected.side));
    return dotsNow();
  },
};
