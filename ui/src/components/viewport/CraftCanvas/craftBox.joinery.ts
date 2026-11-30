/**
 * craftBox.joinery -- WHAT A BOX'S WALL CARRIES BESIDES ITS FACEPLATE, as one solid in the wall's own frame (x right and
 * y up seen from outside, the origin at the middle of its rectangle, its outer face on z 0 and its inner face at the
 * panel's thickness below), which the panel's build unions on (`craftPanel.build.ts`):
 *
 * - THE LIP along the foot of the front, the back, the left and the right, the keyboard's ridge (`RIDGE_OUT_MM` out from
 *   the inner face, `RIDGE_TALL_MM` tall, then the 45-degree chamfer back up to the wall): its underside is the
 *   baseplate's top, so the wall rests on the baseplate and carries the box's weight into it, as a keyboard's walls do.
 *   It runs between the corners: on the faces that carry the blocks (`smidFaceCarriesBlocks`) it reaches into the lower
 *   blocks (one piece), on the others it stops a slip short of them (they are the carriers').
 * - THE CORNER BLOCKS on the faces that carry them, two at each end of the inner face: the upper one down from the wall's
 *   top, the lower one up from its foot (`smidBlockFootMm`), each the joinery's square in plan and its fixed height
 *   (`data/smidLoader.blocks.ts`), with two blind inserts: one in its end on its axis, and the one the left or right
 *   screws into in the end face that looks at it. Between them the face is open. A box too short for two blocks
 *   has them overlap, one solid. The blocks are drawn only at the box's Hardware stage; without them the face is its
 *   faceplate and its lip.
 *
 * The top carries nothing: it lies on the walls and screws into the upper blocks' ends.
 *
 * Pure but for the Manifold module.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { resolveInsertHardware } from '@/data/hardwareCatalog';
import type { InsertBoreTolerances } from '@/types/keyboardTypes.fastenerMode';
import { SMID_PANEL_THICKNESS_MM, smidFaceExtentOf } from '@/data/smidLoader.extent';
import {
  SMID_BASEPLATE_TOP_MM, smidJoineryOf, smidBlockEndsMm, smidBlockFootMm, smidFaceCarriesBlocks, smidSideInsertHeights, type SmidBlockCorner,
} from '@/data/smidLoader.blocks';
import type { LykillSmid, SmidBoxFace } from '@/types/lykillSmid';
import { RIDGE_OUT_MM, RIDGE_TALL_MM } from '../enclosure/baseplateGenerator';
import { buildCavitySolid, insertHoleProfile } from '../shell/shellCavity';
import { BASEPLATE_EDGE_SLIP_MM } from '../../../data/baseplateStack';

/** How far a lip or a block reaches into the solid it is unioned on, so the union fuses, mm. */
const FUSE_MM = 0.2;

/**
 * The lip and the blocks `face` of box `craft` carries, in the face's own frame, the blocks only `withBlocks`; null for the
 * top and for a Panel. The blocks' inserts are bored at the catalog's diameter plus the export's tolerance for the size
 * (`insertBoreToleranceMm`); the blocks themselves stay the size the screw fixes. A corner of `joinedCorners`, whose two panels
 * print as one piece, has its blocks with no side inserts. Caller owns it.
 */
export function buildCraftJoinery(
  mf: ManifoldToplevel, craft: LykillSmid, face: SmidBoxFace, withBlocks: boolean, insertBoreToleranceMm: InsertBoreTolerances | undefined,
  joinedCorners: readonly Pick<SmidBlockCorner, 'signX' | 'signY'>[] = [],
): Manifold | null {
  if (craft.kind !== 'box' || face === 'top') return null;
  const T = SMID_PANEL_THICKNESS_MM;
  const { xMm: extentX, yMm: heightMm } = smidFaceExtentOf(craft, face);
  const { blockSquareMm: S, blockHeightMm: H } = smidJoineryOf(craft.screwSize);
  const carriesBlocks = smidFaceCarriesBlocks(face);
  const bottomY = -heightMm / 2;

  const owned: Manifold[] = [];
  const track = (m: Manifold): Manifold => {
    owned.push(m);
    return m;
  };
  try {
    // The lip's section: X the depth from the outer face, Y up the wall; extruded along the wall's x.
    const lipY = bottomY + SMID_BASEPLATE_TOP_MM;
    const section: Array<[number, number]> = [
      [T - FUSE_MM, lipY],
      [T + RIDGE_OUT_MM, lipY],
      [T + RIDGE_OUT_MM, lipY + RIDGE_TALL_MM],
      [T - FUSE_MM, lipY + RIDGE_TALL_MM + RIDGE_OUT_MM + FUSE_MM],
    ];
    // A carrying face runs the box's full length, so its blocks stand a panel thickness in from its ends and the lip
    // reaches into them; a screwed face fits between the carriers, its end at the blocks' outer faces, and its lip stops
    // a slip short of them.
    const halfRunMm = carriesBlocks ? extentX / 2 - T - S + FUSE_MM : extentX / 2 - S - BASEPLATE_EDGE_SLIP_MM;
    const parts: Manifold[] = [];
    if (halfRunMm > 0) {
      // Turned a quarter about y, the section's X becomes the depth into the box (-z) and the extrusion runs along x.
      const lip = track(track(track(mf.Manifold.extrude([section], 2 * halfRunMm)).rotate([0, 90, 0])).translate([-halfRunMm, 0, 0]));
      parts.push(lip);
    }

    const cutters: Manifold[] = [];
    if (carriesBlocks && withBlocks) {
      const footY = bottomY + smidBlockFootMm(craft);
      const topY = heightMm / 2;
      const profile = insertHoleProfile(resolveInsertHardware(craft.screwSize, insertBoreToleranceMm));
      const cavity = track(buildCavitySolid(mf, profile));
      const { upperMm, lowerMm } = smidSideInsertHeights(craft);
      const zc = -T - S / 2;
      // A cavity runs down -z from its mouth: turned about x by -90 degrees it runs -y, by +90 +y; about y by +90 it
      // runs -x, by -90 +x.
      const placed = (turn: [number, number, number], at: [number, number, number]): Manifold => track(track(cavity.rotate(turn)).translate(at));
      const ends = smidBlockEndsMm(craft);
      for (const xc of ends) {
        const end = Math.sign(xc);
        // Each block reaches a fuse into the wall it stands on; the upper hangs from the top, the lower stands on its foot.
        const block = (fromY: number): Manifold => track(track(mf.Manifold.cube([S, H, S + FUSE_MM])).translate([xc - S / 2, fromY, -T - S]));
        parts.push(block(topY - H), block(footY));
        cutters.push(placed([-90, 0, 0], [xc, topY, zc]), placed([90, 0, 0], [xc, footY, zc]));
        // The back's x runs against the world's. A corner whose two panels print as one takes no side screws.
        const signX = face === 'back' ? -end : end;
        const signY = face === 'back' ? 1 : -1;
        if (!joinedCorners.some((j) => j.signX === signX && j.signY === signY)) {
          cutters.push(
            placed([0, end * 90, 0], [xc + end * S / 2, upperMm, zc]),
            placed([0, end * 90, 0], [xc + end * S / 2, lowerMm, zc]),
          );
        }
      }
    }
    if (parts.length === 0) return null;
    const joined = parts.length === 1 ? parts[0] : track(mf.Manifold.union(parts));
    const cut = cutters.length === 0 ? joined : track(mf.Manifold.difference(joined, track(mf.Manifold.union(cutters))));
    // The caller's: kept out of the handles freed here.
    owned.splice(owned.indexOf(cut), 1);
    return cut;
  } finally {
    for (const m of new Set(owned)) m.delete();
  }
}
