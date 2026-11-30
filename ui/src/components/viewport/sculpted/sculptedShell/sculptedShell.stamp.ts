/**
 * sculptedShell.stamp.ts -- the state version of a sculpted half.
 *
 * One text names every input the shell is built from: the board and side, the socket asset and its depth, each
 * socket's pose (`socketPosesKey`, the stage cache's key too), and the flange; with the flange off, the baseplate
 * mode's too: the screw size (the count is the screw rule's, read from the poses), its head style, the baseplate's
 * thickness, the feet, and the magnet joint when the mode is magnets. Then the edit layer's inputs: the wall sliders and
 * the user's notch toggles (the map holds nothing else; the rules' verdicts follow from the poses the text
 * already names), the parts on the walls, and the Cutter's holes of the half. The baseplate is built with the shell, so the one stamp versions both.
 *
 * The stamp (`computeSculptedShellStamp`) is those inputs and what the builds' results hand the half: the board's
 * stored height as the half's build reads it (`HalfHeightRead`: its own entry, and the other half's floor only as the
 * meet uses it), the very read the build is handed, so the other half's write moves the stamp only where it can move
 * this half's floor; and whether a live drag runs, which the floor's margin reads (`sculptedShell.build.ts`). The stamp
 * says what to build; it is not what counts as an edit (`projectStore.ts` drops a once-built stage on a change of the
 * design, never on a move of the stamp).
 *
 * The live (walls-only) frame, the complete coarse shell and the export's solid carry the stamp they were built from;
 * the viewport swaps to the export's solid only when its stamp is the current one, and the export gate
 * (`shell/shellExport`) refuses a bound mesh whose stamp is not. It is the same role `computeFlatPlateStamp` plays for
 * the flat engine; there is no other version counter.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { SocketCriticalPoints3D } from '../../shell/socketSolid';
import type { SculptedFlangeParams } from '../sculptedWalls';
import type { SculptedShellBaseplateInput } from './sculptedShell.mounting';
import type { HalfHeightRead } from './sculptedShell.storedHeight';
import { mountInsertBore, resolveInsertHardware } from '@/data/hardwareCatalog';
import { socketPosesKey } from '../sculptedEdits/sculptedEdits.rebuild';

const FNV_OFFSET = 0x811c9dc5;

/** FNV-1a, 32 bit, over `text` from the state `hash`. Not cryptographic: it only has to change when an input
 * changes. */
function fnv(text: string, hash: number): number {
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
}

const hex = (hash: number): string => hash.toString(16).padStart(8, '0');

/** 1e-4 mm (and 1e-4 of a unit rotation entry): float noise in an unchanged input keeps the stamp. */
const q = (value: number): string => (Math.round(value * 10000) / 10000).toFixed(4);

export interface SculptedShellStampInput {
  boardId: string;
  side: 'left' | 'right';
  socketAssetUrl: string;
  socketDepthMm: number;
  sockets: SocketCriticalPoints3D[];
  flange: Pick<SculptedFlangeParams, 'enabled' | 'heightMm' | 'widthMm' | 'thicknessMm' | 'holeCount'>;
  /** The baseplate mode's inputs; `null` with the flange on (they build nothing then). */
  baseplate: SculptedShellBaseplateInput | null;
  /** The edit layer's inputs as one string (`useSculptedEditInputs`): the wall sliders, the notch toggles,
   * the board height. */
  edits: string;
  /** The board's stored height as the build reads it (`halfHeightReadOf`), the read handed to the build; named in the
   * stamp only. */
  height: HalfHeightRead;
  /** A live drag runs (a slider or a gizmo drag): the build keeps the drag's floor margin, so it is named in the stamp
   * only, and the release moves the stamp and asks the build that solves the least floor again. */
  dragging: boolean;
  /** The mounts of the parts on the walls (`partMountsKey` of all of them); absent with none. */
  mount?: string;
  /** The Cutter's holes of the half and their clearance, as one string; absent with none. */
  holes?: string;
}

/** The baseplate's inputs. */
function baseplateKey(b: SculptedShellBaseplateInput): string {
  const feet = `feet ${JSON.stringify(b.feet)}`;
  const magnet = b.magnet ? ` magnet ${b.magnet.spec.size} ${q(b.magnet.seatClearanceMm)}` : '';
  const insert = resolveInsertHardware(b.screwSize, b.insertBoreToleranceMm);
  const bore = ` bore ${q(insert.pilotDiameter)} deep ${q(insert.pilotDepth)}`;
  const mount = b.feet.settings.mountLegEnabled ? mountInsertBore(b.feet.settings.mountLegInsert, b.insertBoreToleranceMm) : null;
  const mountBore = mount ? ` mount bore ${q(mount.diameterMm)} deep ${q(mount.depthMm)}` : '';
  return `baseplate ${b.screwSize} ${b.headStyle} ${q(b.baseplateThicknessMm)} count ${b.askedScrewCount} ${feet}${magnet}${bore}${mountBore}`;
}

/** The half's stamp (see the header). */
export function computeSculptedShellStamp(input: SculptedShellStampInput): string {
  const f = input.flange;
  const baseplate = !f.enabled && input.baseplate ? input.baseplate : null;
  const inputs = [
    input.boardId,
    input.side,
    input.socketAssetUrl,
    q(input.socketDepthMm),
    socketPosesKey(input.sockets),
    f.enabled ? `flange ${q(f.heightMm)} ${q(f.widthMm)} ${q(f.thicknessMm)} ${f.holeCount}` : 'no flange',
    baseplate ? baseplateKey(baseplate) : 'no baseplate',
    input.edits,
    ...(input.mount ? [`mount ${input.mount}`] : []),
    ...(input.holes ? [`holes ${input.holes}`] : []),
  ].join('|');
  const inputHash = fnv(inputs, FNV_OFFSET);
  return hex(fnv(`|stored ${JSON.stringify(input.height)}|${input.dragging ? 'dragging' : 'still'}`, inputHash));
}
