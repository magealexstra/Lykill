/**
 * craftPanel.build.ts -- ONE PANEL'S SOLID. A panel is a faceplate: the flat plate builder (`flat/flatPlate`,
 * `buildFlatPlate`) builds it on the panel's declared outline, with every part that has a band set in it as a socket
 * whole at its own band depth (the plate meets each by its mounting rule: a local boss under a deeper socket, a pocket
 * under a shallower one, the top one plane), every switch's socket set in it as a flat board's key's is (its top face
 * flush with the panel's top, the panel cut through on its band's rectangle, the GLB joined as it is: `craftPanel.parts.ts`),
 * and its screw holes as clearance holes with the screw's head recess from
 * the top face. A Panel's holes are its file's, in the builder's head style; a Box's are its joinery's
 * (`data/smidLoader.blocks.ts`: the top's into the upper blocks' ends, the left's and right's into their side inserts, in
 * each corner), in the box's head style, and a box's wall takes its joinery unioned on (`craftBox.joinery.ts`: the lip
 * along its foot, and on the front and back the corner blocks at the Hardware stage), so a front or back and its blocks are one piece.
 * A box's wall is cut through for the second face of each part seated in a corner it makes with another panel
 * (`craftPanel.corner.ts`): inside its outline a cut-out, across its edge a notch in it.
 *
 * THE CORNER'S JOIN (`craftPanel.corner.ts`, THE UNION) comes after every panel is built: the panels a corner mount links,
 * each built whole with its own mount and cuts, are carried onto the first one's plane and unioned into one printed piece
 * (`joinedCornerPiece`). The mount stands in both cuts and overlaps both panels, so the piece is one solid.
 *
 * THE CUTTER'S HOLES (`SmidPanel.cutter`) are the plate builder's `holeCuts`, as a keyboard plate's are: cut from the
 * panel's section with its cut-outs (the corner cuts among them), before the parts' sockets and their bosses join the
 * plate and before the joinery is unioned on, so a socket, a boss or a block standing in a hole's circle is left whole.
 * Each cut is its size exactly (`holes/holes.cut.ts`). A hole whose centre stands off the panel cuts
 * nothing and is named (`holeLines`), the panel built without it.
 *
 * The panel is as thick as the power switches' sockets are deep, and has no thickness control. Its top face is z 0 and
 * its body runs down; a socket deeper than the panel hangs below it. Nothing here reads a keyboard: the sockets are
 * synthesised records (`craftPanel.parts.ts`), and the plate builder is handed no board socket, because every socket of
 * a panel names its own model.
 *
 * Pure but for the Manifold module: `mf` and the socket models' bytes are handed in.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type * as THREE from 'three';
import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import type { LykillSmid, SmidBoxFace, SmidPanel } from '@/types/lykillSmid';
import type { InsertBoreTolerances } from '@/types/keyboardTypes.fastenerMode';
import { SMID_PANEL_THICKNESS_MM, smidFaceExtentOf } from '@/data/smidLoader.extent';
import { buildFlatPlate, resolveFlatPlateFasteners } from '../flat/flatPlate';
import type { SocketSolidBody } from '../shell/socketSolid';
import { exportTripwireOf } from '../shell/shellExport';
import { bufferGeometryToManifold } from '../manifold/manifoldBufferGeometry';
import { manifoldMeshToBufferGeometry } from '../manifold/manifoldToThree';
import { buildCraftJoinery } from './craftBox.joinery';
import { parseKeySocketBodies } from '../CaseMeshRenderer/useEnclosureGeometries/useEnclosureGeometries.keySockets';
import { craftPanelOutline } from './craftPanel.outline';
import { craftHeadStyleOf, craftSocketModelsOf, craftSocketsOf, type CraftPartPlacement } from './craftPanel.parts';
import {
  craftCornerCutsOn, craftJoinedCornersOf, craftScrewHolesOf, planeOntoOf, type CraftCornerCut, type CraftCornerJoin,
} from './craftPanel.corner';
import type { FlatOutline, FlatOutlinePoint } from '../flat/flatOutline';
import { disposeAll, insideLoop, signedArea, toPolygons } from '../shell/outline2d';
import { planHoleCuts, planHoleOff } from '../holes/holes.cut';

/** One built panel. */
export interface CraftPanelBuild {
  /** The solid the scene draws and the export writes, top face at z 0. */
  geometry: THREE.BufferGeometry;
  /** The genus the printed panel stands at: every socket's, every mounting hole's and every cut-out's. */
  expectedGenus: number;
  /** The plate builder's line for each socket that names a rule or meets the plate off its thickness. */
  bandDepths: string[];
  /** The line for each of the Cutter's holes that stands off the panel and cuts nothing. */
  holeLines: string[];
}

/** A panel that cannot be built because parts stand off it: the parts by id, each with the words of where it stands, so the
 * bar can name each part. */
export class PartsOffPanelError extends Error {
  readonly parts: readonly { partId: string; text: string }[];

  constructor(parts: readonly { partId: string; text: string }[]) {
    super(parts.map((p) => p.text).join('; '));
    this.name = 'PartsOffPanelError';
    this.parts = parts;
  }
}

/** No board socket: the plate builder's template for the sockets that name no model of their own, of which a panel has
 * none. */
function noBoardSocket(mf: ManifoldToplevel): SocketSolidBody {
  return {
    manifold: mf.Manifold.union([]), genus: 0, halfExtentXMm: 0, halfExtentYMm: 0,
    depth: { glbDepthMm: 0, registryDepthMm: 0 }, components: 0,
  };
}

/** The bounds of a panel's outline on its plane, `[minX, minY, maxX, maxY]`. */
function boundsOf(outer: ReadonlyArray<{ x: number; y: number }>): [number, number, number, number] {
  const xs = outer.map((p) => p.x);
  const ys = outer.map((p) => p.y);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/**
 * `outline` and its `cutOuts` with the corner cuts `cuts` taken out (`craftPanel.corner.ts`): a cut inside the outline is
 * one more cut-out, a cut across its edge a notch in it. Throws, naming the parts, for cuts that part the panel in two.
 */
function withCornerCuts(
  mf: ManifoldToplevel, outline: FlatOutline, cutOuts: FlatOutlinePoint[][], cuts: readonly CraftCornerCut[],
): { outline: FlatOutline; cutOuts: FlatOutlinePoint[][] } {
  if (cuts.length === 0) return { outline, cutOuts };
  const outer = new mf.CrossSection([outline.outer.map((p) => [p.x, p.y] as [number, number])], 'Positive');
  const rects = cuts.map((c) => new mf.CrossSection(
    [[[c.minX, c.minY], [c.maxX, c.minY], [c.maxX, c.maxY], [c.minX, c.maxY]]], 'Positive',
  ));
  const all = mf.CrossSection.union(rects);
  const left = outer.subtract(all);
  try {
    const loops = toPolygons(left);
    const outers = loops.filter((l) => signedArea(l) > 0);
    if (outers.length !== 1) {
      throw new PartsOffPanelError(cuts.map((c) => ({
        partId: c.partId, text: `the corner cut for part ${c.partId} parts the panel into ${outers.length} pieces`,
      })));
    }
    const pointsOf = (loop: readonly [number, number][]): FlatOutlinePoint[] => loop.map(([x, y]) => ({ x, y }));
    return {
      outline: { ...outline, outer: pointsOf(outers[0]) },
      cutOuts: [...cutOuts, ...loops.filter((l) => signedArea(l) < 0).map(pointsOf)],
    };
  } finally {
    disposeAll(outer, ...rects, all, left);
  }
}

/** `geometry` with `joinery` unioned on, flat-shaded as the plate builder draws it; `geometry` and `joinery` are freed. */
function withJoinery(mf: ManifoldToplevel, geometry: THREE.BufferGeometry, joinery: Manifold | null): THREE.BufferGeometry {
  if (joinery === null) return geometry;
  const owned: Manifold[] = [joinery];
  try {
    const plate = bufferGeometryToManifold(geometry, mf);
    owned.push(plate);
    const joined = mf.Manifold.union(plate, joinery);
    owned.push(joined);
    if (joined.isEmpty()) throw new Error('the panel is empty with its joinery on');
    const indexed = manifoldMeshToBufferGeometry(joined.getMesh());
    const flat = indexed.toNonIndexed();
    indexed.dispose();
    flat.computeVertexNormals();
    return flat;
  } finally {
    geometry.dispose();
    for (const m of owned) m.delete();
  }
}

/**
 * The panel `panel` of `craft`, which is its face `face`, built: the one build for every face of a craft, its rectangle
 * the face's extent by the edge rule (`smidFaceExtentOf`). `placed` are its parts resolved (`resolveCraftParts`) and
 * `socketBytes` the bytes of every socket model they need, by path; `withBlocks` (a box's Hardware stage) puts a carrying face's
 * corner blocks on. Throws, naming what is wrong, for a panel that cannot be built: a hole or a part standing off the
 * panel (a `PartsOffPanelError` for the parts), a socket model that does not read, a plate the builder rejects.
 */
export function buildCraftPanel(input: {
  mf: ManifoldToplevel;
  craft: LykillSmid;
  face: SmidBoxFace;
  panel: SmidPanel;
  placed: readonly CraftPartPlacement[];
  socketBytes: ReadonlyMap<string, ArrayBuffer>;
  withBlocks: boolean;
  insertBoreToleranceMm: InsertBoreTolerances | undefined;
}): CraftPanelBuild {
  const { mf, craft, face, panel, placed, socketBytes, withBlocks, insertBoreToleranceMm } = input;
  const extent = smidFaceExtentOf(craft, face);
  const drawn = craftPanelOutline(craft.id, panel.outline, extent.xMm, extent.yMm);
  const { outline, cutOuts } = withCornerCuts(mf, drawn.outline, drawn.cutOuts, craftCornerCutsOn(craft, face));

  const [minX, minY, maxX, maxY] = boundsOf(outline.outer);
  // A drawn perimeter is not its bounding box: a part in a notch of it stands off the panel.
  const onPanel = (x: number, y: number): boolean => (panel.outline.shape === 'imported'
    ? insideLoop(outline.outer, x, y)
    : x >= minX && x <= maxX && y >= minY && y <= maxY);
  // A box's holes are its joinery's, never the file's.
  const holes = craft.kind === 'panel' ? craft.panels.top.holes : craftScrewHolesOf(craft, face);
  for (const [i, hole] of holes.entries()) {
    if (!onPanel(hole.x, hole.y)) throw new Error(`mounting hole ${i + 1} at (${hole.x}, ${hole.y}) stands off the panel`);
  }
  const off = placed.filter(({ place }) => !onPanel(place.x, place.y))
    .map(({ part, place }) => ({ partId: part.id, text: `part ${part.id} at (${place.x.toFixed(2)}, ${place.y.toFixed(2)}) stands off the panel` }));
  if (off.length > 0) throw new PartsOffPanelError(off);
  const cutter = panel.cutter ?? [];
  const holeLines = cutter.flatMap((h) => {
    const line = planHoleOff(h, outline.outer, 'the panel');
    return line === null ? [] : [line];
  });

  const bodies = parseKeySocketBodies(mf, craftSocketModelsOf(placed, socketBytes));
  const board = noBoardSocket(mf);
  try {
    const built = buildFlatPlate({
      mf,
      body: board,
      bandFootprint: { minXMm: 0, maxXMm: 0, minYMm: 0, maxYMm: 0 },
      plateHeightMm: SMID_PANEL_THICKNESS_MM,
      keyBodies: bodies,
      sockets: craftSocketsOf(placed),
      outline,
      cutOuts,
      holeCuts: planHoleCuts(cutter),
      wallThicknessMm: 0,
      fasteners: resolveFlatPlateFasteners(holes, craft.screwSize, 'user', { style: craftHeadStyleOf(craft) }),
      plateTopZMm: 0,
      storedRimThicknessMm: null,
      hasPcb: false,
      edgeStyle: null,
      switchType: 'MX',
      boardId: craft.id,
      side: 'left',
      mode: 'full',
    });
    // The joinery is blind and solid: it opens no hole the plate's genus does not count.
    const geometry = withJoinery(mf, built.geometry, buildCraftJoinery(mf, craft, face, withBlocks, insertBoreToleranceMm, craftJoinedCornersOf(craft)));
    return { geometry, expectedGenus: built.expectedGenus, bandDepths: built.bandDepths, holeLines };
  } finally {
    board.manifold.delete();
    for (const body of bodies.values()) body.manifold.delete();
  }
}

/**
 * The line for a built body (`subject`: "The panel of Power box's front", "The baseplate of ...") that is not the solid it
 * was built to be, or null: the export's tripwire (`shell/shellExport`) reads the mesh as one body of the genus it stands
 * at. A mounting hole or a part that breaks through a panel's edge opens a tunnel the build did not count, and reads here.
 */
export function brokenSolidLine(
  mf: ManifoldToplevel, subject: string, built: Pick<CraftPanelBuild, 'geometry' | 'expectedGenus'>,
): string | null {
  const tripwire = exportTripwireOf(mf, built.geometry, built.expectedGenus);
  return tripwire.pass ? null : `${subject} is not one whole solid: ${tripwire.issues.map((i) => i.message).join('; ')}.`;
}

/**
 * THE CORNER'S JOIN (see the header): the panels of `join` of `craft`, built (`builds`, by face, each checked as its own
 * panel), carried onto the owner's plane and unioned into one solid, flat-shaded as the plate builder draws it. The
 * piece's genus is the panels' own, and what the union changes of it read in the geometry built, as the plate builder
 * counts what a PCB part's cut opens: the panels meet face to face along their edges and the mount overlaps them, which
 * only the welded mesh reads truly. The builds' geometries are left as they are.
 */
export function joinedCornerPiece(
  mf: ManifoldToplevel, craft: LykillSmid, join: CraftCornerJoin,
  builds: ReadonlyMap<SmidBoxFace, Pick<CraftPanelBuild, 'geometry' | 'expectedGenus'>>,
): Pick<CraftPanelBuild, 'geometry' | 'expectedGenus'> {
  const faces = [join.owner, ...join.members];
  const owned: Manifold[] = [];
  try {
    let ownGenus = 0;
    let readGenus = 0;
    for (const face of faces) {
      const built = builds.get(face);
      if (built === undefined) throw new Error(`the ${face} panel is not built`);
      const onto = face === join.owner ? null : planeOntoOf(craft, face, join.owner);
      const geometry = onto === null ? built.geometry : built.geometry.clone().applyMatrix4(onto);
      try {
        owned.push(bufferGeometryToManifold(geometry, mf));
        readGenus += exportTripwireOf(mf, geometry, 0).genus;
      } finally {
        if (geometry !== built.geometry) geometry.dispose();
      }
      ownGenus += built.expectedGenus;
    }
    const joined = mf.Manifold.union(owned);
    owned.push(joined);
    const indexed = manifoldMeshToBufferGeometry(joined.getMesh());
    const flat = indexed.toNonIndexed();
    indexed.dispose();
    flat.computeVertexNormals();
    return { geometry: flat, expectedGenus: ownGenus + exportTripwireOf(mf, flat, 0).genus - readGenus };
  } finally {
    for (const m of owned) m.delete();
  }
}
