/**
 * sculptedPlate.joinLean.report.ts -- what the join lean tells: the bar's line for each join left short of the web
 * minimum (`joinShortLines`) and the lean's log (`joinLeanLog`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { SOCKET_WEB_MIN_MM } from '../../../shell/socketSolid/socketSolid.webMin';
import type { CautionFigure } from '../../../validation/types';
import { FOOT_PAST_TOP_MM, type JoinLean } from './sculptedPlate.joinLean.types';

/** The bar's line for each join whose web is still under `SOCKET_WEB_MIN_MM` with every push in: its two pieces, the
 * thinnest hull's corners and how thin it stands, and what holds it: the caps that held its pushes (and what it would
 * reach with them lifted), or the geometry (no push of its sides thickens it further); with it the keys the line names
 * and the thickness it reads, the figure an acceptance of the line holds it at. */
export function joinShortLines(jl: JoinLean): { message: string; keyIds: string[]; figure: CautionFigure }[] {
  return jl.joins.flatMap((j) => (j.short ? [{
    message: `the plate's web between ${j.p} and ${j.q} is ${j.leanedMm.toFixed(2)} mm thick at its thinnest (the web at ${j.leanedThinnest}), under the web minimum ${SOCKET_WEB_MIN_MM.toFixed(2)} mm: `
      + (j.short.held.length
        ? `its lean stopped at its caps (${j.short.held.join('; ')}); with them lifted it would reach ${j.short.freeMm.toFixed(2)} mm`
        : `its lean reaches no further: with every cap lifted the sides its web meets bring it to ${j.short.freeMm.toFixed(2)} mm at the most`),
    keyIds: [...new Set([...j.leanedKeyIds, ...j.short.heldKeyIds])],
    figure: { mm: j.leanedMm, worseWhen: 'less' as const },
  }] : []));
}

/** The join lean's log: the rounds the joins leaned in, then one line a join, one for the sides its web meets (each
 * with its head's and its foot's push). */
export function joinLeanLog(jl: JoinLean): string[] {
  const log: string[] = [];
  if (jl.joins.length) log.push(`join lean: ${jl.joins.length} joins leaned in turn, ${jl.settled ? `settled in ${jl.rounds} rounds` : `UNSETTLED after ${jl.rounds} rounds, round ${jl.kept?.round ?? jl.rounds}'s pushes kept (the thickest thinnest hull, ${jl.kept ? jl.kept.mm.toFixed(2) : '-'} mm)`}`);
  for (const j of jl.joins) {
    log.push(`join lean ${j.p} / ${j.q}: ${j.hulls} cross-piece hulls, thinnest ${j.unleanedMm.toFixed(2)} unleaned, ${j.othersMm.toFixed(2)} with the other joins' pushes (${j.thinnest}), `
      + `${j.leanMm > 0 ? `largest push ${j.leanMm.toFixed(3)} mm, thinnest ${j.leanedMm.toFixed(2)} leaned (${j.leanedThinnest})` : 'no lean'}`
      + `${j.short ? `, SHORT of ${SOCKET_WEB_MIN_MM.toFixed(2)}: ${j.short.held.length ? `held at its caps (${j.short.held.join('; ')}), ${j.short.freeMm.toFixed(2)} with them lifted` : `${j.short.freeMm.toFixed(2)} at the most with every cap lifted`}` : ''}`
      + `${j.loose ? `; ${j.loose} hull corners on no side that leans` : ''}`);
    log.push(`join lean ${j.p} / ${j.q} sides the web meets: ${j.sides.length ? j.sides.join(', ') : 'none'}`);
    if (j.shared.length) log.push(`join lean ${j.p} / ${j.q} corners two leaning sides share, one push each: ${j.shared.join(', ')}`);
    if (j.stops.length) log.push(`join lean ${j.p} / ${j.q} feet stopped at the perimeter's top edge (${FOOT_PAST_TOP_MM} mm past it at most): ${j.stops.join(', ')}`);
    if (j.past.length) log.push(`join lean ${j.p} / ${j.q} FEET PAST THE PERIMETER'S TOP EDGE with no push of their own, the tops beside them moved: ${j.past.join(', ')}`);
  }
  return log;
}
