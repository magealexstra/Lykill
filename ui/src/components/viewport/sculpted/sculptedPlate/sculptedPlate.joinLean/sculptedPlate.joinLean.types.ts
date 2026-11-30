/**
 * sculptedPlate.joinLean.types.ts -- the join lean's records (a piece, a side, a plan point's home, a side the web
 * meets, a corner push, a join's record, the lean as judged) and its figures (the rounds, the search's steps, the
 * feet's bound).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { Vec3 } from 'manifold-3d';
import type { CTri, PlateSocket, Soup } from '../sculptedPlate.types';
import { BUILD_TOLERANCE_MM } from '@/data/printFigures';
import { type SidePush } from '../sculptedPlate.lean';

// =============================================================================
// The join lean
// =============================================================================

/** One piece the web ties to the others (`buildWebHulls`): the finger matrix, the thumb block or a lone piece, placed
 * and leaned by its own pairs: its soup, its sockets (body `b` is `socks[b]`), the bodies that are this piece (a lone
 * piece is one body of the lone pieces' soup), and the sides inside it (`body|axis|sign`): the sides its own pairs face
 * each other by (`leanSockets`'s `paired`) and the sides its zippers join (`chainSides`). A side inside a piece never
 * takes a join's push. */
export interface JoinPiece {
  name: string;
  S: Soup;
  socks: PlateSocket[];
  bodies: number[];
  inner: Set<string>;
}

/** A side of one of a piece's bodies: axis 0 x, 1 y, and its sign. */
export interface FaceSide {
  body: number;
  axis: 0 | 1;
  sign: number;
}

/** Where a plan point is: its piece (the plan's participant), its body among the piece's sockets, its place in that
 * body's frame (the template's, unleaned). */
export interface PointHome {
  pi: number;
  body: number;
  local: Vec3;
}

/** A side a join's web meets: its piece and side; the bodies of the other piece the hulls run to (the head's caps are
 * read against them); the stretch of the side the hulls meet, as the corners at its ends (`ends`: each corner's sign on
 * the other axis; both where the hulls meet both corners, or a point between them), and those hulls. Only that stretch
 * takes the join's pushes. */
export interface WebSide {
  pi: number;
  f: FaceSide;
  meets: Set<number>;
  ends: Set<number>;
  tris: Set<CTri>;
  /** The end the join's one L leans: true its head, false its foot, null where neither thickens its thinnest hull
   * (read off the slopes at no push). */
  head: boolean | null;
  /** The thinnest hull's thickness per mm of push at no push, the head's and the foot's. */
  slopes: [number, number];
}

/** What a corner push's cap is: the head's room (the rules of `sculptedPlate.lean.ts` and the plan), the foot's
 * reach (its socket's widest half), or the perimeter's top edge the foot hangs under (`FOOT_PAST_TOP_MM`). */
export type CapKind = 'room' | 'reach' | 'perimeter';

/** One corner of a body a join pushes: its join (`k`), piece, body and corner (its x and y signs), head or foot, its
 * push's direction in the body's frame, unit on x and y (the side's own normal where one leaning side has the corner,
 * the plan line from the corner toward the other piece's hull corners where two leaning sides share it), the leaning
 * sides it is a corner of, and whether it is the end those sides lean by the join's one L (`WebSide.head`). It moves
 * by its own L along that direction, once. */
export interface CornerPush {
  k: number;
  pi: number;
  body: number;
  sx: number;
  sy: number;
  head: boolean;
  u: [number, number];
  sides: WebSide[];
  one: boolean;
}

/** One join as judged: two pieces, their cross-piece hulls, the sides that lean and their pushes. */
interface JoinRecord {
  p: string;
  q: string;
  hulls: number;
  /** Each side the web meets, with its head's and its foot's largest push, and its corner where the stretch is one
   * corner. */
  sides: string[];
  /** Each corner two leaning sides share, with its one push's direction in its frame. */
  shared: string[];
  /** Each foot the perimeter's top edge stopped, and where. */
  stops: string[];
  /** Each foot left past its perimeter top edges even with no push of its own (the tops beside it moved out past it). */
  past: string[];
  /** Hull corners with no side that leans (a point off its box's sides, or whose sides are inside its piece, face away
   * from the other piece or are a kept notch's faces): such a corner moves with no join push. */
  loose: number;
  /** The thinnest cross-piece hull with no join pushed. */
  unleanedMm: number;
  /** The thinnest cross-piece hull with every other join's pushes in and this join's none. */
  othersMm: number;
  /** The hull `othersMm` is read on. */
  thinnest: string;
  /** The join's largest corner push. */
  leanMm: number;
  /** The thinnest cross-piece hull with every join's pushes in. */
  leanedMm: number;
  /** The hull `leanedMm` is read on. */
  leanedThinnest: string;
  /** The keys `leanedThinnest` names, once each. */
  leanedKeyIds: string[];
  /** Short of `SOCKET_WEB_MIN_MM`: the thinnest hull the join's pushes reach with every cap lifted (each push up to its
   * box's width), and the pushes held at a cap that the lifted search took further (`heldKeyIds`: the keys they name,
   * once each); null when the join reaches it. */
  short: { freeMm: number; held: string[]; heldKeyIds: string[] } | null;
}

/** The joins judged on the drawn plan: each piece's side pushes (by piece index), the records, whether any join
 * leans, the kept notches' faces a hull met that stand as posed (by `joinSideKey`), and the rounds the joins leaned
 * in turn (`settled` false where the last round still moved a push; `kept` then names the round whose pushes were kept,
 * the one whose thinnest hull over every join is thickest, and that hull's web, mm; null when settled). */
export interface JoinLean {
  pushes: SidePush[][];
  joins: JoinRecord[];
  leaned: boolean;
  asPosed: string[];
  rounds: number;
  settled: boolean;
  kept: { round: number; mm: number } | null;
}

/** The most rounds the joins lean in turn before the lean is logged as unsettled. */
export const JOIN_ROUNDS_MAX = 16;

/** A push that moves less than this between rounds has settled, mm. */
export const JOIN_SETTLED_MM = 1e-6;

/** The push a corner takes to read the hulls' slope along it, mm. */
export const SLOPE_STEP_MM = 0.01;

/** The search's room a step: each push's first room, its most, the least before the search stops, mm; and the most
 * steps. */
export const SEARCH_STEP_MM = 2;

export const SEARCH_ROOM_MAX_MM = 8;

export const SEARCH_STEP_MIN_MM = 1e-3;

export const SEARCH_STEPS_MAX = 200;

/** The rounds a join's stage is run again with its feet held at the perimeter's top edge. */
export const FOOT_ROUNDS_MAX = 4;

/** How far a pushed foot may stand past, in plan, the perimeter's top edge it hangs under, mm: the print's tolerance.
 * A foot that stood further past it with no join push may stand where it stood, never further. */
export const FOOT_PAST_TOP_MM = BUILD_TOLERANCE_MM;

/** A search counts as going further than another by this much, mm: the search's pushes are kept over the one L's, and
 * a lifted search names the caps, only past it. */
export const LIFTED_GAIN_MM = 0.01;
