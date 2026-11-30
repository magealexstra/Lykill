/**
 * KeyboardCanvas.validation.nodeLines -- the bar's lines read off a half's key nodes and the board's assignment: the
 * gaps the Hand Pose needs filled, keys with an unknown keycap profile or socket, and encoder keys naming no part.
 *
 * The public API is re-exported from `index.ts`.
 */

import { type KeyboardState } from '@/stores/keyboardStore';
import { isKnownKeycapProfile, resolveKeyPart } from '../../keyModels/keyModels.keyPart';
import type { AssignmentGap } from '@/data/boardLoader.assignmentNeeds';
import type { KeyNode } from '@/types/keyboardTypes';
import { halfName } from '../../validation/halfName';
import { type CaseFailure } from '../../validation/types';
import { keyKeepOutBox } from '../../shell/shellKeepOut';

/** The bar's line for a piece of the assignment the Hand Pose needs of a flat hand and the user has not made yet: what
 * is missing and where to set it, the keys it is about lit. */
export function flatPoseGapFailure(gap: AssignmentGap): CaseFailure {
  return { kind: 'assignment_gap', message: `${gap.line}. It is shown flat`, keyIds: gap.keyIds };
}

/** The bar's line for what a welled board's assignment lacks (`assignmentGapsNamedOf`), the keys it is about lit: a
 * key in no group red, standing where the flat layout puts it; a hand's missing primary thumb key as the incomplete
 * assignment it is, its cluster on the half's origin with its keys held where they stood; a column's home key or the
 * pointer column amber, the pose deriving it. */
export function assignmentGapFailure(gap: AssignmentGap): CaseFailure {
  if (gap.check === 'assigned-once') {
    const one = gap.keyIds.length === 1;
    return { kind: 'key_no_group', message: `${gap.line}. ${one ? 'It stands' : 'They stand'} where the flat layout puts ${one ? 'it' : 'them'}`, keyIds: gap.keyIds };
  }
  if (gap.missing === 'primaryThumb') {
    return { kind: 'assignment_gap', message: `${gap.line}. The cluster stands on the half's origin, not the thumb tip: its keys hold their place until a primary is named`, keyIds: gap.keyIds };
  }
  const derived = gap.check === 'home-keys'
    ? 'The pose takes its home at the hand\'s homing row'
    : 'The pose places the pointer one column from its neighbours\' home keys';
  return { kind: 'assignment_derived', message: `${gap.line}. ${derived}`, keyIds: gap.keyIds };
}

/** The bar's lines for the keys of a half whose keycap profile is not one of the app's: one line a profile, the profile
 * and the keys named, which it lights. Such a key is drawn with no cap (`resolveKeyPart`'s `capRefusal`). */
export function unknownCapProfileFailures(
  side: 'left' | 'right',
  nodes: readonly KeyNode[],
  board: { switchType: KeyboardState['switchType']; socketVariant: string; keycapProfile: KeyboardState['defaultKeycapProfile'] },
): CaseFailure[] {
  const keysOfProfile = new Map<string, string[]>();
  for (const node of nodes) {
    const part = resolveKeyPart(node, board);
    if (part.kind !== 'switch' || isKnownKeycapProfile(part.keycapProfile)) continue;
    keysOfProfile.set(part.keycapProfile, [...(keysOfProfile.get(part.keycapProfile) ?? []), node.keyId]);
  }
  return [...keysOfProfile].map(([profile, keyIds]) => ({
    kind: 'cap_unknown_profile' as const,
    message: `${halfName(side)}: no cap is drawn on ${keyIds.join(', ')}, whose keycap profile "${profile}" is not one of the app's`,
    keyIds,
  }));
}

/** The bar's lines for the keys of a half whose socket the catalog does not know (`keyKeepOutBox`'s `refusal`): one
 * line a refusal, the keys named, which it lights. */
export function unknownSocketFailures(
  side: 'left' | 'right', nodes: readonly KeyNode[], board: { switchType: KeyboardState['switchType']; socketVariant: string },
): CaseFailure[] {
  const keysOfRefusal = new Map<string, string[]>();
  for (const node of nodes) {
    const refusal = keyKeepOutBox(node, board.switchType, board.socketVariant).refusal;
    if (refusal !== null) keysOfRefusal.set(refusal, [...(keysOfRefusal.get(refusal) ?? []), node.keyId]);
  }
  return [...keysOfRefusal].map(([refusal, keyIds]) => ({
    kind: 'socket_unknown' as const,
    message: `${halfName(side)}: ${keyIds.join(', ')}: ${refusal}`,
    keyIds,
  }));
}

/** The bar's line for the encoder keys of a half that name no part: one line, the keys named, which it lights. Such a
 * key is drawn as a plain switch (`isRotaryKey` reads the part only). */
export function encoderNoPartFailures(side: 'left' | 'right', nodes: readonly KeyNode[]): CaseFailure[] {
  const keyIds = nodes.filter((node) => node.kind === 'encoder' && node.part === undefined).map((node) => node.keyId);
  if (keyIds.length === 0) return [];
  return [{
    kind: 'encoder_no_part',
    message: `${halfName(side)}: ${keyIds.join(', ')} ${keyIds.length === 1 ? 'is an encoder key that names' : 'are encoder keys that name'} no rotary part, so ${keyIds.length === 1 ? 'it is' : 'they are'} drawn as a switch`,
    keyIds,
  }];
}
