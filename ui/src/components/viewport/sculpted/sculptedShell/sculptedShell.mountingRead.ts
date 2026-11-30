/**
 * sculptedShell.mountingRead.ts -- what the mounting stage reads (the bosses as one group, and the baseplate), and how
 * far it stands from what a kept mounting was built for: the measure the screen's build keeps the bosses and the
 * baseplate under (`sculptedEdits.rebuild.ts`).
 *
 * What the stage reads, each as it reads it (`sculptedShell.mounting.ts`, `sculptedWalls.bosses.ts`):
 *   - its key, to the letter: the joint and the baseplate's inputs, the half, the switch, the parts on the walls and
 *     their seats (a part is data to the stage: its box, its band's section, its seat);
 *   - the walls. Kept walls stand as far from their own inputs as their stage says (`wallsMovedMm`). Walls built again
 *     are another object, and the stage reads of them: the lip's two rings (index for index), the floor and the
 *     baseplate's top, the screw rule's anchors on the free ridge ring (the same ones, each a little off: a band corner
 *     that crosses the rule's angle, or an encoder that leaves the band, is another set), and the shell where the
 *     placement reads it (its skins' faces);
 *   - where the placement reads the walls, the plate and the keys' boxes (`WallBossPlan.reads`): under the highest face
 *     it read, and not deeper inside the ridge ring than a column can stand with its clearances. A changed triangle
 *     there must be the same triangle a little off (`movedWhereRead`); one further in, or higher, is not read;
 *   - the sockets: each one's keep-out tiers and the switch's own extent (a part set in the faceplate, its own band and
 *     body), held in a ball round its origin. A socket
 *     that moved less than the tolerance is within it; one that moved more must stand, before and after, with its ball
 *     clear of where the placement reads.
 * The feet stand at the bosses, so they move with them and are not read apart.
 *
 * Pure arithmetic on plain data: no kernel call.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Vec2 } from 'manifold-3d';
import { switchGeometrySpecOf } from '@/data/switchGeometry';
import type { SocketCriticalPoints3D } from '../../shell/socketSolid';
import { keepOutTiersOf, keyKeepOutBox } from '../../shell/shellKeepOut';
import { screwAnchorsOnLoop, type ScrewRuleInput } from '../../shell/shellScrews';
import { meshDifference, movedWhereRead, SCREEN_KEEP_MM, type TriangleInReach } from '../sculptedEdits';
import type { SculptedPlateResult } from '../sculptedPlate';
import type { SocketPlaceholderBoard } from '../sculptedPlate/sculptedPlate.band';
import type { SculptedWallsResult } from '../sculptedWalls';
import { distanceToLoop, insideLoop } from '../../shell/outline2d';
import { screwEncodersOf, type SculptedMountingResult } from './sculptedShell.mounting';
import { socketMovedMm } from './sculptedShell.wallsRead';
import { keyKeepOutPlans } from './sculptedShell.partRoom';

/** What one build's mounting stage reads. */
export interface MountingRead {
  /** The stage's key. */
  key: string;
  plate: SculptedPlateResult;
  sockets: SocketCriticalPoints3D[];
  board: SocketPlaceholderBoard;
  walls: SculptedWallsResult;
}

const dist2 = (a: ArrayLike<number>, b: ArrayLike<number>): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** What a socket is to the mounting, apart from where it stands: its key, its hand, the part it mounts. */
const partOf = (s: SocketCriticalPoints3D): string => JSON.stringify([s.keyId, s.isThumb, s.kind ?? null, s.part ?? null, s.socket ?? null]);

/** The radius of a ball round a socket's origin that holds its keep-out's tiers and its switch's own extent (flange,
 * cutout, the stem's height, the base and its pins), mm. A part set in the faceplate (its own band) is sized by its own
 * keep-out, its band and its body (`keyKeepOutPlans`), never a switch's. */
function keepOutBallMm(s: SocketCriticalPoints3D, board: SocketPlaceholderBoard): number {
  if (s.ownBand) {
    const o = s.worldPosition;
    let own = 0;
    for (const plan of keyKeepOutPlans([s], board)) {
      for (const p of plan.polygon) own = Math.max(own, Math.hypot(p.x - o.x, p.y - o.y, o.z - plan.bottomZ));
    }
    return own;
  }
  const spec = switchGeometrySpecOf(board.switchType);
  let radius = Math.hypot(
    Math.max(spec.flangeWidthXMm, spec.cutoutWidthXMm) / 2,
    Math.max(spec.flangeLengthYMm, spec.cutoutLengthYMm) / 2,
    Math.max(spec.stemHeightAtRestAbovePlateMm, spec.housingBottomOffsetBelowPlateMm + spec.solderPinDepthBelowPcbMm),
  );
  for (const tier of keepOutTiersOf(keyKeepOutBox(s, board.switchType, board.socketVariant))) {
    radius = Math.max(radius, Math.hypot(tier.halfXMm, tier.halfYMm, tier.bottomMm));
  }
  return radius;
}

type ScrewAnchors = ReturnType<typeof screwAnchorsOnLoop>['anchors'];
/** Each ridge ring's screw anchors by what else the rule read: a kept ring is compared frame after frame of a drag, so
 * its anchors are worked out once. */
const anchorsOfRing = new WeakMap<Vec2[], Map<string, ScrewAnchors>>();

/** The screw rule's anchors on a free ridge ring, with the boss's width, the half's encoders and the count asked. */
function ringAnchors(ring: Vec2[], input: ScrewRuleInput): ScrewAnchors {
  let byInput = anchorsOfRing.get(ring);
  if (!byInput) { byInput = new Map(); anchorsOfRing.set(ring, byInput); }
  const inputKey = JSON.stringify(input);
  let anchors = byInput.get(inputKey);
  if (!anchors) { anchors = screwAnchorsOnLoop(ring, input).anchors; byInput.set(inputKey, anchors); }
  return anchors;
}

/** How deep inside `ring` each point asked stands, mm (negative: outside it), each place worked out once. */
function depthInside(ring: Vec2[]): (x: number, y: number) => number {
  const known = new Map<number, Map<number, number>>();
  return (x, y) => {
    let row = known.get(x);
    if (!row) { row = new Map<number, number>(); known.set(x, row); }
    const hit = row.get(y);
    if (hit !== undefined) return hit;
    const p: Vec2 = [x, y];
    const depth = insideLoop(ring, p) ? distanceToLoop(ring, p) : -distanceToLoop(ring, p);
    row.set(y, depth);
    return depth;
  };
}

/** How many times a triangle that is neither plainly read nor plainly deep enough is cut in four and asked again. */
const DEEP_SPLITS = 5;

/** Whether the boss placement reads a triangle (see the header): some of it under `topZ`, and not all of it deeper
 * inside `ring` than `inwardMm`. A triangle is all deeper when its corners are, by six tenths of its longest side more
 * (no point of a triangle is further than that from its nearest corner); one whose corners are deep enough but not by
 * that much is cut in four and each piece asked, a few times, and then counts as read. */
function bossReach(ring: Vec2[], reads: { topZ: number; inwardMm: number }): TriangleInReach {
  const depth = depthInside(ring);
  const least = reads.inwardMm + SCREEN_KEEP_MM;
  const deep = (a: Vec2, b: Vec2, c: Vec2, splits: number): boolean => {
    const shallowest = Math.min(depth(a[0], a[1]), depth(b[0], b[1]), depth(c[0], c[1]));
    if (shallowest <= least) return false;
    if (shallowest > least + 0.6 * Math.max(dist2(a, b), dist2(b, c), dist2(c, a))) return true;
    if (splits === 0) return false;
    const ab: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], bc: Vec2 = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2], ca: Vec2 = [(c[0] + a[0]) / 2, (c[1] + a[1]) / 2];
    return deep(a, ab, ca, splits - 1) && deep(ab, b, bc, splits - 1) && deep(ca, bc, c, splits - 1) && deep(ab, bc, ca, splits - 1);
  };
  return (v, a, b, c) => {
    if (Math.min(v[3 * a + 2], v[3 * b + 2], v[3 * c + 2]) > reads.topZ) return false;
    return !deep([v[3 * a], v[3 * a + 1]], [v[3 * b], v[3 * b + 1]], [v[3 * c], v[3 * c + 1]], DEEP_SPLITS);
  };
}

/**
 * How far what the mounting stage reads now (`now`) stands from what `kept` was built for (`builtFor`), mm: `Infinity`
 * where something it reads is not the same thing a little off (see the header). `wallsMoved` is how far the walls in
 * hand stand from what they were built for (0 for walls built for exactly these inputs).
 */
export function mountingMovedMm(
  builtFor: MountingRead,
  now: MountingRead,
  kept: SculptedMountingResult | null,
  wallsMoved: number,
  say?: (why: string) => void,
): number {
  /** Past the tolerance, and why (the build's log names it). */
  const past = (why: string): number => { say?.(why); return Infinity; };
  if (!kept || builtFor.key !== now.key) return past('the joint, the baseplate\'s inputs or a part\'s seat changed');
  const lipBefore = builtFor.walls.lip, lip = now.walls.lip;
  if (!lipBefore || !lip) return past('the walls have no lip');
  let moved = 0;
  /** Takes one more measure; false once the mounting is past the tolerance. */
  const within = (mm: number): boolean => { moved = Math.max(moved, mm); return moved < SCREEN_KEEP_MM; };
  if (!within(wallsMoved)) return past('the walls moved past the tolerance');

  const sa = builtFor.sockets, sn = now.sockets;
  if (sa.length !== sn.length || sa.some((s, k) => partOf(s) !== partOf(sn[k]))) return past('the sockets are other sockets');
  if (JSON.stringify(builtFor.board) !== JSON.stringify(now.board)) return past('the board\'s switch or socket changed');
  const plan = kept.bosses;
  const reach = bossReach(lip.ridgeRing, plan.reads);

  // ---- walls built again: the foot the bosses stand against, the screw rule on it, the shell where it is read
  if (now.walls !== builtFor.walls) {
    if (lipBefore.ridgeRing.length !== lip.ridgeRing.length || lipBefore.innerRing.length !== lip.innerRing.length) return past('the lip\'s rings have other points');
    for (let i = 0; i < lip.ridgeRing.length; i++) if (!within(dist2(lipBefore.ridgeRing[i], lip.ridgeRing[i]))) return past(`the ridge ring moved past the tolerance at point ${i}`);
    for (let i = 0; i < lip.innerRing.length; i++) if (!within(dist2(lipBefore.innerRing[i], lip.innerRing[i]))) return past(`the inner ring moved past the tolerance at point ${i}`);
    if (!within(Math.abs(lipBefore.baseplateTopZ - lip.baseplateTopZ)) || !within(Math.abs(builtFor.walls.floorZ - now.walls.floorZ))) return past('the floor moved past the tolerance');
    // The stage's own rule call (`sculptedShell.mounting.ts`) also takes the taken spans out, which need the parts' boxes
    // and bands' sections (`avoid`) in the build frame; this read does not carry them, and carrying them would add a
    // rebuild trigger the keep decision lacks. So the rule runs here on the free ring, the spans moving only with it.
    // The rule's own other inputs: the boss's width the plan was built with, each half's encoders as its sockets stand,
    // and the count the plan was built to (asking it again adds nothing past it).
    const ruleOn = (sockets: readonly SocketCriticalPoints3D[]): ScrewRuleInput => ({ bossWidthMm: plan.screwCount.bossWidthMm, encoders: screwEncodersOf(sockets), askedCount: plan.minCount });
    const anchorsBefore = ringAnchors(lipBefore.ridgeRing, ruleOn(sa)), anchors = ringAnchors(lip.ridgeRing, ruleOn(sn));
    if (anchorsBefore.length !== anchors.length) return past('the screw rule gives another count');
    for (let i = 0; i < anchors.length; i++) {
      const a = anchorsBefore[i], b = anchors[i];
      if (a.reason !== b.reason || !within(Math.hypot(a.x - b.x, a.y - b.y))) return past(`the screw rule's anchor ${i} moved past the tolerance`);
    }
    const shell = meshDifference(builtFor.walls.mesh, now.walls.mesh);
    if (!shell || !within(movedWhereRead(shell, reach, SCREEN_KEEP_MM))) return past('the shell where the bosses read it is not the same faces a little off');
  }

  // ---- the plate, where a column's gap to it is read
  if (builtFor.plate.mesh !== now.plate.mesh) {
    const plate = meshDifference(builtFor.plate.mesh, now.plate.mesh);
    if (!plate || !within(movedWhereRead(plate, reach, SCREEN_KEEP_MM))) return past('the plate where the bosses read it is not the same faces a little off');
  }

  // ---- the sockets' keep-outs: within the tolerance, or clear of where the placement reads
  const depth = depthInside(lip.ridgeRing);
  for (let k = 0; k < sn.length; k++) {
    const ball = keepOutBallMm(sn[k], now.board);
    const mm = socketMovedMm(sa[k], sn[k], ball);
    if (mm < SCREEN_KEEP_MM) { within(mm); continue; }
    for (const s of [sa[k], sn[k]]) {
      const o = s.worldPosition;
      const clear = o.z - ball > plan.reads.topZ || depth(o.x, o.y) > plan.reads.inwardMm + SCREEN_KEEP_MM + ball;
      if (!clear) return past(`${sn[k].keyId} moved past the tolerance and its keep-out stands where the bosses read`);
    }
  }
  if (moved >= SCREEN_KEEP_MM) return past('a socket moved past the tolerance');

  return moved;
}
