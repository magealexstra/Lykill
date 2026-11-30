/**
 * mountToWall.fill.ts -- THE FILL ("no size limit"): wherever a mount's arm, a screw boss (with its web) and the wall
 * close a loop in plan, the loop is filled solid. A rule of the mount, for both engines, made where the bosses join
 * the armed walls, on the case with every boss in: a flat case's at its hardware step, the fill into its walls
 * (`wallsWithArmLoopsFilled`, `mountToWall.setIn.ts`); a welled case's in its real solid, before the bosses' holes are
 * drilled (`sculptedShell.realSolid.ts`).
 *
 * HOW A LOOP IS FOUND, on the built solids: the case with the arms' blocks in (`solid`) against the same case without
 * them (`before`), both with the bosses in. Each arm is read in its own block's frame (its up is the block's side
 * nearest the vertical, so the fill is flush with a tilted arm's top and bottom), over the arm's own thickness, one
 * print layer at a time
 * (`FILL_LAYER_MM`). A layer's solid is what stands at both its faces (the case's sections there), its air the rest,
 * in plan along the arm's up: THE INSIDE is the air that reaches the part's own footprint (its seat box); A LOOP is
 * air the inside reaches without the arms and does not reach with them. Each loop is a prism of that layer,
 * unioned into the case. Read on the layer, so a loop closed over only part of the arm's thickness (a boss whose top
 * stands inside it) is filled where it is closed.
 *
 * The fill obeys what the arms obey. THE SKIN: it stands only in air the case already encloses (the open air round
 * the case is never a loop), so it comes no nearer the outside than the faces that enclose it. A BOSS'S SCREW HOLE: a
 * hole that stood closed before the arms (a bore) is never a loop. No size limit.
 *
 * Pure: no store, no React. It deletes every Manifold handle it makes except the two it returns.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { CrossSection, Manifold, ManifoldToplevel, Mat4, Vec2 } from 'manifold-3d';
import { disposeAll } from '../shell/outline2d';
import type { MountArms } from './mountToWall.types';

/** The fill is read and built in layers this thick along the arm's up, mm: one print layer. */
const FILL_LAYER_MM = 0.2;
/** Each loop's prism is grown this far into the solid round it and into the layer below, mm, so the union is one body
 * with no shared face. */
const FILL_WELD_MM = 0.02;
/** A layer's two faces are read this far inside it, mm. */
const FACE_INSET_MM = 0.01;
/** The layers' slab runs this far past the case in plan, mm. */
const SLAB_MARGIN_MM = 1;
/** Two regions meet when they share more than this, mm2. */
const MEET_AREA_MM2 = 1e-6;

type Handle = Manifold | CrossSection;

/**
 * The loops one arm closes, as prisms in the arm's own frame: `solidIn` and `beforeIn` are the case with and without
 * the arms, in that frame; `footprint` the part's seat box in it, in plan; the arm's thickness runs `-half`..`half`
 * along z. A layer's solid is what stands at both its faces (its two sections, shared), its air the rest. New handles
 * go on `handles`.
 */
function loopPrisms(
  mf: ManifoldToplevel, solidIn: Manifold, beforeIn: Manifold, footprint: CrossSection, half: number, handles: Handle[],
): { prisms: Manifold[]; areaMm2: number; layers: number } {
  const keep = <T extends Handle>(h: T): T => { handles.push(h); return h; };
  const bounds = solidIn.boundingBox();
  const x0 = bounds.min[0] - SLAB_MARGIN_MM, y0 = bounds.min[1] - SLAB_MARGIN_MM;
  const x1 = bounds.max[0] + SLAB_MARGIN_MM, y1 = bounds.max[1] + SLAB_MARGIN_MM;
  const slab = keep(new mf.CrossSection([[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]], 'Positive'));
  const count = Math.max(1, Math.ceil((2 * half) / FILL_LAYER_MM));
  const h = (2 * half) / count;
  /** A layer's air in its separate regions: the slab less what stands at both the layer's faces, each read just
   * inside the layer (a section on a face, the arm's own or a prism's below, is no section). */
  const airOf = (m: Manifold, k: number): CrossSection[] => {
    const z0 = -half + k * h;
    const both = keep(keep(m.slice(z0 + FACE_INSET_MM)).intersect(keep(m.slice(z0 + h - FACE_INSET_MM))));
    const regions = keep(slab.subtract(both)).decompose();
    regions.forEach(keep);
    return regions;
  };
  const meets = (a: CrossSection, b: CrossSection): boolean => keep(a.intersect(b)).area() > MEET_AREA_MM2;
  // The open air round the case: a region that runs to the slab's edge.
  const open = (c: CrossSection): boolean => {
    const r = c.bounds();
    return r.min[0] <= x0 + SLAB_MARGIN_MM / 2 || r.min[1] <= y0 + SLAB_MARGIN_MM / 2 || r.max[0] >= x1 - SLAB_MARGIN_MM / 2 || r.max[1] >= y1 - SLAB_MARGIN_MM / 2;
  };
  const prisms: Manifold[] = [];
  let areaMm2 = 0, layers = 0;
  for (let k = 0; k < count; k++) {
    // Air the part's footprint does not reach, short of the open air round the case.
    const cutOff = airOf(solidIn, k).filter((c) => !open(c) && !meets(c, footprint));
    if (cutOff.length === 0) continue;
    // The inside before the arms: a loop is air it held.
    const insideBefore = airOf(beforeIn, k).filter((c) => meets(c, footprint));
    const loops = cutOff.filter((c) => insideBefore.some((inside) => meets(c, inside)));
    if (loops.length === 0) continue;
    layers++;
    for (const loop of loops) {
      areaMm2 = Math.max(areaMm2, loop.area());
      // Welded into the solid round it and, above the arm's bottom, into the layer below.
      const down = k > 0 ? FILL_WELD_MM : 0;
      prisms.push(keep(keep(keep(loop.offset(FILL_WELD_MM, 'Miter')).extrude(h + down)).translate([0, 0, -half + k * h - down])));
    }
  }
  return { prisms, areaMm2, layers };
}

/** The arm's own frame in the build frame: x its normal (out of the pad, toward the wall), z its up, the origin its
 * pad's centre. */
function armFrame(arm: MountArms['arms'][number]): THREE.Matrix4 {
  const up = new THREE.Vector3(...arm.up), out = new THREE.Vector3(...arm.normal);
  return new THREE.Matrix4().makeBasis(out, new THREE.Vector3().crossVectors(up, out), up).setPosition(...arm.centreMm);
}

/**
 * `solid` (the case with the arms of `parts` in it, the build frame) with every loop an arm closes filled (see the
 * header); `before` is the same case without the arms. Two new handles the caller owns, the filled case and the fill
 * alone (its loops' prisms, which a case whose bosses join it later takes on its walls), or both `null` where no arm
 * closes a loop. `log`: one line per arm that closes one, and what the fill came to.
 */
export function fillArmLoops(
  mf: ManifoldToplevel, solid: Manifold, before: Manifold, parts: readonly MountArms[],
): { solid: Manifold | null; fill: Manifold | null; log: string[] } {
  const handles: Handle[] = [];
  const keep = <T extends Handle>(h: T): T => { handles.push(h); return h; };
  const log: string[] = [];
  try {
    const pieces: Manifold[] = [];
    let current = solid;
    for (const part of parts) for (const arm of part.arms) {
      const toBuild = armFrame(arm);
      const inverse = toBuild.clone().invert();
      const toArm = Array.from(inverse.elements) as unknown as Mat4;
      const corners = part.boxCorners.map((c): Vec2 => {
        const p = new THREE.Vector3(...c).applyMatrix4(inverse);
        return [p.x, p.y];
      });
      const footprint = keep(mf.CrossSection.hull([corners]));
      // Each arm reads the case as the arms before it left it: a loop two arms share is filled once.
      const found = loopPrisms(mf, keep(current.transform(toArm)), keep(before.transform(toArm)), footprint, arm.halfThickMm, handles);
      if (found.prisms.length === 0) continue;
      const piece = keep(keep(mf.Manifold.union(found.prisms)).transform(Array.from(toBuild.elements) as unknown as Mat4));
      pieces.push(piece);
      current = keep(mf.Manifold.union([current, piece]));
      log.push(`mount fill: the arm ${arm.name} closes a loop with what stands in the walls (${found.areaMm2.toFixed(1)} mm2 in plan at its widest, over ${found.layers} of its layers ${FILL_LAYER_MM} mm thick): filled, ${piece.getProperties().volume.toFixed(1)} mm3`);
    }
    if (pieces.length === 0) return { solid: null, fill: null, log };
    const fill = keep(mf.Manifold.union(pieces));
    // The case's bodies with the fill in. A body of no volume is air the fill sealed in (a sliver thinner than a layer,
    // over a face that lies inside one): closed with it. A body more than the case had is a fill that did not join.
    const bodies = keep(mf.Manifold.union([solid, fill])).decompose();
    bodies.forEach(keep);
    const standing = bodies.filter((body) => body.getProperties().volume > 0);
    const had = solid.decompose();
    disposeAll(...had);
    if (standing.length > had.length) {
      log.push(`mount fill: the fill did not join the case (${standing.length - had.length} loose): left out`);
      return { solid: null, fill: null, log };
    }
    const filled = mf.Manifold.union(standing);
    log.push(`mount fill: ${(filled.getProperties().volume - solid.getProperties().volume).toFixed(1)} mm3 added to the case${bodies.length > standing.length ? `, ${bodies.length - standing.length} sliver(s) of air sealed under it closed` : ''}, genus ${solid.genus()} to ${filled.genus()}`);
    handles.splice(handles.indexOf(fill), 1);
    return { solid: filled, fill, log };
  } finally {
    disposeAll(...handles);
  }
}
