/**
 * sculptedPlate.square.lean.ts -- Square the Top's bars in the plate's lean: at each step between two stitched groups
 * the two bars and the bodies beside them paired, found by position (`barLeanPairs`, `overlapInPlan`); and each group's
 * rows' vertices pushed as their pairs leaned them when the bars were placed (`frontPushes`). Pure.
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { MatrixColumn, PlateSocket } from './sculptedPlate.types';
import * as THREE from 'three';
import { type LeanPair, type SidePush } from './sculptedPlate.lean';
import { at, type SquareTop } from './sculptedPlate.square';
import { rowSidePushes } from './sculptedPlate.square.rows';

/** How far body `sj` overlaps bar `si` along its column IN PLAN (the bar's y laid level, on the two top faces' corners:
 * a bar 9 mm over the key beside it still stands beside it), mm; 0 or less when they do not overlap. */
function overlapInPlan(si: PlateSocket, sj: PlateSocket): number {
  const ax = new THREE.Vector3().setFromMatrixColumn(si.worldMatrix, 1).setZ(0).normalize();
  const along = (s: PlateSocket): number[] => [-1, 1].flatMap((ex) => [-1, 1].map((ey) => at(s.worldMatrix, ex * s.tpl.halfX, ey * s.tpl.halfY, 0).sub(si.worldPosition).dot(ax)));
  const yi = along(si), yj = along(sj);
  return Math.min(Math.max(...yi), Math.max(...yj)) - Math.max(Math.min(...yi), Math.min(...yj));
}

/** The lean's pairs of the bars (`matrixLeanPairs` pairs the keys, by row; a bar and its group's top sockets are the
 * front face's pairs, `frontPushes`). On x, at each step between two stitched groups, as ONE join (`LeanPair.join`: the
 * largest need up to the tightest cap pushes them all): the two bars, whose far corners the zipper's chord joins and whose facing ends
 * meet as one (`LeanPair.meet`); and each bar with every body of the other group's adjacent column it overlaps along its
 * column in plan (the blank rule: found by position, never by row; at Medium the pointers' bar stands beside the
 * middle column's top key, L_SW1, 9.9 mm over it). */
export function barLeanPairs(sq: SquareTop, cols: MatrixColumn[], sockets: PlateSocket[]): LeanPair[] {
  const pairs: LeanPair[] = [];
  sq.groups.forEach((g, gi) => {
    const h = sq.groups.at(gi + 1);
    if (!h || !g.zipped[1] || !h.zipped[0]) return;
    const join = `${g.bar.keyId}|${h.bar.keyId}`;
    // the two outer columns' top sockets, whose far corners the two skins' ends ride: in the join, and the two sections
    // lean the way those two step (a pocket beside a gentler skin crosses it in the column gap unless both lean)
    const topA = cols[g.cols[g.cols.length - 1]].sockets[0], topB = cols[h.cols[0]].sockets[0];
    pairs.push({ a: topA, b: topB, axis: 'x', join });
    pairs.push({ a: g.barI, b: h.barI, axis: 'x', join, stepOf: [topA, topB], meet: true });
    for (const j of cols[h.cols[0]].sockets) if (overlapInPlan(g.bar, sockets[j]) > 0) pairs.push({ a: g.barI, b: j, axis: 'x', join });
    for (const j of cols[g.cols[g.cols.length - 1]].sockets) if (overlapInPlan(h.bar, sockets[j]) > 0) pairs.push({ a: j, b: h.barI, axis: 'x', join });
  });
  return pairs;
}

/** The rows' vertices pushed as the bars' placement leaned their pairs (`placeTheBars`, `leanTheFront`,
 * `sculptedPlate.square.rows.ts`): each top socket's far corner out along its far side, each band corner along its
 * sides, the head where the vertex was the higher of its pair, else the foot; and each bar's near end corners (the bar
 * row's end places) in along its near side, so the step between two bars reads them (`leanSockets`). The other places
 * take their pushes in the skin (`skinToTheBar`). `sockets` are the matrix sockets the plate is built with. */
export function frontPushes(sq: SquareTop, sockets: PlateSocket[]): SidePush[] {
  return sq.groups.flatMap((g) => rowSidePushes(g.rows, g.pushes, g.rowBands.map((b) => sockets[b]), (i) => g.chain[i].body, (i) => g.chain[i].sx, (k) => g.rowBands[k],
    g.barI, [g.aSide, -g.aSide]));
}
