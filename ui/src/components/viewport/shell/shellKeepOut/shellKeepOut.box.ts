/**
 * shellKeepOut.box.ts -- the one keep-out under every key, both engines.
 *
 * THE KEEP-OUT is defined once, here, and it is the whole of what the case keeps from a key: both engines' height
 * floors, the bosses' planner, the plate's PCB columns (`socketKeepOutSolid`, the switch's tier; the aperture check
 * keeps its own switch envelope), the rim, the under-PCB floor and the MCU's room read it, and nothing else stands
 * beside it. In the socket's own frame, its top face at z 0, it is TIERS, each a rectangle in plan from the top face
 * down to its bottom (`SocketKeepOutBox`, `keepOutTiersOf`):
 *   - the SOCKET'S OWN BODY: its plan (`resolveSocketFootprintMm`, 18 x 18 mm on the stock MX socket) down to its own
 *     bottom, its scanned band's height (`SocketBandScan.heightMm`);
 *   - UNDER THE SWITCH, the switch's box: the switch's body in plan, down to 5 mm past the switch's base, its pins
 *     inside it (`switchKeepOutUnderPlate`, `data/switchGeometry.ts`), the base the socket's seat over the top face
 *     (`resolveSocketSeatAboveMm`: on the MX inset 1 mm under it, so its tier ends 1 mm deeper under the socket's top
 *     and where it always ends under the switch). The body and the base are THE CATALOG'S
 *     (the part's measured `dimensions.json`), never the socket model's opening and never a typed number. The pose's
 *     body under each key reads the same function (`boardWellPose.bodies.ts`);
 *   - a socket whose model HANGS BELOW ITS BAND (the band row's `belowMm`) adds its own tier, the band's plan down to
 *     the model's lowest point, on a key that mounts that socket and nowhere else. A socket that hangs nothing adds
 *     nothing.
 * The box's `bottomMm` is its deepest tier's, and that bottom may stand on the baseplate's top: no free space is kept
 * under it. Stock sockets: MX `mx` 18.00 x 18.00 to 4.70 and 14.00 x 14.00 to 10.00 (5.00 + 5); Choc V1
 * `direct_solder` 17.50 x 16.50 to 2.20 and 13.80 x 13.80 to 7.20 (2.20 + 5); Choc V2 `direct_solder` 18.00 x 18.00
 * to 2.20 and 14.00 x 14.00 to 7.50 (2.50 + 5).
 *
 * An encoder key on its own socket (flat engine only) has the rotary part's box in the switch box's place:
 * `encoderKeepOutBox`, 1 mm under the lowest point of the socket and the part together (a KY-040's board and its
 * breakout socket's bracket included), and its plan the union of the socket's, the part's and its board's outlines
 * (`encoderKeepOutPlan`): one tier.
 *
 * A switch key on its own socket (flat engine: another standard or another variant than the board's) has its own
 * switch box in the board switch box's place: `switchKeyKeepOutBox`, the tiers above for its own standard and
 * variant, its socket's tiers on its socket body's plan.
 *
 * A flat half's keep-out, every key's tiers at its pose: `halfKeepOutPrisms`.
 *
 * A socket's PLACEHOLDER PLAN: the plan of the box the sculpted plate builds each socket
 * from, its scanned band row (`sculptedPlate.band.ts`: MX `mx` 18.00 x 18.00, Choc V1 `direct_solder` 17.50 x 16.50).
 * The pose holds every pair's placeholder footprints `SOCKET_WEB_MIN_MM` apart in plan and the collisions bar names a
 * pair under it (`boardWellPose.footprint.ts`): `socketPlaceholderPlan` for the board's socket, `keyPlaceholderPlan`
 * for a key's own (a key naming its own part, a rotary key's socket).
 *
 * A SOCKET THE CATALOG DOES NOT KNOW (an id no socket folder declares, a standard none of its folders takes, a file
 * with no band row) is never filled in: its keep-out keeps no socket tier (nothing is kept out for a body that is not
 * known), its placeholder is its switch's body (`switchKeepOutUnderPlate`, the one body known under the key), and the
 * keep-out carries a refusal the collisions bar names it by (`SocketKeepOutBox.refusal`). The pose never throws.
 *
 * Engine-neutral: pure functions and constants, no store.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Manifold, ManifoldToplevel, Vec2 } from 'manifold-3d';
import { findSocketVariantOption, resolveSocketFootprintMm, resolveSocketSeatAboveMm } from '@/data/socketVariants';
import { SWITCH_TYPE_LABEL } from '@/data/boardSwitchStandard';
import type { SocketBandScan, SwitchType } from '@/types/keyboardTypes.catalogEnums';
import { resolveKeySocket, type KeyPartFields } from '../../keyModels/keyModels.keyPart';
import { resolveSocketModelPath } from '../../keyModels/keyModels.socketPaths';
import { switchKeepOutUnderPlate } from '@/data/switchGeometry';
import { socketBandParent } from '../socketSolid/socketSolid.band';
import { socketPlanLoopAt, toManifoldMat4 } from '../socketSolid/socketSolid.place';
import { socketTopFrameOf } from '../socketSolid/socketSolid.criticalPoints';
import type { SocketCriticalPoints3D, SocketPlanRect } from '../socketSolid/socketSolid.types';
import { normalizeCcw, toPolygons } from '../outline2d/outline2d.clipper';

/** A placeholder's plan in its socket's frame, centred: half its width on x and half its length on y, mm. */
export interface PlaceholderPlan {
  halfXMm: number;
  halfYMm: number;
}

const PLACEHOLDER_PLANS = new Map<string, PlaceholderPlan>();

/** The scanned band of the file at `path` among `band` rows, or `undefined`. */
export function bandRowAt(band: ReadonlyArray<SocketBandScan> | undefined, path: string): SocketBandScan | undefined {
  const file = (p: string): string => p.replace(/^\//, '');
  return band?.find((b) => file(b.path) === file(path));
}

/** The scanned band of the file `socketVariant` mounts on `switchType`, or `undefined`. A variant's files hold the
 * same band on both sides and LED orientations, so the left, auto file is read. */
function socketBandRow(switchType: SwitchType, socketVariant: string): SocketBandScan | undefined {
  return bandRowAt(findSocketVariantOption(socketVariant)?.band, resolveSocketModelPath(socketVariant, switchType, 'left', 'auto_hand'));
}

/** A band row's, or a switch body's, plan. */
const planOf = (row: { widthXMm: number; lengthYMm: number }): PlaceholderPlan => ({ halfXMm: row.widthXMm / 2, halfYMm: row.lengthYMm / 2 });

/** The placeholder plan of `socketVariant` on `switchType` (see the header). */
export function socketPlaceholderPlan(switchType: SwitchType, socketVariant: string): PlaceholderPlan {
  const key = `${switchType}|${socketVariant}`;
  let plan = PLACEHOLDER_PLANS.get(key);
  if (!plan) {
    plan = planOf(socketBandRow(switchType, socketVariant) ?? switchKeepOutUnderPlate(switchType));
    PLACEHOLDER_PLANS.set(key, plan);
  }
  return plan;
}

/** The placeholder plan of the socket `key` mounts (`resolveKeySocket`, as `sculptedPlate.band.ts` resolves it): its own
 * switch and variant over the board's, a rotary key its rotary socket's. */
export function keyPlaceholderPlan(key: Pick<KeyPartFields, 'part' | 'socket'>, switchType: SwitchType, socketVariant: string): PlaceholderPlan {
  const part = resolveKeySocket(key, { switchType, socketVariant });
  if (part.kind === 'rotary') {
    return planOf(bandRowAt(part.socket.band, part.socket.path) ?? switchKeepOutUnderPlate(switchType));
  }
  return socketPlaceholderPlan(part.switchType, part.socketVariant);
}

/** One tier of a keep-out in the socket's own frame (top face at z 0), centred on its axis, mm. */
export interface KeepOutTier {
  halfXMm: number;
  halfYMm: number;
  /** How far under the socket's top face the tier ends. */
  bottomMm: number;
}

/** A socket's keep-out in its own frame (see the header). */
interface SocketKeepOutBox {
  /** The socket's own body: its plan, down to its own bottom (its band's). `null` for a socket the catalog does not know. */
  socket: KeepOutTier | null;
  /** Under the switch: its body's plan, its pin box past its base (`switchKeepOutUnderPlate`). */
  switchBody: KeepOutTier;
  /** The socket's body hanging below its band: the band's plan, down to the model's lowest point. `null`: it hangs nothing. */
  hanging: KeepOutTier | null;
  /** How far under the socket's top face the keep-out ends: its deepest tier's bottom. */
  bottomMm: number;
  /** What the catalog lacks for a socket it does not know, the line the collisions bar names the key by (see the
   * header); `null` for a socket it knows. */
  refusal: string | null;
}

/** The keep-out of `socketVariant` on `switchType` (see the header); without a variant, the standard's own: its
 * stock socket's (`socketBandParent`, MX `mx`, Choc `direct_solder`). */
export function socketKeepOutBox(switchType: SwitchType, socketVariant: string = socketBandParent(switchType).socketVariant): SocketKeepOutBox {
  const underSwitch = switchKeepOutUnderPlate(switchType);
  // The switch's tier hangs from the switch's base, the socket's seat over the box's top face.
  const switchBody: KeepOutTier = {
    halfXMm: underSwitch.widthXMm / 2,
    halfYMm: underSwitch.lengthYMm / 2,
    bottomMm: underSwitch.bottomBelowPlateTopMm - resolveSocketSeatAboveMm(socketVariant),
  };
  const footprint = resolveSocketFootprintMm(socketVariant, switchType);
  const band = socketBandRow(switchType, socketVariant);
  if (!footprint || !band) {
    const lacks = footprint ? 'a band row' : 'a footprint or a band row';
    return {
      socket: null, switchBody, hanging: null, bottomMm: switchBody.bottomMm,
      refusal: `socket '${socketVariant}' on ${SWITCH_TYPE_LABEL[switchType]} has no ${lacks} in the catalog: nothing is kept out for its body and the pose holds its switch's body in its place`,
    };
  }
  const socket: KeepOutTier = { halfXMm: footprint.widthXMm / 2, halfYMm: footprint.lengthYMm / 2, bottomMm: band.heightMm };
  const hanging: KeepOutTier | null = band.belowMm > 0
    ? { halfXMm: band.widthXMm / 2, halfYMm: band.lengthYMm / 2, bottomMm: band.heightMm + band.belowMm }
    : null;
  return { socket, switchBody, hanging, bottomMm: Math.max(socket.bottomMm, switchBody.bottomMm, hanging?.bottomMm ?? 0), refusal: null };
}

/** The box's tiers: the socket's body where it is known, the switch's, and the hanging body where the socket hangs one. */
export function keepOutTiersOf(box: SocketKeepOutBox): KeepOutTier[] {
  return [box.socket, box.switchBody, box.hanging].filter((tier): tier is KeepOutTier => tier !== null);
}

/** The keep-out of the socket `key` mounts (`resolveKeySocket`): a switch key's own standard and variant over the
 * board's, so a hanging socket's tier stands on the keys that mount it and no other. A rotary key keeps the board's
 * standard's own box (the sculpted engine holds no rotary part's box), refused where its rotary socket has no band row
 * (its placeholder is then the switch's body). */
export function keyKeepOutBox(key: Pick<KeyPartFields, 'part' | 'socket'>, switchType: SwitchType, socketVariant: string): SocketKeepOutBox {
  const part = resolveKeySocket(key, { switchType, socketVariant });
  if (part.kind === 'switch') return socketKeepOutBox(part.switchType, part.socketVariant);
  const box = socketKeepOutBox(switchType);
  if (bandRowAt(part.socket.band, part.socket.path)) return box;
  return { ...box, refusal: `rotary socket '${part.socket.id}' has no band row in the catalog, so its placeholder is the switch's body` };
}

/** How far under a faceplate part's body (its lowest point, its socket's included) the floor stands, mm: the flat
 * engine's keep-out box reaches this far below it and the welled floor solve asks the same room. */
export const PART_FLOOR_CLEARANCE_MM = 1;

/** A plan loop in the key's frame, CCW, and how far under the plate's top it is kept out, mm. */
interface KeyKeepOutTier {
  planLoop: ReadonlyArray<{ x: number; y: number }>;
  bottomMm: number;
}

/** A key's keep-out box on its own socket (an encoder's, `encoderKeepOutBox`; a switch's, `switchKeyKeepOutBox`), in
 * the key's frame with the plate's top at z 0, mm. */
export interface KeyKeepOutBox {
  /** How far under the plate's top the box ends: its deepest tier's bottom. */
  bottomMm: number;
  /** The key's footprint in the half, CCW, in the key's frame: an encoder's the union of the socket's, the part's and
   * its board's outlines (`encoderKeepOutPlan`), a switch's its socket body's plan. The bosses in plan and the outline
   * growth read it; the plate's hole stays the socket's outline alone. */
  planLoop: ReadonlyArray<{ x: number; y: number }>;
  /** What is kept out under the plate, which the boss webs' wall raise and the MCU's room read: an encoder's one tier
   * (its plan to its bottom), a switch's tiers (`socketKeepOutBox`). */
  tiers: ReadonlyArray<KeyKeepOutTier>;
}

/** The plan of an encoder key's box in its own frame: the union of `rects`, CCW. Every rect holds the key's axis (the
 * socket's whole body, the part's whole body with its board and header), so the union is one loop with no hole; a
 * result of any other shape throws. The same three bodies set the box's depth (`encoderKeepOutBox`). */
function encoderKeepOutPlan(mf: ManifoldToplevel, rects: readonly SocketPlanRect[]): Array<{ x: number; y: number }> {
  const cs = mf.CrossSection.ofPolygons(
    rects.map((r) => [[r.minXMm, r.minYMm], [r.maxXMm, r.minYMm], [r.maxXMm, r.maxYMm], [r.minXMm, r.maxYMm]] as Vec2[]),
    'Positive',
  );
  const loops = toPolygons(cs);
  cs.delete();
  if (loops.length !== 1) throw new Error(`encoder keep-out plan: the union of ${rects.length} outlines is ${loops.length} loops, not one`);
  return normalizeCcw(loops[0]).map(([x, y]) => ({ x, y }));
}

/** The box from the socket body's lowest point (read off the socket GLB, a breakout bracket included) and the
 * part's (read off the part's GLB at the seat its socket gives it: pin tips, a breakout board), both under the
 * plate's top, and its plan from the plan outlines of the same bodies (`planRects`, each in the key's frame: the
 * socket's whole body, its plate footprint, the part's with its board). */
export function encoderKeepOutBox(
  mf: ManifoldToplevel,
  p: {
    socketLowestPointBelowPlateTopMm: number;
    partLowestPointBelowPlateTopMm: number;
    planRects: readonly SocketPlanRect[];
  },
): KeyKeepOutBox {
  const bottomMm = Math.max(p.socketLowestPointBelowPlateTopMm, p.partLowestPointBelowPlateTopMm) + PART_FLOOR_CLEARANCE_MM;
  const planLoop = encoderKeepOutPlan(mf, p.planRects);
  return { bottomMm, planLoop, tiers: [{ planLoop, bottomMm }] };
}

const rectLoop = (minX: number, minY: number, maxX: number, maxY: number): Array<{ x: number; y: number }> => [
  { x: minX, y: minY }, { x: maxX, y: minY }, { x: maxX, y: maxY }, { x: minX, y: maxY },
];

const tierLoop = (tier: KeepOutTier): Array<{ x: number; y: number }> => rectLoop(-tier.halfXMm, -tier.halfYMm, tier.halfXMm, tier.halfYMm);

/** A switch key's keep-out box on its own socket: `socketKeepOutBox` of its own standard and variant. Its
 * socket's tiers (the body, and the hanging body where it hangs one) take its socket body's plan (`plan`, off its GLB,
 * in the key's frame), as the board's switch keys' footprints are their body's. */
export function switchKeyKeepOutBox(switchType: SwitchType, socketVariant: string, plan: SocketPlanRect): KeyKeepOutBox {
  const box = socketKeepOutBox(switchType, socketVariant);
  const planLoop = rectLoop(plan.minXMm, plan.minYMm, plan.maxXMm, plan.maxYMm);
  return {
    bottomMm: box.bottomMm,
    planLoop,
    tiers: [
      ...(box.socket ? [{ planLoop, bottomMm: box.socket.bottomMm }] : []),
      { planLoop: tierLoop(box.switchBody), bottomMm: box.switchBody.bottomMm },
      ...(box.hanging ? [{ planLoop, bottomMm: box.hanging.bottomMm }] : []),
    ],
  };
}

/** One piece of a flat half's keep-out: a plan loop in the half's frame, CCW, kept out from `bottomZ` up to the plate. */
export interface KeepOutPrism {
  loop: Array<{ x: number; y: number }>;
  bottomZ: number;
}

/**
 * A flat half's keep-out under the plate, every key's tiers at its pose, which the baseplate bosses' webs and the
 * MCU's room read (the half frame; each tier hangs from its socket's own top face, `socketTopFrameOf`). A key on the
 * board's socket has the board's box (`socketKeepOutBox` of the board's standard and variant); a key on its own socket
 * (`socketAssetPath`) its own (`keyBoxes`: an encoder's, a switch's).
 */
export function halfKeepOutPrisms(input: {
  sockets: ReadonlyArray<Pick<SocketCriticalPoints3D, 'keyId' | 'worldMatrix' | 'topCollar' | 'socketAssetPath'>>;
  switchType: SwitchType;
  socketVariant: string;
  keyBoxes: ReadonlyMap<string, KeyKeepOutBox>;
}): KeepOutPrism[] {
  const boardTiers: KeyKeepOutTier[] = keepOutTiersOf(socketKeepOutBox(input.switchType, input.socketVariant))
    .map((tier) => ({ planLoop: tierLoop(tier), bottomMm: tier.bottomMm }));
  return input.sockets.flatMap((s) => {
    const own = s.socketAssetPath ? input.keyBoxes.get(s.keyId) : undefined;
    const topZ = socketTopFrameOf(s).elements[14];
    return (own ? own.tiers : boardTiers).map((tier) => ({ loop: socketPlanLoopAt(tier.planLoop, s), bottomZ: topZ - tier.bottomMm }));
  });
}

/** The bottom of each socket's own keep-out box (`keyBoxes`, by key; a socket on the board's socket has none: `null`),
 * hung from the socket's own top face (`socketTopFrameOf`), the half frame. */
export function keyBoxBottomZs(
  sockets: ReadonlyArray<Pick<SocketCriticalPoints3D, 'keyId' | 'worldMatrix' | 'topCollar' | 'socketAssetPath'>>,
  keyBoxes: ReadonlyMap<string, KeyKeepOutBox>,
): (number | null)[] {
  return sockets.map((s) => {
    const box = s.socketAssetPath ? keyBoxes.get(s.keyId) : undefined;
    return box ? socketTopFrameOf(s).elements[14] - box.bottomMm : null;
  });
}

/** `tiers` of a box as one solid at `socket`'s pose (its frame's top face at z 0), each from its bottom up to the top
 * face. The plate's PCB columns keep out of the switch's tier (`switchBody`) beside them, the one prism every boss
 * reads. The caller owns it. */
export function socketKeepOutSolid(
  mf: ManifoldToplevel, tiers: readonly KeepOutTier[], socket: Pick<SocketCriticalPoints3D, 'worldMatrix'>,
): Manifold {
  const pieces = tiers.filter((tier) => tier.bottomMm > 0).map((tier) => {
    const cube = mf.Manifold.cube([2 * tier.halfXMm, 2 * tier.halfYMm, tier.bottomMm], true);
    const placed = cube.translate([0, 0, -tier.bottomMm / 2]);
    cube.delete();
    return placed;
  });
  const joined = mf.Manifold.union(pieces);
  pieces.forEach((piece) => piece.delete());
  const solid = joined.transform(toManifoldMat4(socket.worldMatrix));
  joined.delete();
  return solid;
}
