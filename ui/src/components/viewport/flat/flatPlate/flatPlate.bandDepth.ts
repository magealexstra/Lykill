/**
 * flatPlate.bandDepth.ts -- EACH SOCKET BY ITS MOUNTING RULE (`socketSolid.mounting.ts`). The slab is
 * extruded at the board socket's band height (`plateHeightMm`: the keys' socket, 4.70 on the MX `mx` socket). Round
 * each socket the plate's underside stands where the socket's rule puts it (`socketPlateMeetOf`):
 *   - TOP FACE DOWN (every key socket, the power switches, the joystick, the EC11's and the WH148's hand-wired sockets)
 *     and BAND TOP (the KY-040): the plate covers the socket by its own thickness, never past the limit; a socket
 *     whose limit is shallower than the plate (the EC11 PCB socket's 4.0 in a 4.70 plate) takes a POCKET from below up
 *     to it, and the rest of a deeper one hangs below the plate: no boss.
 *   - BOTTOM UP (the EC11 PCB socket on a PCB board): the socket's bottom face is on the plate's bottom face (it stands
 *     there by its own seat); the plate is its own thickness round it, its hole the socket's width through.
 *   - BAND-DEPTH BOSS (kept for a flag to choose): a socket deeper than the plate takes the plate thickened under it
 *     down to its band's bottom, a LOCAL BOSS; a shallower one a pocket.
 * The plate's top stays one plane; a socket is never modified, the plate adapts round it.
 *
 * The pocket and the boss take the rim's shape (`flatPlate.rim.ts`): level at the underside's depth for
 * `RIM_TAPER_START_MM` out of the socket's footprint, then `RIM_TAPER_SLOPE` (45 degrees) to the plate's underside. The
 * boss is that frustum under the underside with the footprint's hole run through it, so the socket's opening stays open
 * and the plate's genus is the same; the pocket is the frustum taken out from the depth down past the underside. Each
 * is held inside the walls' inner face (the outline less the wall's thickness), so the plate's edge still rests flat on
 * the wall's top.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { CrossSection, Manifold, ManifoldToplevel, Vec2 } from 'manifold-3d';
import type { PartMountingOnBoard } from '@/data/peripheralCatalog.part';
import { disposeAll, normalizeCcw, offsetRound } from '../../shell/outline2d';
import { RIM_TAPER_SLOPE, RIM_TAPER_START_MM } from '../../shell/shellRim';
import { MOUNTING_RULE_NAMES, socketPlateMeetOf, type SocketPlateMeet } from '../../shell/socketSolid';
import { FLAT_PLATE_SOCKET_SEAM_INTERFERENCE_MM } from './flatPlate.types';
import { grownRing } from './flatPlate.rim';

type P = { x: number; y: number };

/** One socket's footprint in plan (the plate's hole for it), its band's height, its rule and its faces' heights, mm. */
export interface SocketBandDepth {
  keyId: string;
  footprint: readonly P[];
  depthMm: number;
  /** The socket's rule as the board takes it; absent: a key socket, top face down to its band. */
  mounting?: PartMountingOnBoard;
  /** Its top face's and its bottom face's z (its collar's top and bottom). */
  topZMm: number;
  bottomZMm: number;
}

/** A band deeper or shallower than the plate by less than this is the plate's own, mm. */
const BAND_DEPTH_TOLERANCE_MM = 1e-3;

/** How far a boss reaches up into the slab, mm, so its top is no face of the slab's underside. */
const BOSS_INTO_SLAB_MM = 0.05;

/** How far a pocket runs past the plate's lowest underside, mm, so no cutter face lies on it. */
const POCKET_BELOW_MM = 1;

/** How far the walls' inner region runs past the plate's top and the deepest band, mm. */
const REGION_PAST_MM = 1;

/** The plate's build with each socket by its rule, and what was built for them. */
export interface BandDepthResult {
  /** The body with the bosses and pockets; `null` where every socket meets the plate at its own height (the body as it is). */
  solid: Manifold | null;
  /** A line for each socket that names its rule (a part's) or meets the plate off its height: its rule, its faces and
   * the plate's cover, and the boss or pocket built for it. */
  lines: string[];
}

const mm = (v: number): string => v.toFixed(2);
const z = (v: number): string => v.toFixed(3);

/** The line of socket `s` under `meet` in a plate `h` thick, its top at `top` (see `BandDepthResult.lines`). */
function meetLine(s: SocketBandDepth, meet: SocketPlateMeet, top: number, h: number): string {
  const name = `${s.keyId}: ${MOUNTING_RULE_NAMES[meet.rule]}`;
  const built = meet.undersideDepthMm > h + BAND_DEPTH_TOLERANCE_MM ? `a boss ${mm(meet.undersideDepthMm - h)} mm under the underside`
    : meet.undersideDepthMm < h - BAND_DEPTH_TOLERANCE_MM ? `a pocket ${mm(h - meet.undersideDepthMm)} mm up from the underside` : 'no boss, no pocket';
  switch (meet.rule) {
    case 'topFaceDown':
      return `${name}, its top face z ${z(s.topZMm)} on the plate's top z ${z(top)}: the plate covers it ${mm(meet.coverMm)} mm from that face down `
        + `(its limit ${mm(meet.limitMm ?? s.depthMm)}, the plate ${mm(h)}), the rest hangs below; ${built}`;
    case 'bandTop':
      return `${name}, its band's top z ${z(s.topZMm)} on the plate's top z ${z(top)}: the plate covers ${mm(meet.coverMm)} mm of its ${mm(s.depthMm)} mm band, `
        + `the socket over the band proud; ${built}`;
    case 'bottomUp':
      return `${name}, its bottom face z ${z(s.bottomZMm)} on the plate's bottom z ${z(top - h)}: the plate covers ${mm(meet.coverMm)} mm of its ${mm(s.depthMm)} mm band upward`
        + `${h > s.depthMm + BAND_DEPTH_TOLERANCE_MM ? `, the socket's width kept through the ${mm(h - s.depthMm)} mm over it` : ''}; ${built}`;
    case 'bandDepthBoss':
      return `${name}, its band ${mm(s.depthMm)} mm, the plate ${mm(h)}: ${built}`;
  }
}

/**
 * `body` (the plate's slab, top at `plateTopZMm`, underside at the band height `plateHeightMm` under it round the
 * sockets, and at `rimThicknessMm` past them) with each socket of `sockets` met by its rule (see the header): a pocket
 * under each the plate may not cover to its thickness, a boss under each band-depth boss socket deeper than the plate,
 * held inside `outer` less `wallThicknessMm`. The caller owns `body` and the result.
 */
export function withSocketBandDepths(mf: ManifoldToplevel, body: Manifold, input: {
  sockets: readonly SocketBandDepth[];
  plateTopZMm: number;
  plateHeightMm: number;
  rimThicknessMm: number;
  outer: readonly P[];
  wallThicknessMm: number;
}): BandDepthResult {
  const { plateTopZMm: top, plateHeightMm: h } = input;
  const met = input.sockets.filter((s) => s.footprint.length >= 3).map((s) => ({ s, meet: socketPlateMeetOf(s.mounting, s.depthMm, h) }));
  const lines = met.filter(({ s, meet }) => s.mounting !== undefined || Math.abs(meet.undersideDepthMm - h) > BAND_DEPTH_TOLERANCE_MM)
    .map(({ s, meet }) => meetLine(s, meet, top, h));
  const off = met.filter(({ meet }) => Math.abs(meet.undersideDepthMm - h) > BAND_DEPTH_TOLERANCE_MM);
  if (off.length === 0) return { solid: null, lines };
  const handles: Array<Manifold | CrossSection> = [];
  const keep = <T extends Manifold | CrossSection>(m: T): T => { handles.push(m); return m; };
  try {
    const deepest = Math.max(input.rimThicknessMm, ...off.map(({ meet }) => meet.undersideDepthMm));
    const inner = offsetRound(mf, normalizeCcw(input.outer.map((p) => [p.x, p.y] as Vec2)), -input.wallThicknessMm);
    const bottomZ = top - deepest - POCKET_BELOW_MM - REGION_PAST_MM;
    const region = inner.length
      ? keep(keep(keep(new mf.CrossSection(inner, 'Positive')).extrude(top + REGION_PAST_MM - bottomZ)).translate([0, 0, bottomZ]))
      : null;
    if (!region) throw new Error('flatPlate.bandDepth: the outline less the wall thickness holds no region');
    // Every socket's opening, as the section draws its hole, runs through every boss: a boss never floors a hole.
    const holes = offsetRound(mf, input.sockets.filter((s) => s.footprint.length >= 3).map((s) => normalizeCcw(s.footprint.map((p) => [p.x, p.y] as Vec2))), -FLAT_PLATE_SOCKET_SEAM_INTERFERENCE_MM);
    const through = keep(keep(keep(new mf.CrossSection(holes, 'Positive')).extrude(top + REGION_PAST_MM - bottomZ)).translate([0, 0, bottomZ]));
    const bosses: Manifold[] = [];
    const pockets: Manifold[] = [];
    for (const { s, meet } of off) {
      const depth = meet.undersideDepthMm;
      const bandZ = top - depth;
      const underZ = top - h;
      if (depth > h) {
        // The boss: level at the underside's depth for the start, rising at the slope into the slab.
        const rise = depth - h + BOSS_INTO_SLAB_MM;
        const frustum = keep(mf.Manifold.hull([
          ...grownRing(s.footprint, RIM_TAPER_START_MM, bandZ),
          ...grownRing(s.footprint, RIM_TAPER_START_MM + rise / RIM_TAPER_SLOPE, underZ + BOSS_INTO_SLAB_MM),
        ]));
        bosses.push(keep(keep(frustum.subtract(through)).intersect(region)));
      } else {
        // The pocket: from the underside's depth down past the plate's lowest underside, widening at the slope.
        const fall = input.rimThicknessMm - depth + POCKET_BELOW_MM;
        const frustum = keep(mf.Manifold.hull([
          ...grownRing(s.footprint, RIM_TAPER_START_MM, bandZ),
          ...grownRing(s.footprint, RIM_TAPER_START_MM + fall / RIM_TAPER_SLOPE, bandZ - fall),
        ]));
        pockets.push(keep(frustum.intersect(region)));
      }
    }
    const bossed = bosses.length ? keep(mf.Manifold.union([body, ...bosses])) : body;
    const solid = pockets.length ? bossed.subtract(keep(mf.Manifold.union(pockets))) : bossed.translate([0, 0, 0]);
    return { solid, lines };
  } finally {
    disposeAll(...handles);
  }
}
