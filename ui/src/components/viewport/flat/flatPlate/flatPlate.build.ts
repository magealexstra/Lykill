/**
 * flatPlate.build.ts -- the flat plate solid.
 *
 * One slab, one union:
 *   1. the 2D section (`flatPlate.section.ts`): the outline's outer loop (derived, with the user's dot
 *      edits applied -- `flat/flatEdits`), the Cutter's holes (`holeCuts`, before anything joins the plate, so a
 *      socket body or a column standing in one is left whole), each socket's BAND rectangle (the registry's scanned `band` row;
 *      a key on its own socket, its body's footprint) and the fastener circles as its holes -- every hole
 *      exists here, in 2D.
 *   2. extruded downward from the plate's top z = `plateTopZMm` (`socketMountZ`, the board socket's top face,
 *      `resolvePlateTopDatumZ`) by the slab depth (a socket whose top is off it is named, `socketsOffPlateTop`):
 *      the socket's own plate height (`socketPlateHeightMmOf`: its band height), with a PCB as
 *      without: 4.70 mm on the MX `mx` socket, 4.00 mm on the MX PCB socket. A socket is never
 *      modified: its body is not deepened, merged, seated or keyed; a socket whose band is
 *      shorter than the plate (a key's One-for-All, 3.00, in the MX `mx` socket's 4.70 plate) leaves the plate's material below the band.
 *      The top face is level. Each socket is met by its mounting rule (`flatPlate.bandDepth.ts`): the plate covers it
 *      by its own thickness, never past its limit, a socket whose limit is shallower taking a pocket from below and the
 *      rest of a deeper one hanging below; a band-depth boss socket the plate thickened under it.
 *      With no PCB the plate's edge may be thicker (`flatPlate.rim.ts`): the section is
 *      extruded the whole rim thickness and the underside is cut back to the zone around every socket, flat
 *      for 2 mm, then 45 degrees to the rim thickness; the screws' head recesses deepen by the extra so each
 *      head keeps its seat over the wall top. Where the plate is too thin to hold a screw's head (Choc V1, 2.20) it
 *      grows a pad under the screw first (`flatPlate.headPad.ts`). With the screws hidden the top is not cut: each
 *      screw is an insert column and hole in the underside instead (`flatPlate.insertColumns.ts`). With the PCB
 *      mounted to the faceplate each PCB mounting hole takes the same column, down to the PCB's top.
 *      Before the screws, the outer top edge takes the Plate tab's edge profile, a fillet or a chamfer
 *      (`flatPlate.edge.ts`); square leaves the body as it is.
 *   3. the socket bodies (`shell/socketSolid`), the WHOLE GLB of each, placed per socket at its pose and unioned with the
 *      slab once -- the only boolean on the board, and only in a `'full'` build (below).
 *      The bodies carry their full depth and so reach the PCB clearance below the slab in PCB mode (on purpose), and a body
 *      deeper than the plate height (Plum, 9.12 mm) keeps its extra depth below the plate. A key on its own socket
 *      (an encoder key) takes that body instead, with its own footprint hole; the slab
 *      meets its vertical side face, and it stands above the plate's top as its GLB is drawn.
 *
 * Nothing is checked here: the plate is built from its outline and the bands by construction, and the one reading of
 * it is the export's tripwire (`shell/shellExport`: one body, genus against `expectedGenus`), a check for kernel faults
 * only: `expectedGenus` counts each cut's tunnels as the cut made them, so the tripwire does not read whether a cut
 * opened what it was meant to.
 *
 * Two modes (`FlatPlateBuildParams.mode`). `'slab'` is steps 1 and 2 only: the section's own
 * cutouts, the edge, the screws and the PCB columns, no socket bodies. It is the live
 * plate below Hardware and on every drag frame: the socket models are drawn over it (`KeyboardHalfMesh.tsx`, the
 * socket loader). `'full'` is all three steps, the printed plate: it runs with Hardware once the keys are released,
 * and at export.
 *
 * The returned `BufferGeometry` is non-indexed and flat-shaded (see the conversion below): it is a
 * hard-edged solid, and it is the same object the viewport draws, the gate binds and the STL is
 * written from.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { standaloneHoleCount } from '../../holes/holes.cut';
import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { manifoldMeshToBufferGeometry } from '../../manifold';
import { placeCavitySolid } from '../../shell/shellCavity';
import { disposeAll, toPolygons } from '../../shell/outline2d';
import { socketKeepOutBox, socketKeepOutSolid } from '../../shell/shellKeepOut';
import {
  keySocketAssetsSignature,
  placeSocketSolid,
  socketBodyFootprint,
  socketBodyForKey,
  socketPlanLoopAt,
  socketTopFrameOf,
  switchFrameOf,
  type SocketCriticalPoints3D,
  type SocketSolidBody,
} from '../../shell/socketSolid';
import { cutFlatPlateEdge, resolveFlatPlateEdgeProfile } from './flatPlate.edge';
import { buildFlatPlateSection } from './flatPlate.section';
import { cutFlatPlateScrews } from './flatPlate.headRecess';
import { addFlatPlateHeadPads, flatPlateHeadSeat } from './flatPlate.headPad';
import { buildFlatPlateBody, resolveFlatPlateRimMm, rimHeldNote } from './flatPlate.rim';
import type { FlatPlateBuild, FlatPlateBuildParams, FlatPlateSocketOffTop, FlatPlateStampInput } from './flatPlate.types';
import type { SwitchType } from '@/types/keyboardTypes';
import { addFlatPlateInsertColumns, cutFlatPlateInsertHoles } from './flatPlate.insertColumns';
import { pcbBoxCutKey, pcbBoxCutter } from '../../mountToWall/mountToWall.pcbCut';
import { roundedRectOf } from '../../mountToWall/mountToWall.cutter';
import { dropIslands } from '../../mountToWall/mountToWall.islands';
import { withSocketBandDepths } from './flatPlate.bandDepth';
import { exportTripwireOf } from '../../shell/shellExport/shellExport.tripwire';

/** A socket's hole in plan at its pose: its body's footprint (`socketBodyFootprint`); where the body's plate footprint
 * declares a corner radius (a part set in the faceplate), that rectangle with its four corners rounded by the section a
 * part's cuts are made of (`roundedRectOf`). */
function holeLoopOf(mf: ManifoldToplevel, body: SocketSolidBody, socket: SocketCriticalPoints3D): Array<{ x: number; y: number }> {
  const r = body.plateFootprint;
  if (!r?.cornerMm) return socketBodyFootprint(body, socket);
  const handles: Array<{ delete(): void }> = [];
  const keep = <T extends { delete(): void }>(x: T): T => { handles.push(x); return x; };
  const [ring] = toPolygons(roundedRectOf(mf, r.maxXMm - r.minXMm, r.maxYMm - r.minYMm, r.cornerMm, keep));
  disposeAll(...handles);
  const cx = (r.minXMm + r.maxXMm) / 2, cy = (r.minYMm + r.maxYMm) / 2;
  return socketPlanLoopAt(ring.map(([x, y]) => ({ x: cx + x, y: cy + y })), socket);
}

/** Rounds a number to 1e-3 mm for the stamp, so floating-point noise in an unchanged input does not
 * invalidate a good mesh. */
const q = (value: number): string => (Math.round(value * 1000) / 1000).toFixed(3);

/** FNV-1a, 32 bit, hex -- the same short stable hash `flatOutline.derive.ts` uses for its
 * `derivationKey`. Not cryptographic: it only has to change when an input changes. */
function hashString(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}


/**
 * The stamp of the inputs a plate was built from: the outline's `derivationKey` (which already
 * covers board, side, socket poses, rim, PCB margin and wall thickness), the fastener positions and
 * their diameter, the slab depth and the plate's top datum.
 *
 * `shell/shellExport`'s gate binds the built mesh with its stamp and compares it against the
 * current inputs' stamp, so a mesh built from inputs the user has since changed can never be
 * exported. This is the state version: there is no other version counter in the store.
 */
export function computeFlatPlateStamp(input: FlatPlateStampInput): string {
  const fastenerPart = input.fasteners.holes
    .map((h) => `${q(h.x)},${q(h.y)},${q(h.diameterMm)}`)
    .join(';');
  // The keys on their own socket, and which. Left out when there are none.
  const keyAssetPart = input.keySocketAssets ? [`a${input.keySocketAssets}`] : [];
  // The hidden screws' inserts, left out with top screws.
  const hidden = input.fasteners.hidden;
  const hiddenPart = hidden ? [`x${q(hidden.flatZ)},${q(hidden.columnRadiusMm)},${q(hidden.cavity.outerRadiusMm)},${q(hidden.cavity.depthMm)}`] : [];
  // The faceplate-mounted PCB's columns, left out with the baseplate mount.
  const mount = input.pcbMount;
  const pcbMountPart = mount && mount.holes.length > 0
    ? [`p${mount.holes.map((h) => `${q(h.x)},${q(h.y)}`).join(';')}|${q(mount.insert.flatZ)},${q(mount.insert.columnRadiusMm)},${q(mount.insert.cavity.outerRadiusMm)},${q(mount.insert.cavity.depthMm)}`]
    : [];
  // The cuts of a PCB board's parts, left out with none.
  const cuts = input.pcbCuts ?? [];
  const mcuCutPart = cuts.map((cut) => pcbBoxCutKey(cut, q));
  // The edge profile, left out when square.
  const edgePart = input.edgeStyle && input.edgeStyle !== 'square' ? [`e${input.edgeStyle}`] : [];
  // The Cutter's holes, left out with none.
  const holePart = (input.holeCuts ?? []).map((h) => `o${h.loop.map((p) => `${q(p.x)},${q(p.y)}`).join(';')}${h.cavity ? `|${q(h.cavity.profile.outerRadiusMm)},${q(h.cavity.profile.depthMm)}` : ''}`);
  return hashString([
    input.boardId,
    input.side,
    input.derivationKey,
    input.switchType,
    `n${input.socketCount}`,
    `d${q(input.slabDepthMm)}`,
    `t${q(input.rimThicknessMm)}`,
    `z${q(input.plateTopZMm)}`,
    `f${input.fasteners.source}`,
    fastenerPart,
    `h${input.fasteners.recess.style},${q(input.fasteners.recess.mouthRadiusMm)},${q(input.fasteners.recess.depthMm)}`,
    ...keyAssetPart,
    ...hiddenPart,
    ...pcbMountPart,
    ...mcuCutPart,
    ...edgePart,
    ...holePart,
  ].join('|'));
}


/**
 * Re-expresses each socket at its own top face: local Z = 0 at the collar top. `computeSocketCriticalPoints` leaves the
 * datum it was made at (the switch's base, `switchBaseZ`: in PCB mode over the key node's own plane) out of
 * `worldMatrix` and folds it into the collar points instead, so the socket bodies, the aperture envelopes and the
 * thin-wall sampler's socket boxes -- all three of which read `worldMatrix` and assume local Z = 0 is the collar top --
 * are handed the composed matrix (`socketTopFrameOf`), not the raw one.
 */
function withPlateDatum(sockets: readonly SocketCriticalPoints3D[]): SocketCriticalPoints3D[] {
  return sockets.map((s) => ({ ...s, worldMatrix: socketTopFrameOf(s) }));
}

/** A socket's top read off the plate's top to this, mm: a difference the printer cannot show (under 0.1 mm) is none. */
const SOCKET_TOP_READ_MM = 0.1;

/**
 * The sockets whose top face is not the plate's top (a key on a socket of another seat than the board's,
 * `switchSeatMm`): the flat plate is level and meets the board socket's top, so such a socket stands proud of it (`offMm`
 * over 0) or sunk in it (under 0). Each is named on the bar (`useEnclosureGeometries.plate.hook.ts`).
 */
/** A socket off the plate's top as the bar's line (`socket L_M1C0 stands 1.0 mm over the plate's top: ...`). */
export function socketOffTopLine(s: FlatPlateSocketOffTop): string {
  const where = s.offMm > 0 ? `${s.offMm.toFixed(1)} mm over` : `${(-s.offMm).toFixed(1)} mm under`;
  return `socket ${s.keyId} stands ${where} the plate's top: its socket's seat is not the board socket's, and the flat plate is level at the board socket's top`;
}

function socketsOffPlateTop(sockets: readonly SocketCriticalPoints3D[], plateTopZMm: number): FlatPlateSocketOffTop[] {
  return sockets.flatMap((s) => {
    const offMm = Math.round((s.worldMatrix.elements[14] - plateTopZMm) / SOCKET_TOP_READ_MM) * SOCKET_TOP_READ_MM;
    return offMm === 0 ? [] : [{ keyId: s.keyId, offMm }];
  });
}

/** The farthest a switch's keep-out reaches from its socket's centre in plan, mm, with margin: the switch body's
 * corner (14.0 / 2 times root 2, 9.9) and some. */
const SWITCH_KEEP_OUT_REACH_MM = 12.0;

/**
 * The switches' keep-out (`shell/shellKeepOut`: the switch's tier, its body to its pin box, the one prism every boss
 * reads) of the sockets a plate column of `columnRadiusMm` at any of `holes` could enter, unioned (a PCB's mounting
 * holes sit between the switches). A key on its own socket (an encoder) holds no switch and is left out. `null` when
 * none is in reach. The caller owns the result.
 */
function switchKeepOutsNear(
  mf: ManifoldToplevel,
  sockets: readonly SocketCriticalPoints3D[],
  switchType: SwitchType,
  holes: readonly { x: number; y: number }[],
  columnRadiusMm: number,
): Manifold | null {
  const reach = columnRadiusMm + SWITCH_KEEP_OUT_REACH_MM;
  const near = sockets.filter((s) => !s.socketAssetPath && holes.some((h) =>
    Math.hypot(s.worldMatrix.elements[12] - h.x, s.worldMatrix.elements[13] - h.y) < reach));
  if (near.length === 0) return null;
  // The standard's own switch tier (its stock socket's, seat 0), hung from each switch's base (`switchFrameOf`).
  const tier = socketKeepOutBox(switchType).switchBody;
  const prisms = near.map((s) => socketKeepOutSolid(mf, [tier], { worldMatrix: switchFrameOf(s) }));
  const joined = mf.Manifold.union(prisms);
  disposeAll(...prisms);
  return joined;
}

/**
 * Builds one half's plate solid. Throws on a failure to construct at all (no outline, no section,
 * a union the constructor rejects).
 */
export function buildFlatPlate(params: FlatPlateBuildParams): FlatPlateBuild {
  const { mf, outline, fasteners, plateTopZMm, hasPcb, switchType, boardId, side, mode } = params;
  const full = mode === 'full';
  const t0 = performance.now();

  const slabDepthMm = params.plateHeightMm;
  if (!(slabDepthMm > 0)) {
    throw new Error(
      `flatPlate.build: slab depth ${slabDepthMm} mm is not positive `
      + `(the plate height)`
    );
  }
  // The rim: the zone with a PCB, else the stored rim thickness held to the range (`flatPlate.rim.ts`).
  const rimThicknessMm = resolveFlatPlateRimMm({
    plateHeightMm: params.plateHeightMm,
    hasPcb,
    storedRimMm: params.storedRimThicknessMm,
  });
  const rimNote = rimHeldNote({ plateHeightMm: params.plateHeightMm, hasPcb, storedRimMm: params.storedRimThicknessMm });
  // A socket is never modified: the board's body is the GLB as it is, with the plate's hole at its scanned band.
  const body: SocketSolidBody = { ...params.body, plateFootprint: params.bandFootprint };

  const sockets = withPlateDatum(params.sockets);
  const offTop = socketsOffPlateTop(sockets, plateTopZMm);
  // Each socket's body -- the board's, or the key's own (an encoder key's EC11 socket),
  // seated the same way: its z 0 on the plate's top at the key's pose.
  const socketBodies = sockets.map((s) => socketBodyForKey(s, body, params.keyBodies));
  // Each footprint hole is the socket's band rectangle at its pose (a key's own socket: its body's
  // footprint), never the collar the keycap's aspect scales. This is the plate's own footprint computation, not a reader of `FlatOutline.holes`.
  const socketFootprints = sockets.map((s, i) => holeLoopOf(mf, socketBodies[i], s));
  // The Cutter's holes: cut in the section with the drawn cut-outs, before any body or column joins the plate. A blind
  // bore (a heat insert's, `PlanHoleCut.cavity`) is not in the section: its hole is cut to its depth from the top, below.
  const holeLoops = (params.holeCuts ?? []).filter((h) => !h.cavity).map((h) => h.loop);
  const blindCuts = (params.holeCuts ?? []).flatMap((h) => (h.cavity ? [h.cavity] : []));
  const section = buildFlatPlateSection(mf, {
    outer: outline.outer,
    socketFootprints,
    cutOuts: [...(params.cutOuts ?? []), ...holeLoops],
  });

  // Through holes only: hidden screws leave blind insert holes in the underside.
  const fastenerHoleCount = fasteners.hidden ? 0 : fasteners.holes.filter((h) => h.diameterMm > 0).length;
  // A slab places no bodies: the sockets are the section's cutouts.
  const bodyManifolds: Manifold[] = full ? sockets.map((s, i) => placeSocketSolid(socketBodies[i], s)) : [];
  // The outer top edge's profile, held where the plate cannot take the full size (`flatPlate.edge.ts`).
  const edgeProfile = resolveFlatPlateEdgeProfile({
    style: params.edgeStyle,
    outer: outline.outer,
    socketFootprints,
    fasteners,
    plateTopZMm,
    edgeThicknessMm: rimThicknessMm,
  });
  let slab: Manifold | null = null;
  let depthed: Manifold | null = null;
  let bandDepthLines: string[];
  let edged: Manifold | null = null;
  let padded: Manifold | null = null;
  let screwed: Manifold | null = null;
  let mounted: Manifold | null = null;
  let keepOut: Manifold | null = null;
  let bodied: Manifold | null = null;
  let holed: Manifold | null = null;
  let union: Manifold | null = null;
  let cutter: Manifold | null = null;
  let uncut: Manifold | null = null;
  try {
    // The plate's body: top face at `plateTopZMm`, the underside at `plateTopZMm - slabDepthMm` (the zone) and,
    // with a rim, down to `plateTopZMm - rimThicknessMm` outside the socket cutters.
    slab = buildFlatPlateBody(mf, section.crossSection, socketFootprints, plateTopZMm, slabDepthMm, rimThicknessMm);
    // Each socket by its mounting rule: a pocket where the plate may not cover it to its thickness, a band-depth boss.
    const banded = withSocketBandDepths(mf, slab, {
      sockets: sockets.map((s, i) => ({
        keyId: s.keyId, footprint: socketFootprints[i], depthMm: socketBodies[i].bandDepthMm ?? slabDepthMm,
        ...(s.mounting ? { mounting: s.mounting } : {}), topZMm: s.topCollar[0].z, bottomZMm: s.botCollar[0].z,
      })),
      plateTopZMm, plateHeightMm: slabDepthMm, rimThicknessMm, outer: outline.outer, wallThicknessMm: params.wallThicknessMm,
    });
    bandDepthLines = banded.lines;
    depthed = banded.solid;
    const levelled = depthed ?? slab;
    // The edge profile off the body, before the screws and the socket bodies, so neither is ever cut by it. A square
    // edge skips the step: the body goes on as it is.
    edged = edgeProfile.sizeMm > 0 ? cutFlatPlateEdge(mf, levelled, outline.outer, edgeProfile, plateTopZMm) : null;
    const shaped = edged ?? levelled;
    // Each head's seat; where the plate is too thin for it, a pad under the screw, the hole through both.
    const seat = flatPlateHeadSeat(fasteners.recess, slabDepthMm, rimThicknessMm);
    const drilled = fasteners.holes.filter((h) => h.diameterMm > 0);
    padded = !fasteners.hidden && seat.padDropMm > 0
      ? addFlatPlateHeadPads(mf, shaped, section.crossSection, drilled, seat, plateTopZMm - rimThicknessMm, plateTopZMm - slabDepthMm)
      : null;
    screwed = fasteners.hidden
      ? addFlatPlateInsertColumns(mf, shaped, fasteners.holes, fasteners.hidden, plateTopZMm, slabDepthMm)
      : cutFlatPlateScrews(mf, padded ?? shaped, fasteners, plateTopZMm, rimThicknessMm + seat.padDropMm, seat.deepenMm);
    // The PCB hangs from the plate, a column and insert at each of its mounting holes. The holes
    // sit between the switches, so each column is kept out of the switches' keep-out beside it.
    const pcbMount = params.pcbMount && params.pcbMount.holes.length > 0 ? params.pcbMount : null;
    keepOut = pcbMount ? switchKeepOutsNear(mf, sockets, switchType, pcbMount.holes, pcbMount.insert.columnRadiusMm) : null;
    mounted = pcbMount
      ? addFlatPlateInsertColumns(mf, screwed, pcbMount.holes, pcbMount.insert, plateTopZMm, slabDepthMm, keepOut)
      : null;
    // The one union, in a full build; a slab goes on without it.
    bodied = full ? mf.Manifold.union([mounted ?? screwed, ...bodyManifolds]) : null;
    const joined = bodied ?? mounted ?? screwed;
    // The inserts' holes last, through any socket body beside them (`flatPlate.insertColumns.ts`).
    holed = fasteners.hidden ? cutFlatPlateInsertHoles(mf, joined, fasteners.holes, fasteners.hidden) : null;
    const beforePcbCut = holed ?? joined;
    union = pcbMount ? cutFlatPlateInsertHoles(mf, beforePcbCut, pcbMount.holes, pcbMount.insert) : beforePcbCut.translate(0, 0, 0);
    // A slab has no socket bodies in the openings, so a PCB insert hole beside a socket opens into it: counted like the
    // MCU cut, off the cut itself. A cut's own tunnels are counted, never read: the tripwire is for kernel faults.
    const pcbCutGenus = pcbMount && !full ? union.genus() - beforePcbCut.genus() : 0;
    // The blind bores, each cut down from the plate's top to its depth, through any socket body beside it; a bore deeper
    // than the plate opens through its underside, one more tunnel in the genus (counted off the cut itself).
    let blindGenus = 0;
    if (blindCuts.length) {
      const bores = blindCuts.map((c) => placeCavitySolid(mf, c.profile, c.at.x, c.at.y, plateTopZMm, 'down'));
      const boreCutter = mf.Manifold.union(bores);
      bores.forEach((b) => b.delete());
      const uncutBores = union;
      union = uncutBores.subtract(boreCutter);
      blindGenus = union.genus() - uncutBores.genus();
      boreCutter.delete();
      uncutBores.delete();
    }
    // A PCB board's parts: each box pocketed into the plate, or through all on its top face, and each port's cutter
    // (`mountToWall.pcbCut.ts`).
    let cutGenus = 0;
    const plateNow = union;
    const cutters = (params.pcbCuts ?? []).flatMap((cut) => {
      const made = pcbBoxCutter(mf, cut, plateTopZMm, plateNow, outline.outer);
      return made ? [made] : [];
    });
    if (cutters.length) {
      cutter = mf.Manifold.union(cutters);
      cutters.forEach((c) => c.delete());
      uncut = union;
      union = uncut.subtract(cutter);
      // Every piece the cuts leave joined to nothing goes, the largest body kept (`mountToWall.islands.ts`).
      const kept = dropIslands(union);
      if (kept !== union) {
        union.delete();
        union = kept;
      }
    }

    const mesh = union.getMesh();
    // Per-face normals, not smooth ones. `manifoldToThree`'s `manifoldMeshToBufferGeometry` returns an
    // indexed mesh and calls `computeVertexNormals()` on it, which averages the normals of every face
    // meeting at a vertex -- on a hard-edged solid that bleeds shading across the 90-degree edges and
    // creases the top face. Splitting the index first gives every triangle its own three vertices, so
    // each face gets its own flat normal. The indexed intermediate is disposed here:
    // `toNonIndexed()` returns a new geometry and does not consume its source.
    const indexedGeometry = manifoldMeshToBufferGeometry(mesh);
    const geometry = indexedGeometry.index ? indexedGeometry.toNonIndexed() : indexedGeometry;
    geometry.computeVertexNormals();
    if (geometry !== indexedGeometry) indexedGeometry.dispose();
    // The PCB parts' cuts count what they opened IN THE GEOMETRY BUILT, read as the export's tripwire reads it (welded),
    // so the tripwire's own reading of the mesh cannot differ from the count by a weld: where a cut leaves two faces
    // touching at a line (a PCB mount column standing in a part's box, the bar's boss collision), the solid's own count
    // and the mesh's differ, and the mesh is what is exported. The count is the cut's, so a tunnel it opened is in it.
    if (uncut) cutGenus = exportTripwireOf(mf, geometry, 0).genus - uncut.genus();

    // Every socket opening plus every fastener hole is one tunnel through the plate. Overlapping
    // collars merge into a single opening in the 2D section, so a board with touching sockets
    // legitimately reads lower than this -- the free overlap detector, surfaced as a genus mismatch rather than hidden. Each socket counts its own body's genus,
    // read off the whole GLB as placed (1 on a plain MX body and on each EC11 socket: the opening, or the
    // bushing hole; a Plum adds its pin and terminal holes).
    const socketGenus = socketBodies.reduce((n, b) => n + b.genus, 0);
    // The MCU cut counts what it opened: a hole through the plate's inside, or none at its edge.
    const holeGenus = standaloneHoleCount(holeLoops, outline.outer, [...socketFootprints, ...(params.cutOuts ?? [])]);
    const expectedGenus = socketGenus + fastenerHoleCount + cutGenus + pcbCutGenus + blindGenus + (params.cutOuts?.length ?? 0) + holeGenus;

    const stamp = computeFlatPlateStamp({
      boardId,
      side,
      derivationKey: outline.derivationKey,
      fasteners,
      pcbMount: params.pcbMount,
      pcbCuts: params.pcbCuts,
      slabDepthMm,
      rimThicknessMm,
      plateTopZMm,
      edgeStyle: params.edgeStyle,
      holeCuts: params.holeCuts,
      switchType,
      socketCount: sockets.length,
      keySocketAssets: keySocketAssetsSignature(sockets),
    });

    return {
      mode,
      geometry,
      stamp,
      slabDepthMm,
      rimThicknessMm,
      plateTopZMm,
      fastenerHoleCount,
      expectedGenus,
      bandDepths: bandDepthLines,
      heldSettings: [rimNote, edgeProfile.heldNote].flatMap((note) => (note === null ? [] : [note])),
      socketsOffTop: offTop,
      buildMs: performance.now() - t0,
    };
  } finally {
    disposeAll(uncut, cutter, holed, bodied, mounted, keepOut, screwed, padded, edged, depthed, slab, section.crossSection, union, ...bodyManifolds);
  }
}
