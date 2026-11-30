/**
 * How a keycap reads for the state its key is in: the cap body's colour, the emissive glow's colour and
 * intensity, and the legend colours. One rule for all of them, in the key palette's colours
 * (`keyModels.paletteTokens.ts`), never a literal:
 *
 *   assign role > selected > secondary > colliding > clearance deficit > thin web > thumb > default; an accepted
 *   caution's faint mark glows on a cap no other state colours.
 *
 * Secondary (a row, column or cluster member) outranks colliding for
 * the BODY colour, so every row or column crossing a colliding pair still reads as fully highlighted; a colliding
 * key that is also secondary still glows red on top of the secondary body (the emissive channel puts colliding
 * first).
 *
 * A clearance deficit (two keys closer than the safety buffer without touching) is a
 * clear amber cap, body and emissive both: a faint amber glow over a navy cap mixes to a
 * grey-tan and reads as nothing. A deficit never paints over a selected, secondary or colliding key: those keep
 * their own colours, so the selection cue stays visible and a collision stays red.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { AssignKeyRole } from '@/components/studio/edit/EditAssign.work';
import type { KeyPaletteTokens } from './keyModels.paletteTokens';

interface KeyCapState {
  /** The key's role while the Assign panel shows, `null` otherwise (`useAssignKeyRole`). */
  assignRole: AssignKeyRole | null;
  isSelected: boolean;
  /** A member of the secondary selection (a row, column or cluster scope). */
  isSecondarySelected: boolean;
  isColliding: boolean;
  isClearanceDeficit: boolean;
  isThinWeb: boolean;
  /** A body of the accepted caution whose card the pointer is over (`acceptedCautions.store.ts`): a faint glow of the
   * deficit colour on the cap as it is, under every other state. */
  isAcceptedMark?: boolean;
  isThumb: boolean;
}

/** The faint glow an accepted caution's key wears while its card is hovered. */
const ACCEPTED_MARK_INTENSITY = 0.25;

interface KeyCapAppearance {
  bodyColor: string;
  emissiveColor: string;
  emissiveIntensity: number;
  legendColor: string;
}

/** The assignment roles that paint a key (the others, `unassigned` and none, leave it drawn as usual). */
const ASSIGN_ROLE_TOKEN = {
  primary: 'assignPrimary',
  home: 'assignHome',
  armed: 'assignArmed',
  assigned: 'assignAssigned',
} as const satisfies Partial<Record<AssignKeyRole, keyof KeyPaletteTokens>>;

type AssignPaintedRole = keyof typeof ASSIGN_ROLE_TOKEN;

export function isAssignPainted(role: AssignKeyRole | null): role is AssignPaintedRole {
  return role !== null && role in ASSIGN_ROLE_TOKEN;
}

export function resolveKeyCapAppearance(state: KeyCapState, tokens: KeyPaletteTokens): KeyCapAppearance {
  const { assignRole, isSelected, isSecondarySelected, isColliding, isClearanceDeficit, isThinWeb, isAcceptedMark = false, isThumb } = state;

  const assignColor = isAssignPainted(assignRole) ? tokens[ASSIGN_ROLE_TOKEN[assignRole]] : undefined;

  const isDeficitCap = isClearanceDeficit && !isSelected && !isSecondarySelected && !isColliding;

  const bodyColor = assignColor
    ? assignColor
    : isSelected
    ? tokens.selected
    : isSecondarySelected
    ? tokens.selected
    : isColliding
    ? tokens.colliding
    : isDeficitCap
    ? tokens.deficit
    : isThinWeb
    ? tokens.thinWeb
    : isThumb
    ? tokens.thumb
    : tokens.default;

  // Emissive channel: selected, then colliding (even over secondary, so a colliding key that is also secondary still reads both),
  // then the amber deficit cap, then thin web, then secondary. A deficit key glows its own amber at 0.3 so
  // the cap stays amber in shadow rather than going muddy; the glow is the cap's own colour, never a second hue
  // mixed over a different body (that mix is what read grey). A key that is only secondary and in deficit keeps
  // the secondary blue (`isDeficitCap` is false for it).
  const emissiveColor = assignColor
    ? assignColor
    : isSelected
    ? tokens.selectedEmissive
    : isColliding
    ? tokens.collidingEmissive
    : isDeficitCap
    ? tokens.deficit
    : isThinWeb
    ? tokens.thinWeb
    : isSecondarySelected
    ? tokens.selectedEmissive
    : isAcceptedMark
    ? tokens.deficit
    : tokens.default;

  const emissiveIntensity = assignColor
    ? (assignRole === 'assigned' ? 0.0 : 0.35)
    : isSelected
    ? 0.15
    : isColliding
    ? 0.4
    : isDeficitCap
    ? 0.3
    : isThinWeb
    ? 0.65
    : isSecondarySelected
    ? 0.15
    : isAcceptedMark
    ? ACCEPTED_MARK_INTENSITY
    : 0.0;

  // The white legend is 2.1:1 on the amber cap, the dark one 6.8:1 (a white legend on saturated yellow washes out). Every other state keeps its light legends. The assignment's bright roles (home, primary) take a dark
  // legend the same way; its other roles keep the light one.
  const hasDarkLegend = assignColor ? assignRole === 'home' || assignRole === 'primary' : isDeficitCap;
  const darkLegend = assignColor ? tokens.assignLegend : tokens.deficitLegend;
  const legendColor = hasDarkLegend ? darkLegend : tokens.legend;
  return { bodyColor, emissiveColor, emissiveIntensity, legendColor };
}
