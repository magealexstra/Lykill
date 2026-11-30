/**
 * mountToWall.asset.ts -- a part's mount as the rule takes it: its GLB welded into one solid (`parseSocketGlb`, the
 * same reader the sockets use), in THE SEATED FRAME (`data/wallParts.ts`: a mount whose file has its wall-facing end at
 * the high z is turned half a turn about its y here); the mount carries its own windows and bores, as its folder
 * declares them (`WallPartMountSpec.openings`). And the rule's input for a half from it, with the part's box
 * (`parentBoxOf`, `mountToWall.box.ts`).
 *
 * A PCB part's ports (`portOpeningsOf`: its `dimensions.json`'s `ports`, each on its connection type's profile under
 * `portProfiles`) are read here for the PCB door's cutter (`mountToWall.pcbCut.ts`).
 *
 * `mountAssetFromBytes` is pure (bytes in); `loadPartMountAsset` reads the GLB once per mount in the app (fetch), the
 * plate check reads it off disk and calls the pure one.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { ManifoldToplevel } from 'manifold-3d';
import type { LykillPartSeat } from '@/types/lykillBoard';
import { mountFaceSign, type WallPartMountSpec, type WallPartOption } from '@/data/wallParts';
import { bareBodyOf, parentBoxOf, seatBoxOf } from './mountToWall.box';
import { seatedBandOf } from './mountToWall.band';
import { declaredWallFitOf, fitWallOf } from './mountToWall.fit';
import { seatedArmsOf } from './mountToWall.arms';
import { getManifold } from '../manifold';
import { parseSocketGlb } from '../shell/socketSolid';
import type { MountHand, MountOpening, MountToWallInput, PortProfile } from './mountToWall.types';
import type { WallPartKind } from '@/types/keyboardTypes.partSeat';
import type { LykillPartFit } from '@/types/lykillBoard.partSeat';
import type { AnchorMatrix } from './mountToWall.anchor';

/** A mount as loaded: its welded solid in the seated frame, or why there is none. */
export interface PartMountAsset {
  mesh: { vertProperties: Float32Array; triVerts: Uint32Array } | null;
  meshFailure: string | null;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

const triple = (v: unknown): v is [number, number, number] =>
  Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n));
const pair = (v: unknown): v is [number, number] =>
  Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === 'number' && Number.isFinite(n) && n > 0);

/** The profile `type` in the file's `portProfiles` (parsed). Throws, naming the file, where it is missing or not whole:
 * a rectangle's corner radius at most half its short side, a round's size its diameter twice and its corner half
 * of it, a clearance not below 0. */
function profileOf(profiles: unknown, type: string, file: string): PortProfile {
  const p = isRecord(profiles) ? profiles[type] : undefined;
  if (!isRecord(p) || (p.shape !== 'rect' && p.shape !== 'round') || !pair(p.sizeMm) || typeof p.cornerMm !== 'number' || typeof p.clearanceMm !== 'number' || p.clearanceMm < 0) {
    throw new Error(`${file}: portProfiles.${type} needs shape (rect or round), sizeMm, cornerMm and clearanceMm`);
  }
  const [w, h] = p.sizeMm;
  const whole = p.shape === 'round' ? w === h && p.cornerMm === w / 2 : p.cornerMm >= 0 && p.cornerMm <= Math.min(w, h) / 2;
  if (!whole) throw new Error(`${file}: portProfiles.${type}: a ${p.shape}'s corner does not fit its size`);
  return { type, shape: p.shape, sizeMm: [w, h], cornerMm: p.cornerMm, clearanceMm: p.clearanceMm };
}

/** The ports of a PCB part's `dimensions.json` (parsed; `variant`'s entry where it names one), in the part's model
 * frame: each port names its connection type's profile (`portProfiles`), its face's centre (`faceCentreMm`), the axis
 * out of the face and the profile's width direction, where the hole starts behind the face and the connector's own
 * section (`shellMm`); empty where it names none. Throws, naming `file`, on a port that is not whole. */
export function portOpeningsOf(dimensions: unknown, variant: string | undefined, file: string): MountOpening[] {
  const block = isRecord(dimensions) ? dimensions.ports : undefined;
  const ports = variant ? (isRecord(block) ? block[variant] : undefined) : block;
  if (!Array.isArray(ports)) return [];
  const profiles = isRecord(dimensions) ? dimensions.portProfiles : undefined;
  return ports.map((p): MountOpening => {
    if (!isRecord(p) || typeof p.name !== 'string' || typeof p.profile !== 'string' || !triple(p.faceCentreMm) || !triple(p.axis)
      || !triple(p.widthAxis) || typeof p.holeStartBehindFaceMm !== 'number' || p.holeStartBehindFaceMm < 0 || !pair(p.shellMm)) {
      throw new Error(`${file}: each port needs name, profile, faceCentreMm, axis, widthAxis, holeStartBehindFaceMm and shellMm`);
    }
    return {
      name: p.name, profile: profileOf(profiles, p.profile, file),
      faceCentreMm: p.faceCentreMm, axis: p.axis, widthAxis: p.widthAxis, holeStartBehindFaceMm: p.holeStartBehindFaceMm, shellMm: p.shellMm,
    };
  });
}

/** The mount from its GLB's bytes: welded (a mesh that is not one closed solid is a failure, not a throw), turned into
 * the seated frame. */
export function mountAssetFromBytes(mf: ManifoldToplevel, glb: ArrayBuffer, spec: WallPartMountSpec): PartMountAsset {
  const sign = mountFaceSign(spec);
  try {
    const body = parseSocketGlb(glb, mf, 0, spec.glbPath);
    try {
      if (body.components !== 1) return { mesh: null, meshFailure: `its mount mesh is ${body.components} bodies, not one solid` };
      const m = body.manifold.getMesh();
      const vertProperties = new Float32Array((m.vertProperties.length / m.numProp) * 3);
      for (let i = 0, j = 0; i < m.vertProperties.length; i += m.numProp, j += 3) {
        // The half turn about y (x and z negated) is a rotation: the triangles keep their winding.
        vertProperties[j] = m.vertProperties[i] * sign; vertProperties[j + 1] = m.vertProperties[i + 1]; vertProperties[j + 2] = m.vertProperties[i + 2] * sign;
      }
      return { mesh: { vertProperties, triVerts: Uint32Array.from(m.triVerts) }, meshFailure: null };
    } finally {
      body.manifold.delete();
    }
  } catch (err) {
    return { mesh: null, meshFailure: `its mount mesh is not a closed solid (${err instanceof Error ? err.message : String(err)})` };
  }
}

const loads = new Map<string, Promise<PartMountAsset>>();

/** The mount of `spec`, read and welded once per mount in the app. */
export function loadPartMountAsset(spec: WallPartMountSpec): Promise<PartMountAsset> {
  const key = `${spec.glbPath}|${spec.variant ?? ''}`;
  let load = loads.get(key);
  if (!load) {
    load = (async () => {
      const [mf, glb] = await Promise.all([
        getManifold(),
        fetch(spec.glbPath).then((r) => { if (!r.ok) throw new Error(`${spec.glbPath}: ${r.status}`); return r.arrayBuffer(); }),
      ]);
      return mountAssetFromBytes(mf, glb, spec);
    })();
    load.catch(() => loads.delete(key));
    loads.set(key, load);
  }
  return load;
}

/** A failed load as an asset: no solid, its reason. */
export const failedMountAsset = (why: string): PartMountAsset => ({ mesh: null, meshFailure: why });

/** The rule's input for one part on one half: its instance (its id, its kind, the bar's name for it and its own numbers
 * over the declared ones, `fit`: they set its box's clearance and the room it keeps on a wall) and option, its mount as loaded (`null` while it loads
 * or when it has none), the half's seat (`null`: the default), the half, whether the instance's cut is on (off: the
 * part is drawn and not set in), whether it is read over its span (`spannedOnHalf`) and the half's anchor its place along
 * a welled wall is measured from (`MountToWallInput.anchor`). A part with no seat box (`seatBoxOf`) has no input: the
 * figures its file lacks, named. */
export function mountInputOf(
  part: { id: string; kind: WallPartKind; partName: string; fit?: LykillPartFit }, option: WallPartOption, asset: PartMountAsset | null, seat: LykillPartSeat | null, hand: MountHand, cut: boolean, spanned: boolean,
  anchor: AnchorMatrix,
): MountToWallInput | { missing: string } {
  const box = seatBoxOf(option);
  if ('missing' in box) return box;
  const mesh = option.mount ? asset?.mesh ?? null : null;
  const meshFailure = option.mount ? (asset ? asset.meshFailure : 'its mount has not loaded') : null;
  const parent = parentBoxOf(option, part.fit);
  const keepOut = 'box' in parent ? parent.box : null;
  return {
    id: part.id,
    kind: part.kind,
    partName: part.partName,
    label: option.label,
    mesh,
    meshFailure,
    band: option.mount ? seatedBandOf(option.mount) : null,
    arms: option.mount ? seatedArmsOf(option.mount) : [],
    openings: option.mount?.openings ?? [],
    setIn: cut,
    face: option.mount?.wallFace ?? null,
    landing: option.landing ?? null,
    box,
    keepOut,
    keepOutFailure: 'missing' in parent ? parent.missing : null,
    wallFit: fitWallOf(declaredWallFitOf(option), part.fit),
    body: bareBodyOf(option),
    seat,
    anchor,
    hand,
    leaveUnposed: false,
    spanned,
    key: [part.id, part.kind, part.partName, option.value, option.mount?.glbPath ?? 'no mount', mesh ? `${mesh.triVerts.length / 3} tris` : meshFailure ?? 'none', hand, spanned ? 'span' : 'body', seat ? JSON.stringify(seat) : 'default', `anchor ${anchor.join(',')}`, cut ? 'set in' : 'not set in', part.fit ? JSON.stringify(part.fit) : 'declared', keepOut ? JSON.stringify(keepOut) : 'no box'].join('|'),
  };
}
