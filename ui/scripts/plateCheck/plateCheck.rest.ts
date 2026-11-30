/**
 * plateCheck.rest -- the wrist rest of a half, for `plate:check --rest` (with `--flat`, or `--ergonomic --walls`): built
 * as the viewport builds it (`buildWristRestSolid`) from the walls' bottom outer loop the half hands it and the
 * store's fields, and read as one table: its bodies and genus, the back edge's gap to the case's contour along the
 * case's width, the rest's plan area inside the case's outline, the edge treatment read on the back edge (its points
 * against the chamfer's or fillet's profile, and the edge's top under the top's height), and the bump-on pockets with
 * their clearance to the rest's edges, the build's time, and with the vault on its readings: its derived width and
 * height, the skin's thinnest over it and its narrowest wall, and with the weight pockets on theirs: the diameter, the
 * bars cut and each one's height, the closed voids found in the solid and the pause height. Bodies are the
 * outward shells; the weight pockets' voids are the inward ones.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { ManifoldToplevel, Vec2 } from 'manifold-3d';
import type { WristRestPose } from '@/types/keyboardTypes.wristRest';
import { bufferGeometryToManifold } from '@/components/viewport/manifold/manifoldBufferGeometry';
import { distanceToLoop, normalizeCcw } from '@/components/viewport/shell/outline2d';
import { WRIST_REST_POCKET_CLEAR_MM, buildWristRestSolid, wristRestParamsOf, wristRestPocketCentres, type WristRestFields } from '@/components/viewport/CaseMeshRenderer/WristRestSolid';
import { wristRestEdgeDropMm, wristRestTopMm } from '@/components/viewport/CaseMeshRenderer/WristRestGeometry';
import { WRIST_REST_GAP_MM, WRIST_REST_NO_POSE, intoFrame, wristRestPlan, wristRestPoseFor, type WristRestStartShift } from '@/components/viewport/CaseMeshRenderer/WristRestPlan';
import { restOutlinesOverlap } from '@/components/viewport/CaseMeshRenderer/WristRestPivot';
import type { WristRestVaultFigures } from '@/components/viewport/CaseMeshRenderer/WristRestVault';

/** A point this near the outline is on the edge, mm. */
const ON_EDGE_MM = 1e-3;

/** The top's points stand over this above the floor; the underside and the pockets' floors under it, mm. */
const TOP_OVER_FLOOR_MM = 1;

/** Two crossings of a vertical line this close are one, mm. */
const SAME_Z_MM = 1e-4;

/** The skin is read every this far over the vault's footprint, mm. */
const SKIN_STEP_MM = 0.5;

/** The plan cells the faces are sorted into for the skin's lines, mm. */
const SKIN_CELL_MM = 4;

/** The skin over the vault read off the built mesh: the top over the ceiling, on vertical lines over the vault's
 * footprint that rise through it from below, at its thinnest and where. */
function vaultSkinThinnest(pos: ArrayLike<number>, floorZ: number, vault: WristRestVaultFigures): { skin: number; at: Vec2 } {
  const tris: number[][] = [];
  for (let i = 0; i + 8 < pos.length; i += 9) tris.push(Array.from({ length: 9 }, (_, k) => pos[i + k]));
  // The faces by the plan cell they cover, so a line meets only its own cell's.
  const cell = (n: number): number => Math.floor(n / SKIN_CELL_MM);
  const cells = new Map<string, number[][]>();
  for (const t of tris) {
    for (let cx = cell(Math.min(t[0], t[3], t[6])); cx <= cell(Math.max(t[0], t[3], t[6])); cx++) {
      for (let cy = cell(Math.min(t[1], t[4], t[7])); cy <= cell(Math.max(t[1], t[4], t[7])); cy++) {
        const key = `${cx},${cy}`;
        (cells.get(key) ?? cells.set(key, []).get(key)!).push(t);
      }
    }
  }
  const skinAt = (x: number, y: number): number => {
    const zs: number[] = [];
    for (const t of cells.get(`${cell(x)},${cell(y)}`) ?? []) {
      const d = (t[4] - t[7]) * (t[0] - t[6]) + (t[6] - t[3]) * (t[1] - t[7]);
      if (Math.abs(d) < 1e-12) continue;
      const l1 = ((t[4] - t[7]) * (x - t[6]) + (t[6] - t[3]) * (y - t[7])) / d;
      const l2 = ((t[7] - t[1]) * (x - t[6]) + (t[0] - t[6]) * (y - t[7])) / d;
      const l3 = 1 - l1 - l2;
      if (l1 < 0 || l2 < 0 || l3 < 0) continue;
      zs.push(l1 * t[2] + l2 * t[5] + l3 * t[8]);
    }
    zs.sort((p, q) => p - q);
    const crossings = zs.filter((z, k) => k === 0 || z - zs[k - 1] > SAME_Z_MM);
    if (crossings.length < 2 || crossings[0] <= floorZ + 1e-3) return Infinity;
    return crossings[1] - crossings[0];
  };
  let skin = Infinity;
  let at: Vec2 = [NaN, NaN];
  const half = vault.widthMm / 2;
  for (let x = vault.runX0; x <= vault.runX1; x += SKIN_STEP_MM) {
    for (let y = vault.centreY - half; y <= vault.centreY + half; y += SKIN_STEP_MM) {
      const s = skinAt(x, y);
      if (s < skin) { skin = s; at = [x, y]; }
    }
  }
  return { skin, at };
}

/** The vault's narrowest wall: the plan distance between its footprint (the rectangle its run and width span) and
 * the rest's outline, read from the rectangle's corners to the outline and from the outline's points to the
 * rectangle, mm. */
function vaultWallNarrowest(outline: readonly Vec2[], vault: WristRestVaultFigures): number {
  const y0 = vault.centreY - vault.widthMm / 2, y1 = vault.centreY + vault.widthMm / 2;
  const corners: Vec2[] = [[vault.runX0, y0], [vault.runX1, y0], [vault.runX1, y1], [vault.runX0, y1]];
  let narrowest = Math.min(...corners.map(([x, y]) => distanceToLoop(outline, x, y)));
  for (const [x, y] of outline) {
    const dx = Math.max(vault.runX0 - x, 0, x - vault.runX1), dy = Math.max(y0 - y, 0, y - y1);
    narrowest = Math.min(narrowest, Math.hypot(dx, dy));
  }
  return narrowest;
}

/** Whether the face at `i` in the flat positions `pos` faces up: the top's faces, not a side's or the vault's. */
function facesUp(pos: ArrayLike<number>, i: number): boolean {
  const ux = pos[i + 3] - pos[i], uy = pos[i + 4] - pos[i + 1], vx = pos[i + 6] - pos[i], vy = pos[i + 7] - pos[i + 1];
  const uz = pos[i + 5] - pos[i + 2], vz = pos[i + 8] - pos[i + 2];
  const nz = ux * vy - uy * vx;
  return nz > 1e-6 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, nz);
}

/** The distance from (`x`, `y`) to the open polyline `line`, mm. */
function distanceToLine(line: readonly Vec2[], x: number, y: number): number {
  let best = Infinity;
  for (let i = 0; i + 1 < line.length; i++) best = Math.min(best, distanceToLoop([line[i], line[i + 1]], x, y));
  return best;
}

/** The rest built and read: its table's lines, and whether it holds (one body, the back edge never nearer the case
 * than the gap and at it where it follows the case, nothing inside the case, the treatment on the back edge, every
 * pocket clear). The half's rest stands at the board's pose (`wristRestPose`), mirrored on the right half; every
 * reading is made in the rest's own frame, the case carried into it. */
export function plateCheckRest(
  mf: ManifoldToplevel, s: WristRestFields & { wristRestPose?: WristRestPose }, contour: ReadonlyArray<{ x: number; y: number }> | null, floorZ: number, caseFrontHeightMm: number | null, label: string, side: 'left' | 'right',
  startShift: WristRestStartShift = 0,
): { pass: boolean; lines: string[]; outline?: Vec2[] } {
  const asked = wristRestParamsOf(s);
  // The readings below take the Slope at the height the build gave it: its own, else the case's front height.
  const params = { ...asked, top: { ...asked.top, slope: asked.top.slope && { rearHeightMm: asked.top.slope.rearHeightMm ?? caseFrontHeightMm ?? NaN } } };
  const pose = wristRestPoseFor(side, s.wristRestPose ?? WRIST_REST_NO_POSE);
  if (!contour || contour.length < 3) return { pass: false, lines: [`${label} rest: FAIL  no contour handed over`] };
  const startedMs = performance.now();
  const built = buildWristRestSolid(contour, floorZ, caseFrontHeightMm, params, pose, mf, startShift);
  const buildMs = performance.now() - startedMs;
  const poseLine = `  pose: turn ${pose.angleDeg} deg, along the front ${pose.offsetXMm} mm, toward the user ${pose.offsetYMm} mm; case front height ${caseFrontHeightMm === null ? 'none' : caseFrontHeightMm.toFixed(2)} mm, rear height ${s.wristRestRearHeightMm === undefined ? 'following it' : `${s.wristRestRearHeightMm} mm`}`;
  if (built.state !== 'built') {
    return { pass: false, lines: [`${label} rest: FAIL  ${built.reason} (raw surface of ${built.positions.length / 9} triangles)`, poseLine] };
  }
  const planned = wristRestPlan(mf, contour, params.widthMm, params.top.depthMm, pose, startShift);
  if ('fault' in planned) return { pass: false, lines: [`${label} rest: FAIL  built, but its plan reads ${planned.fault}`, poseLine] };
  const plan = planned.plan;
  const ring = normalizeCcw(contour.map((p): Vec2 => intoFrame(plan.frame, [p.x, p.y])));
  // The built triangles carried back into the rest frame.
  const v = new Float32Array(built.positions.length);
  for (let i = 0; i < v.length; i += 3) {
    const [x, y] = intoFrame(plan.frame, [built.positions[i], built.positions[i + 1]]);
    v[i] = x; v[i + 1] = y; v[i + 2] = built.positions[i + 2];
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(v, 3));
  const solid = bufferGeometryToManifold(geometry, mf);
  try {
    // The shells of the weld: an outward one is a body, an inward one a closed void; the weld leaves empty ones that are neither.
    const shells = solid.decompose();
    const parts = shells.filter((p) => p.numTri() > 0);
    shells.filter((p) => p.numTri() === 0).forEach((p) => p.delete());
    const volumes = parts.map((p) => p.getProperties().volume);
    const bodies = volumes.filter((v) => v > 0).length;
    const voids = volumes.filter((v) => v < 0).map((v) => -v);
    const genus = parts.reduce((sum, p, i) => sum + (volumes[i] > 0 ? p.genus() : 0), 0);
    parts.forEach((p) => p.delete());
    const volume = solid.getProperties().volume;

    // The gap along the back edge where it follows the case: its points and its segments' middles.
    const along = plan.backEdge.flatMap((p, i) => (i + 1 < plan.backEdge.length
      ? [p, [(p[0] + plan.backEdge[i + 1][0]) / 2, (p[1] + plan.backEdge[i + 1][1]) / 2] as Vec2]
      : [p]))
      .filter(([x]) => x >= plan.caseMinX && x <= plan.caseMaxX);
    const gaps = along.map(([x, y]) => distanceToLoop(ring, x, y));
    const gapMin = Math.min(...gaps), gapMax = Math.max(...gaps);

    // The rest's shadow inside the case's outline.
    const shadow = solid.project();
    const caseOutline = new mf.CrossSection([ring], 'Positive');
    const overlap = shadow.intersect(caseOutline);
    const insideMm2 = overlap.area();
    [shadow, caseOutline, overlap].forEach((c) => c.delete());

    // The edge treatment on the back edge: the top's points whose nearest edge is the back edge, inside the treatment's
    // band, read against its profile, and how far the back edge's top stands under the top's height.
    const weightRadius = built.weights ? built.weights.diameterMm / 2 : 0;
    const band = params.edge.style === 'none' ? 0 : params.edge.radiusMm;
    // Read on the built geometry's own points: the weld into a Manifold rounds them to 0.01 mm.
    let inBand = 0, offProfile = 0;
    const edgeDrops: number[] = [];
    for (let i = 0; i < v.length; i += 3) {
      const x = v[i], y = v[i + 1], z = v[i + 2];
      if (z < floorZ + TOP_OVER_FLOOR_MM || x < plan.caseMinX || x > plan.caseMaxX || !facesUp(v, i - (i % 9))) continue;
      if (weightRadius > 0 && built.weights?.corners.some((c) => c.ends !== null && distanceToLine(c.ends, x, y) <= weightRadius + ON_EDGE_MM)) continue;
      const toOutline = distanceToLoop(plan.outline, x, y);
      if (distanceToLine(plan.backEdge, x, y) > toOutline + 1e-6) continue;
      const height = wristRestTopMm(params.top, plan, x, y);
      if (toOutline < ON_EDGE_MM) edgeDrops.push(height - (z - floorZ));
      else if (toOutline < band) {
        inBand++;
        offProfile = Math.max(offProfile, Math.abs(z - floorZ - height + wristRestEdgeDropMm(params.edge, toOutline)));
      }
    }
    const dropMin = Math.min(...edgeDrops), dropMax = Math.max(...edgeDrops);
    const treated = band === 0 || (inBand > 0 && offProfile < 0.01 && Math.abs(dropMin - band) < 0.01 && Math.abs(dropMax - band) < 0.01);

    // The pockets and their edges' clearance to the rest's edges.
    const pockets = params.pocket ? wristRestPocketCentres(mf, plan, params.pocket.radiusMm) : [];
    const clear = pockets.map(([x, y]) => distanceToLoop(plan.outline, x, y) - (params.pocket?.radiusMm ?? 0));

    // The vault's figures and its readings.
    const vault = built.vault;
    const cut = vault && vault.widthMm > 0 && vault.heightMm > 0 && vault.runX1 > vault.runX0;
    const skin = cut ? vaultSkinThinnest(v, floorZ, vault) : null;
    const wall = cut ? vaultWallNarrowest(plan.outline, vault) : null;

    const weights = built.weights;
    const bars = weights ? weights.corners.filter((c) => c.heightMm > 0) : [];
    const weightsOk = !weights || (voids.length === bars.length && voids.every((vol) => vol > 0));
    // The gap held: at its figure where the back edge follows the case, wider only where the rest stands off it.
    const gapHeld = pose.angleDeg === 0 && pose.offsetXMm === 0 && pose.offsetYMm === 0
      ? Math.abs(gapMin - WRIST_REST_GAP_MM) < 0.01
      : gapMin > WRIST_REST_GAP_MM - 0.01;
    const pass = weightsOk && bodies === 1 && gapHeld && insideMm2 < 1e-3 && treated
      && (!params.pocket || (pockets.length === 4 && clear.every((c) => c > WRIST_REST_POCKET_CLEAR_MM - 0.01)));
    const f = (n: number): string => n.toFixed(3);
    const vaultLine = !vault || !params.vault ? 'off'
      : `width ${params.vault.widthPct}% of ${f(vault.widthMaxMm)} = ${f(vault.widthMm)} mm, height ${params.vault.heightPct}% of ${f(vault.heightMaxMm)} = ${f(vault.heightMm)} mm, wall ${f(vault.wallMm)} mm; `
        + (skin && wall !== null ? `skin over it thinnest ${f(skin.skin)} at (${skin.at.map((n) => n.toFixed(1)).join(', ')}), wall narrowest ${f(wall)}` : 'no cutter');
    const weightLine = !weights || !params.weights ? 'off'
      : `width ${params.weights.diameterPct}% of ${f(weights.diameterMaxMm)} = ${f(weights.diameterMm)} mm, bottom ${f(weights.bottomMm)} mm over the base; `
        + `${bars.length} of ${weights.corners.length} bars cut, ${voids.length} closed voids${voids.length ? ` (${voids.map((vol) => vol.toFixed(1)).join(', ')} mm3)` : ''}: `
        + `${weights.corners.map((c) => `${c.corner} ${c.heightMm > 0 ? `${f(c.heightMm)} mm tall` : 'none (too low)'}`).join(', ')}; `
        + `pause height ${weights.pauseMm === null ? 'none' : `${f(weights.pauseMm)} mm over the base`}`;
    return {
      pass,
      outline: built.outline,
      lines: [
        `${label} rest: ${pass ? 'PASS' : 'FAIL'}  ${params.edge.style} ${params.edge.radiusMm} mm; slope ${params.top.slope ? 'on' : 'off'}, wave ${params.top.wave ? 'on' : 'off'}, cup ${params.top.cup ? 'on' : 'off'}; build ${buildMs.toFixed(0)} ms`,
        '  | bodies | genus | volume mm3 | gap min | gap max | inside case mm2 | treatment on back edge | pockets | pocket clearance mm |',
        `  | ${bodies} | ${genus} | ${volume.toFixed(1)} | ${f(gapMin)} | ${f(gapMax)} | ${insideMm2.toFixed(4)} | ${band === 0 ? 'none' : `${inBand} points in the band, off the profile ${f(offProfile)}, the edge's top ${f(dropMin)} to ${f(dropMax)} under the top`} | ${pockets.length} | ${clear.length ? `${f(Math.min(...clear))} to ${f(Math.max(...clear))}` : '-'} |`,
        `  vault: ${vaultLine}`,
        `  weights: ${weightLine}`,
        poseLine,
      ],
    };
  } finally {
    solid.delete();
    geometry.dispose();
  }
}

/** The pair of rests of a one-body board (`--rest-two`): the left rest left of the case's middle on the stored pose, the
 * right on its right on the pose mirrored, each read as `plateCheckRest` reads one, and whether the two overlap
 * in plan (the pair holds when neither fails and they do not). */
export function plateCheckRestPair(
  mf: ManifoldToplevel, s: WristRestFields & { wristRestPose?: WristRestPose }, contour: ReadonlyArray<{ x: number; y: number }> | null, floorZ: number, caseFrontHeightMm: number | null, label: string,
): { pass: boolean; lines: string[] } {
  const left = plateCheckRest(mf, s, contour, floorZ, caseFrontHeightMm, `${label} left`, 'left', -1);
  const right = plateCheckRest(mf, s, contour, floorZ, caseFrontHeightMm, `${label} right`, 'right', 1);
  const overlaps = left.outline && right.outline ? restOutlinesOverlap(left.outline, right.outline) : null;
  const xRange = (outline: Vec2[] | undefined): string => (outline ? `${Math.min(...outline.map((p) => p[0])).toFixed(1)} to ${Math.max(...outline.map((p) => p[0])).toFixed(1)}` : 'none');
  const pairLine = `${label} pair: ${overlaps === false ? 'PASS' : 'FAIL'}  ${overlaps === null ? 'a rest was not built' : overlaps ? 'the two rests overlap in plan' : 'the two rests do not overlap in plan'}; across the width, left ${xRange(left.outline)} mm, right ${xRange(right.outline)} mm`;
  return { pass: left.pass && right.pass && overlaps === false, lines: [...left.lines, ...right.lines, pairLine] };
}
