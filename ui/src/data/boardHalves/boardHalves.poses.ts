/**
 * boardHalves.poses -- the welled poses and the assignment mirrored: a switch's seat, a finger or thumb move, a thumb
 * cluster shape, and a hand's assignment mapped key for key.
 *
 * The public API is re-exported from `index.ts`.
 */

import { reflectPose } from '../../components/viewport/boardWellPose/boardWellPose.reflect';
import { listOf, objOf, twinIdOf, type Half, type Obj } from './boardHalves.helpers';

/** A finger or thumb move reflected: its offset's x negated, its roll and heading negated (`reflectPose`), its stamp left off. */
export function reflectedMove(move: unknown): Obj {
  const m = objOf(move);
  const pose = reflectPose({
    position: [Number(m.offsetX ?? 0), Number(m.offsetY ?? 0), Number(m.offsetZ ?? 0)],
    rotation: [Number(m.rotX ?? 0), Number(m.rotY ?? 0), Number(m.rotZ ?? 0)],
  });
  const out: Obj = { ...m };
  const set = (field: string, value: number): void => { if (m[field] !== undefined || value !== 0) out[field] = value === 0 ? 0 : value; };
  set('offsetX', pose.position[0]);
  set('offsetY', pose.position[1]);
  set('offsetZ', pose.position[2]);
  set('rotX', pose.rotation[0]);
  set('rotY', pose.rotation[1]);
  set('rotZ', pose.rotation[2]);
  // The twin's move is meant over the twin's own default, which no reflection of the source's stamp measures: it goes
  // unstamped, read over its default as computed when the board loads (and named in the log), stamped at its next Save.
  delete out.stamp;
  return out;
}

/** A switch's seat (`x`, `y`, `rotationDeg`) reflected. */
export const reflectedPlace = (seat: unknown): Obj => {
  const s = objOf(seat);
  return { ...s, x: 0 - Number(s.x), rotationDeg: 0 - Number(s.rotationDeg) };
};

/** A thumb cluster shape reflected in its primary's frame, its keys named for the other half; its lean reflected with
 * it (the turn about x stands, the turns about y and z negate). */
export function reflectedShape(shape: unknown, from: Half): Obj {
  const s = objOf(shape);
  return {
    ...s,
    primaryKeyId: twinIdOf(String(s.primaryKeyId), from),
    primaryRotationDeg: 0 - Number(s.primaryRotationDeg ?? 0),
    ...(s.leanYDeg !== undefined ? { leanYDeg: 0 - Number(s.leanYDeg) } : {}),
    ...(s.leanZDeg !== undefined ? { leanZDeg: 0 - Number(s.leanZDeg) } : {}),
    keys: listOf(s.keys).map((key) => {
      const k = objOf(key);
      const pose = reflectPose({
        position: listOf(k.position).map(Number) as [number, number, number],
        rotation: [Number(k.tiltXDeg ?? 0), Number(k.tiltYDeg ?? 0), Number(k.rotationDeg)],
      });
      return {
        ...k, keyId: twinIdOf(String(k.keyId), from), position: pose.position, tiltXDeg: pose.rotation[0], tiltYDeg: pose.rotation[1], rotationDeg: pose.rotation[2],
      };
    }),
  };
}

/** One hand's assignment with every key mapped by `map`. */
export function mappedHand(hand: unknown, map: (id: string) => string): Obj {
  const h = objOf(hand);
  const ids = (list: unknown): string[] => listOf(list).map((id) => map(String(id)));
  return {
    ...h,
    columns: Object.fromEntries(Object.entries(objOf(h.columns)).map(([column, keys]) => [column, ids(keys)])),
    homeKeys: Object.fromEntries(Object.entries(objOf(h.homeKeys)).map(([column, id]) => [column, map(String(id))])),
    thumbRows: listOf(h.thumbRows).map(ids),
    thumbs: ids(h.thumbs),
    neither: ids(h.neither),
    ...(h.primaryThumb !== undefined ? { primaryThumb: map(String(h.primaryThumb)) } : {}),
  };
}
