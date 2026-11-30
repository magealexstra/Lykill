/**
 * holes.flatFrame.ts -- A FLAT HALF'S WALL as its holes read it (`WallHoleFrameOf`): the outer loop the walls were
 * built on, the floor, the top, the thickness and the draft's lean, and what a new wall hole starts clear of (each
 * seated part's box and band, each PCB part's box and ports, each hole on the wall: the keep-outs the screw rule's
 * taken spans read). The walls hook publishes it and the plate check places its holes on it, so both read one frame.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { HalfRead } from '../CaseMeshRenderer/useEnclosureGeometries/useEnclosureGeometries.sideBuilder';
import { flatPartKeepOuts, seatedOf } from '../CaseMeshRenderer/useEnclosureGeometries/useEnclosureGeometries.sideBuilder/useEnclosureGeometries.sideBuilder.mount';
import type { WallHoleFrameOf, WallHoleKeepOut } from './holes.frames';
import { wallHoleKeepOuts } from './holes.walls';

/** The wall of the read half `read` (`null`: no wall built). */
export function flatWallHoleFrame(read: HalfRead): WallHoleFrameOf | null {
  const r = read.rings;
  if (!r) return null;
  const loop = r.outerContour.map((p) => ({ x: p.x, y: p.y }));
  const lean = { wallThicknessMm: r.frame.wallThicknessMm, leanMm: r.frame.draftExpansionMm };
  const keepOuts: WallHoleKeepOut[] = read.plan?.keepOuts ?? [
    ...flatPartKeepOuts(seatedOf(read.seats), r.frame.baseplateTopZ, read.input.pcbCuts ?? []),
    ...wallHoleKeepOuts(read.input.wallHoles, loop, lean),
  ];
  return { loop, floorZ: r.floorDatumZ, topZ: r.frame.topZ, ...lean, keepOuts: keepOuts.map((k) => ({ name: k.name, ...(k.partId ? { partId: k.partId } : {}), plan: k.plan.map((p) => ({ x: p.x, y: p.y })) })) };
}
