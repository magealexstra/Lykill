/**
 * craftExport -- what the Export tab writes of the open craft: its pieces, each the solid the viewport draws, laid the
 * way it prints. A Panel is one piece, one STL. A Box is one piece per panel (the top, the front, the back, the left and
 * the right) and, at the Hardware stage, the baseplate; the front and back are the panels the viewport draws, with their
 * corner blocks at that stage, so the pieces are what the net shows and what the box is joined from. The panels a corner
 * mount joins are one piece, named by its panels (`back-left`), lying on the first one's outer face. A box's pieces
 * are packed in one zip of STLs named by the craft and the piece (`<id>_<piece>.stl`, `<id>_box.zip`).
 *
 * Every piece lies on its outer face: a panel is built in the net's own frame (its outer face up, the body and the
 * blocks below it), which the print turns over (`printOrientedGeometry`, the walls' top-down); the baseplate is built in
 * the assembled box, and the net turns it over to show its underside, which the print turns back, so it prints on the
 * underside with the screw recesses and the feet's pockets on the bed.
 *
 * The export's tripwire reads every piece first (one body, the genus the piece stands at); a piece that is not built or
 * is not one whole solid is named in the craft's collisions bar and nothing is written.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import { ACTION_FAILURES, useCraftStore, type BuiltPanel } from '@/stores/craftStore';
import type { LykillSmid, SmidBoxFace } from '@/types/lykillSmid';
import { SMID_BOX_FACES } from '@/types/lykillSmid';
import { brokenSolidLine } from '@/components/viewport/CraftCanvas/craftPanel.build';
import { netBaseplateFrameOf } from '@/components/viewport/CraftCanvas/craftBox.frames';
import { craftCornerJoinsOf } from '@/components/viewport/CraftCanvas/craftPanel.corner';
import { getManifold } from '@/components/viewport/manifold';
import { printOrientedGeometry } from '@/components/viewport/shell/shellExport';
import { buildZipArchive, downloadBlob, exportBufferGeometryToBinarySTL } from '@/services/exportService';

/** One piece of the export. */
interface CraftPiece {
  /** The piece's name in its file: `panel` for a Panel, else the face or `baseplate`. */
  name: string;
  /** The piece as the bar names it: "The front of Power box". */
  subject: string;
  /** The solid the viewport draws, or null where it is not built. */
  built: BuiltPanel | null;
  /** The solid laid as it prints, a copy the caller disposes. */
  lay: (geometry: THREE.BufferGeometry) => THREE.BufferGeometry;
}

/** What the pieces are read from: the open craft, its stage and what the scene built. */
type ExportState = Pick<ReturnType<typeof useCraftStore.getState>, 'open' | 'stage' | 'builtFaces' | 'builtBaseplate'>;

const faceDown = (geometry: THREE.BufferGeometry): THREE.BufferGeometry => printOrientedGeometry(geometry, 'top-down');

/** The baseplate on its underside: turned as the net turns it (a half turn about x), then as the walls print. */
function baseplateDown(craft: LykillSmid, geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const inNet = geometry.clone().applyMatrix4(new THREE.Matrix4().extractRotation(netBaseplateFrameOf(craft)));
  try {
    return faceDown(inNet);
  } finally {
    inNet.dispose();
  }
}

/** The pieces the open craft exports at its stage: a Panel's, or a Box's five panels and, at `hardware`, its baseplate.
 * A piece built at another stage than the craft's is not built yet. None with no craft loaded. */
function craftPiecesOf(state: ExportState): CraftPiece[] {
  const craft = state.open?.file ?? null;
  if (craft === null) return [];
  const faces = state.builtFaces !== null && state.builtFaces.stage === state.stage ? state.builtFaces.faces : {};
  if (craft.kind === 'panel') {
    return [{ name: 'panel', subject: `The panel of ${craft.name}`, built: faces.top ?? null, lay: faceDown }];
  }
  // The panels a corner mount joins are one piece, held under the first of them (`craftCornerJoinsOf`).
  const joins = craftCornerJoinsOf(craft);
  const joined = new Set(joins.flatMap((j) => j.members));
  const pieces: CraftPiece[] = SMID_BOX_FACES.filter((face) => !joined.has(face)).map((face: SmidBoxFace) => {
    const together = [face, ...(joins.find((j) => j.owner === face)?.members ?? [])];
    return { name: together.join('-'), subject: `The ${together.join(' and ')} of ${craft.name}`, built: faces[face] ?? null, lay: faceDown };
  });
  if (state.stage === 'hardware') {
    pieces.push({
      name: 'baseplate', subject: `The baseplate of ${craft.name}`, built: state.builtBaseplate,
      lay: (geometry) => baseplateDown(craft, geometry),
    });
  }
  return pieces;
}

/** Whether every piece of the export is built; the card's button waits for it. */
export const selectIsExportBuilt = (state: ExportState): boolean => {
  const pieces = craftPiecesOf(state);
  return pieces.length > 0 && pieces.every((piece) => piece.built !== null);
};

/** The bar carries `lines` and nothing is written. */
function refuse(lines: readonly string[]): false {
  const [first, ...rest] = lines;
  useCraftStore.getState().setFailures(ACTION_FAILURES, [`Nothing was exported. ${first}`, ...rest].map((message) => ({ message })));
  return false;
}

/** One piece as the dev channel reports it: its name, whether it is built, its triangles and the genus it stands at. */
export interface CraftPieceReadout {
  name: string;
  built: boolean;
  triangles: number | null;
  genus: number | null;
}

/** The export's pieces as they stand, nothing written: what `exportCraft` would write and what it would refuse. */
export function craftExportReadout(): { craftId: string | null; pieces: CraftPieceReadout[] } {
  const state = useCraftStore.getState();
  return {
    craftId: state.open?.id ?? null,
    pieces: craftPiecesOf(state).map((piece) => ({
      name: piece.name,
      built: piece.built !== null,
      triangles: piece.built === null ? null : piece.built.geometry.getAttribute('position').count / 3,
      genus: piece.built?.expectedGenus ?? null,
    })),
  };
}

/**
 * Export: the open craft's pieces written. A Panel downloads as `<id>_panel.stl`; a Box downloads as one zip,
 * `<id>_box.zip`, with `<id>_<piece>.stl` for each piece. Every piece is laid as it prints and read by the tripwire first;
 * a piece not built, or not one whole solid, is named in the collisions bar, each on a line, and nothing is written.
 */
export async function exportCraft(): Promise<boolean> {
  const state = useCraftStore.getState();
  const craft = state.open?.file ?? null;
  if (craft === null || state.open === null) return refuse(['No craft is loaded.']);
  const { id } = state.open;
  const pieces = craftPiecesOf(state);

  const notBuilt = pieces.filter((piece) => piece.built === null);
  if (notBuilt.length > 0) {
    return refuse(notBuilt.map((piece) => `${piece.subject} is not built: the collisions bar says why, or it is still building.`));
  }
  const solids = pieces.flatMap((piece) => (piece.built === null ? [] : [{ piece, built: piece.built }]));
  const mf = await getManifold();
  const broken = solids.flatMap(({ piece, built }) => {
    const line = brokenSolidLine(mf, piece.subject, built);
    return line === null ? [] : [line];
  });
  if (broken.length > 0) return refuse(broken);

  const files = solids.map(({ piece, built }) => {
    const laid = piece.lay(built.geometry);
    try {
      return { name: `${id}_${piece.name}.stl`, bytes: exportBufferGeometryToBinarySTL(laid, `Lykill ${id} ${piece.name}`) };
    } finally {
      laid.dispose();
    }
  });
  if (craft.kind === 'panel') {
    downloadBlob(new Blob([files[0].bytes as BlobPart], { type: 'model/stl' }), files[0].name);
  } else {
    downloadBlob(buildZipArchive(files.map((file) => ({ name: file.name, content: file.bytes }))), `${id}_box.zip`);
  }
  useCraftStore.getState().setFailures(ACTION_FAILURES, []);
  return true;
}
