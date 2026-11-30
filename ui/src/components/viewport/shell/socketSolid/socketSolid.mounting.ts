/**
 * socketSolid.mounting.ts -- THE MOUNTING RULES: how the plate meets a socket, by the rule its part's
 * folder flags (`PartMounting`, `peripheralCatalog.part.ts`; `mountingOnBoard`). Both engines read
 * the plate round a socket here: the flat plate's pocket or boss (`flatPlate.bandDepth.ts`), the sculpted plate's
 * placeholder for a part set in the faceplate (`sculptedPlate.band.ts`). A socket is never modified: the plate adapts.
 *
 * In the socket's frame its top face is z 0 (the band's face, the plate's top), its band below it to its band depth.
 *   - TOP FACE DOWN (a normal socket; a key socket that names no rule): the top face on the plate's top; the plate covers
 *     it from that face down by its own thickness, never past the limit (`limitMm`, else the band's depth); the rest
 *     hangs below. No boss: a plate thicker than the limit is pocketed from below up to it.
 *   - BAND TOP: the band's top on the plate's top, the socket over the band proud; the plate covers the band down by its
 *     thickness, never past the band.
 *   - BOTTOM UP: the socket's bottom face on the plate's bottom face, the plate covering its band upward by its
 *     thickness; a plate taller than the band keeps the socket's width (its hole) through the rest. No boss, no pocket.
 *   - BAND-DEPTH BOSS (kept for a flag to choose; no part takes it today): the plate held at the band's depth, a boss
 *     under a deeper band, a pocket under a shallower one.
 *   - PLATE THICKNESS (a part that goes through a wall, set in the faceplate: the TRRS, the MCUs, the hub, the USB-C
 *     breakouts): its connector face, its band's face, on the plate's top; the plate covers it from that face down by
 *     its own thickness, whatever the band's depth, and the rest hangs below. It meets the plate as a top face down
 *     socket whose limit is the plate's thickness: no boss, no pocket.
 *
 * Pure: no kernel, no store.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { PartMountingOnBoard, PartMountingRule } from '@/data/peripheralCatalog.part';

/** The rule a key socket takes when its key names none: a normal socket, top face down to its band. */
const KEY_SOCKET_MOUNTING: PartMountingOnBoard = { rule: 'topFaceDown' };

/** The rule the plate meets a socket by: a plate thickness socket meets it as a top face down one (see the header). */
export type PlateMeetRule = Exclude<PartMountingRule, 'plateThickness'>;

/** Each rule the plate meets a socket by, as the logs name it. */
export const MOUNTING_RULE_NAMES: Readonly<Record<PlateMeetRule, string>> = {
  topFaceDown: 'top face down', bandTop: 'band top', bottomUp: 'bottom up', bandDepthBoss: 'band-depth boss',
};

/** How the plate stands round one socket under its rule, mm. */
export interface SocketPlateMeet {
  rule: PlateMeetRule;
  /** How far under the plate's top the plate's underside stands round the socket: the plate's own thickness, less where
   * a limit stops it short (a pocket), more under a band-depth boss. */
  undersideDepthMm: number;
  /** How much of the socket's band the plate covers. */
  coverMm: number;
  /** The most the plate may cover: a top face down socket's limit, a band top's band; `null` where no limit stands. */
  limitMm: number | null;
}

/** How the plate `plateMm` thick meets a socket of band depth `bandMm` under `mounting` (see the header; a key socket
 * naming none, top face down to its band). */
export function socketPlateMeetOf(mounting: PartMountingOnBoard | undefined, bandMm: number, plateMm: number): SocketPlateMeet {
  const m = mounting ?? KEY_SOCKET_MOUNTING;
  switch (m.rule) {
    case 'bandDepthBoss':
      return { rule: m.rule, undersideDepthMm: bandMm, coverMm: bandMm, limitMm: null };
    case 'bottomUp':
      return { rule: m.rule, undersideDepthMm: plateMm, coverMm: Math.min(plateMm, bandMm), limitMm: null };
    case 'bandTop':
      return { rule: m.rule, undersideDepthMm: Math.min(plateMm, bandMm), coverMm: Math.min(plateMm, bandMm), limitMm: bandMm };
    case 'plateThickness':
      return { rule: 'topFaceDown', undersideDepthMm: plateMm, coverMm: Math.min(plateMm, bandMm), limitMm: plateMm };
    case 'topFaceDown': {
      const limitMm = m.limitMm ?? bandMm;
      const cover = Math.min(plateMm, limitMm, bandMm);
      return { rule: m.rule, undersideDepthMm: Math.min(plateMm, limitMm), coverMm: cover, limitMm };
    }
  }
}
