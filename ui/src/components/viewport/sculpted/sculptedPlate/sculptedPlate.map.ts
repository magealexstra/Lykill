/**
 * sculptedPlate.map.ts -- everything the plate decides before (or beside) geometry: the matrix's
 * columns and rows from the assignment (each finger key's `matrixCell`) and the "neither" sockets, the thumb
 * rule and its per-key map (`loft|web`, the rule's verdict alone), and the perimeter notch walk with its per-notch map
 * (`fill|keep`) and each fill's mode picked from its step and gap.
 *
 * Both rules decide every build from the current sockets; the notch walk lays the caller's map, which
 * holds only the user's toggles, over its verdict (the reference's `NOTCH_OVERRIDES`), and carries the rule's verdict and
 * the map used side by side.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';
import type { Vec3 } from 'manifold-3d';
import type { SocketCriticalPoints3D } from '../../shell/socketSolid';
import { DEFAULT_LINE_WIDTH_MM } from '../../shell/shellChecks';
import { dot, edgeKey, sub, v3 } from './sculptedPlate.soup';
import type {
  MatrixColumn,
  Notch,
  NotchMap,
  NotchKind,
  P2,
  NotchWalk,
  Plan,
  PlateSocket,
  SculptedPlateParams,
  ThumbCandidate,
  ThumbKeyMap,
  ThumbPair,
  ThumbPlan,
} from './sculptedPlate.types';
import { notchModeOf } from './sculptedPlate.types';
import { fingerOrderOf } from './sculptedPlate.matrixCells';
import { chainSides } from './sculptedPlate.zipper';
import type { NotchMode } from '@/types/keyboardTypes.sculptedEdits';

// =============================================================================
// The matrix: columns and rows
// =============================================================================

/**
 * The matrix from the assignment (never the matrix's `col` / `row`): every finger socket's
 * `matrixCell` (`sculptedPlate.matrixCells.ts`). Each hand's columns in the pose's order across the hand, the extended
 * pinky columns first and the extended pointer columns last (a half holding two hands: the left hand's, then the
 * right hand's from its pointer side, so the columns run along +x); within a column the rows from the top, the home
 * key row 0. `matrix` are indices into `sockets` (the non-thumb sockets); within-column pairs are consecutive rows,
 * joins column k to column k + 1. A socket in no column (and not a thumb, which `sockets` holds none of) is a NEITHER
 * socket (an encoder, a key added with no finger): a lone piece the web ties in (`neither`), or, above the keys, a
 * band Square the Top's bars take in (`placeTheBars`).
 */
export function matrixColumns(sockets: SocketCriticalPoints3D[]): { matrix: MatrixColumn[]; neither: number[] } {
  const cols = new Map<string, MatrixColumn>();
  const neither: number[] = [];
  const row = new Map<number, number>();
  sockets.forEach((s, i) => {
    const c = s.matrixCell;
    if (!c) { neither.push(i); return; }
    row.set(i, c.rowFromHome);
    const id = `${c.hand}:${c.column}`;
    if (!cols.has(id)) cols.set(id, { hand: c.hand, column: c.column, sockets: [] });
    cols.get(id)!.sockets.push(i);
  });
  const rowOf = (i: number) => row.get(i)!;
  const hands = (['left', 'right'] as const).filter((h) => [...cols.values()].some((c) => c.hand === h));
  const matrix = hands.flatMap((hand, h) => [...cols.values()]
    .filter((c) => c.hand === hand)
    .sort((a, b) => (h > 0 ? -1 : 1) * (fingerOrderOf(a.column) - fingerOrderOf(b.column))));
  for (const c of matrix) c.sockets.sort((a, b) => rowOf(a) - rowOf(b));
  return { matrix, neither };
}

// =============================================================================
// The thumb rule and the per-key map
// =============================================================================

/**
 * For every pair of thumb sockets and each socket axis, the closest facing face pair (each socket's own box; outward
 * normals with a negative dot, each face ahead of the other along the other's normal): gap = the
 * larger of the two face-centre distances along each face's own normal, lateral = the larger of the
 * two offsets along each face's in-face axis, angle = the deviation from opposed normals. A pair
 * passes under all three limits. Verdict per key: `loft` when in any passing pair, else `web`. Among the loft keys the row axis is the one whose
 * passing pairs have the smaller mean gap; each key takes the nearest passing row partner per side of
 * that axis, and a farther row pair on a taken side is left to the zip. A loft key in no
 * passing pair is never forced into a row: it is built as web, and the map used says so. Rows are walked
 * from their + end. The block is one path of zipped rows; a row that cannot join it is built as web the
 * same way: row links that close on themselves, the shorter of two rows zipped to one side of a row (ties: the
 * farther; the side the zipper itself removes, `chainSides`), a row not zipped to the block (the zipped group with
 * the most keys). Joined rows start at their closest ends, and are zipped along the stretch where their keys face each
 * other (`joinRuns`). The rule never throws: what it sets aside is a line in the
 * plan's `log`.
 * The thumb set is the sockets marked `isThumb`: on an assigned board, the assignment's `thumbs`, posed as
 * the well pose posed them. The rows are read from the poses, not from the assignment's
 * `thumbRows`: those are the order the keys were clicked in Assign and need not match between the hands (the
 * pinky4-handwired's left hand has two rows, its right one row of five), and a right half is built as the
 * left's mirror.
 */
export function thumbRule(
  socks: PlateSocket[],
  params: Pick<SculptedPlateParams, 'thumbGapMm' | 'thumbAngleDeg' | 'thumbLateralMm'>,
): ThumbPlan {
  // each face's centre on the socket's own box: the signs here, the half widths and depth the socket's
  const F = [
    { tag: 'side+x', c: [1, 0] as const, n: [1, 0, 0] as Vec3, inface: [0, 1, 0] as Vec3 },
    { tag: 'side-x', c: [-1, 0] as const, n: [-1, 0, 0] as Vec3, inface: [0, 1, 0] as Vec3 },
    { tag: 'side+y', c: [0, 1] as const, n: [0, 1, 0] as Vec3, inface: [1, 0, 0] as Vec3 },
    { tag: 'side-y', c: [0, -1] as const, n: [0, -1, 0] as Vec3, inface: [1, 0, 0] as Vec3 },
  ];
  const W = (s: PlateSocket, f: (typeof F)[number]) => ({
    c: v3(new THREE.Vector3(f.c[0] * s.tpl.halfX, f.c[1] * s.tpl.halfY, -s.tpl.depth / 2).applyMatrix4(s.worldMatrix)),
    n: v3(new THREE.Vector3(...f.n).transformDirection(s.worldMatrix)),
    i: v3(new THREE.Vector3(...f.inface).transformDirection(s.worldMatrix)),
  });
  const log: string[] = [];
  const cand = (a: number, b: number, axis: 'x' | 'y'): ThumbCandidate | null => {
    let best: ThumbCandidate | null = null;
    for (const fa of F) for (const fb of F) {
      if (!fa.tag.endsWith(axis) || !fb.tag.endsWith(axis)) continue;
      const A = W(socks[a], fa), B = W(socks[b], fb);
      const d = dot(A.n, B.n);
      if (d >= 0) continue;
      const dv = sub(B.c, A.c);
      const gapA = dot(dv, A.n), gapB = -dot(dv, B.n);
      if (gapA <= 0 || gapB <= 0) continue;
      const latA = Math.abs(dot(dv, A.i)), latB = Math.abs(dot(dv, B.i));
      const gap = Math.max(gapA, gapB), lateral = Math.max(latA, latB);
      const angleDeg = Math.acos(Math.min(1, -d)) * 180 / Math.PI;
      const why = [
        ...(gap < params.thumbGapMm ? [] : [`gap ${gap.toFixed(1)}`]),
        ...(angleDeg < params.thumbAngleDeg ? [] : [`angle ${angleDeg.toFixed(1)}`]),
        ...(lateral < params.thumbLateralMm ? [] : [`lateral ${lateral.toFixed(1)}`]),
      ];
      const c: ThumbCandidate = {
        faceA: fa.tag, faceB: fb.tag, gapA, gapB, gap, angleDeg, latA, latB,
        dist: Math.hypot(gap, lateral), pass: why.length === 0, why: why.join(', '),
      };
      if (!best || c.dist < best.dist) best = c;
    }
    return best;
  };
  const pairs: ThumbPair[] = [];
  for (let a = 0; a < socks.length; a++) for (let b = a + 1; b < socks.length; b++) {
    pairs.push({ a, b, x: cand(a, b, 'x'), y: cand(a, b, 'y'), role: 'none' });
  }
  const passes = (p: ThumbPair) => (p.x?.pass ? 'x' : p.y?.pass ? 'y' : null);
  const verdict: ThumbKeyMap = {};
  socks.forEach((s, i) => { verdict[s.keyId] = pairs.some((p) => (p.a === i || p.b === i) && passes(p)) ? 'loft' : 'web'; });
  const map: ThumbKeyMap = { ...verdict };
  const isLoft = (i: number) => map[socks[i].keyId] === 'loft';
  const cf = (c: ThumbCandidate | null) => (c
    ? `${c.faceA}/${c.faceB} gap ${c.gapA.toFixed(2)}/${c.gapB.toFixed(2)} angle ${c.angleDeg.toFixed(1)} lateral ${c.latA.toFixed(2)}/${c.latB.toFixed(2)}${c.pass ? ' PASS' : ` (${c.why})`}`
    : 'no facing faces');
  const fmtMap = (m: ThumbKeyMap) => Object.entries(m).map(([k, v]) => `${k} ${v}`).join(', ');
  log.push(`thumb rule over ${socks.map((s) => s.keyId).join(', ')}: a pair passes at gap < ${params.thumbGapMm}, angle < ${params.thumbAngleDeg}, lateral < ${params.thumbLateralMm}; ${pairs.length} pairs`);
  for (const p of pairs) log.push(`  ${socks[p.a].keyId} - ${socks[p.b].keyId}: x ${cf(p.x)}; y ${cf(p.y)}`);
  log.push(`thumb key map: rule verdict ${fmtMap(verdict)}`);

  // the row axis among the loft keys: the axis whose passing pairs have the smaller mean gap (ties to x)
  const among = pairs.filter((p) => isLoft(p.a) && isLoft(p.b));
  const meanGap = (ax: 'x' | 'y') => {
    const q = among.filter((p) => p[ax]?.pass);
    return q.length ? q.reduce((s, p) => s + p[ax]!.gap, 0) / q.length : Infinity;
  };
  const chainAxis: 'x' | 'y' = meanGap('x') <= meanGap('y') ? 'x' : 'y';
  const joinAxis: 'x' | 'y' = chainAxis === 'x' ? 'y' : 'x';
  for (const p of among) {
    if (p[chainAxis]?.pass) p.role = 'row';
    else if (p[joinAxis]?.pass) p.role = 'zip';
  }

  // The row partners: per key and chain side, the nearest passing row pair; a farther one on a taken side is left
  // to the zip (a zip when its join-axis faces pass, else no link).
  const side = (tag: string): '+' | '-' => (tag[4] === '+' ? '+' : '-');
  const partner = socks.map(() => ({ '+': -1, '-': -1 }));
  const rows = among.filter((p) => p.role === 'row').sort((u, v) => u[chainAxis]!.dist - v[chainAxis]!.dist);
  for (const p of rows) {
    const c = p[chainAxis]!;
    const sa = side(c.faceA), sb = side(c.faceB);
    const held = partner[p.a][sa] >= 0 ? { k: p.a, s: sa } : partner[p.b][sb] >= 0 ? { k: p.b, s: sb } : null;
    if (held) {
      p.role = p[joinAxis]?.pass ? 'zip' : 'none';
      log.push(`thumb row ${socks[p.a].keyId}-${socks[p.b].keyId}: ${socks[held.k].keyId}'s ${held.s}${chainAxis} side holds the nearer ${socks[partner[held.k][held.s]].keyId}; ${p.role === 'zip' ? 'left to the zip' : `no link (${joinAxis} ${cf(p[joinAxis])})`}`);
      continue;
    }
    partner[p.a][sa] = p.b;
    partner[p.b][sb] = p.a;
  }
  // A loft key in no passing pair among the loft keys is never forced into a row. A pair whose join-axis faces pass
  // is already a zip above, so such a key has no zip candidate either: it is built as web.
  for (let k = 0; k < socks.length; k++) {
    if (!isLoft(k) || among.some((p) => p.role !== 'none' && (p.a === k || p.b === k))) continue;
    const near = (ax: 'x' | 'y') => {
      const p = among.filter((q) => (q.a === k || q.b === k) && q[ax]).sort((u, v) => u[ax]!.dist - v[ax]!.dist).at(0);
      return p ? `${socks[p.a === k ? p.b : p.a].keyId} ${cf(p[ax])}` : 'none';
    };
    log.push(`thumb key ${socks[k].keyId}: loft, but in no passing pair among the loft keys (nearest ${chainAxis}: ${near(chainAxis)}; nearest ${joinAxis}: ${near(joinAxis)}); built as web`);
    map[socks[k].keyId] = 'web';
  }
  log.push(`thumb rows along ${chainAxis} (mean gap x ${meanGap('x').toFixed(2)} mm, y ${meanGap('y').toFixed(2)} mm), zipper along ${joinAxis}: ${among.filter((p) => p.role !== 'none').map((p) => `${socks[p.a].keyId}-${socks[p.b].keyId} ${p.role}`).join(', ') || 'no pairs'}`);

  // The rows: each run of row links among the loft keys, walked from its + end. A run that closes on itself is no
  // row: its keys are built as web, as a key with no pair is (the rule never throws).
  const ids = (ks: number[]) => ks.map((i) => socks[i].keyId).join(' ');
  const toWeb = (ks: number[], why: string) => {
    log.push(`thumb row [${ids(ks)}]: ${why}; built as web`);
    for (const i of ks) map[socks[i].keyId] = 'web';
  };
  const linked = (s: number): number[] => {
    const seen = new Set<number>([s]);
    const todo = [s];
    while (todo.length) {
      const i = todo.pop()!;
      for (const j of [partner[i]['+'], partner[i]['-']]) if (j >= 0 && !seen.has(j)) { seen.add(j); todo.push(j); }
    }
    return [...seen];
  };
  const chainOf = new Map<number, number>();
  const runs: number[][] = [];
  const placed = new Set<number>();
  for (let s = 0; s < socks.length; s++) {
    if (!isLoft(s) || placed.has(s)) continue;
    const ks = linked(s);
    ks.forEach((i) => placed.add(i));
    const ends = ks.filter((i) => partner[i]['+'] < 0 || partner[i]['-'] < 0);
    if (!ends.length) {
      toWeb(ks, 'its row links close on themselves (a cycle, not a row)');
      continue;
    }
    const ch = [ends.find((i) => partner[i]['+'] < 0) ?? ends[0]];
    for (;;) {
      const cur = ch[ch.length - 1];
      const nx = [partner[cur]['-'], partner[cur]['+']].find((j) => j >= 0 && !ch.includes(j));
      if (nx === undefined) break;
      ch.push(nx);
    }
    ch.forEach((i) => chainOf.set(i, runs.length));
    runs.push(ch);
  }

  // The zip links between rows; a zip pair with a key off every row (inside one row, or built as web) is no link.
  const joinSet = new Map<string, [number, number]>();
  for (const p of among) {
    if (p.role !== 'zip') continue;
    const ca = chainOf.get(p.a), cb = chainOf.get(p.b);
    if (ca === undefined || cb === undefined || ca === cb) {
      p.role = 'none';
      log.push(`thumb zipper pair ${socks[p.a].keyId}-${socks[p.b].keyId}: ${ca === undefined || cb === undefined ? 'a key is built as web' : 'inside one row'}, no link`);
      continue;
    }
    joinSet.set(edgeKey(ca, cb), [Math.min(ca, cb), Math.max(ca, cb)]);
  }
  const dropped = new Set<number>();
  // Rows in the order their zippers were met, then the rows with none: a path is walked from the first end met.
  const adjacency = () => {
    const adj = new Map<number, number[]>();
    for (const [, [x, y]] of joinSet) {
      if (dropped.has(x) || dropped.has(y)) continue;
      adj.set(x, [...(adj.get(x) ?? []), y]);
      adj.set(y, [...(adj.get(y) ?? []), x]);
    }
    runs.forEach((_, c) => { if (!dropped.has(c) && !adj.has(c)) adj.set(c, []); });
    return adj;
  };
  const groupsOf = (adj: Map<number, number[]>) => {
    const groups: number[][] = [];
    const grouped = new Set<number>();
    for (const c of adj.keys()) {
      if (grouped.has(c)) continue;
      const g = [c];
      grouped.add(c);
      for (let q = 0; q < g.length; q++) for (const n of adj.get(g[q])!) if (!grouped.has(n)) { grouped.add(n); g.push(n); }
      groups.push(g);
    }
    return groups;
  };
  const dist = (i: number, j: number) => socks[i].worldPosition.distanceTo(socks[j].worldPosition);
  const apart = (x: number, y: number) => Math.min(...runs[x].flatMap((i) => runs[y].map((j) => dist(i, j))));
  // A group's path of zippers from an end (a ring of rows is walked round once, its closing zipper left out), and each
  // row as the zipper gets it: the first zipper's two rows, then each next row, started at their closest ends.
  const pathOf = (g: number[], adj: Map<number, number[]>) => {
    const met = [...adj.keys()].filter((c) => g.includes(c));
    let cur = met.find((c) => adj.get(c)!.length === 1) ?? met[0];
    const order = [cur];
    const joins: [number, number][] = [];
    for (;;) {
      const nx = adj.get(cur)!.find((c) => !order.includes(c));
      if (nx === undefined) break;
      joins.push([cur, nx]);
      order.push(nx);
      cur = nx;
    }
    const rows = new Map(met.map((c) => [c, [...runs[c]]]));
    const startMm = joins.map(([x, y], k) => {
      const A = rows.get(x)!, B = rows.get(y)!;
      const opts = (k === 0 ? [false, true] : [false])
        .flatMap((ra) => [false, true].map((rb) => ({ ra, rb, d: dist(ra ? A[A.length - 1] : A[0], rb ? B[B.length - 1] : B[0]) })))
        .sort((p, q) => p.d - q.d);
      if (opts[0].ra) A.reverse();
      if (opts[0].rb) B.reverse();
      return opts[0].d;
    });
    return { g, joins, rows, startMm };
  };
  // A row side takes one zipper. Where two rows zip to one side of a row, the shorter is built as web (ties: the
  // farther), one at a time, until no side holds two. The side is the one the zipper removes (`chainSides`), read on
  // the rows as the zipper gets them, so the map and the zipper read one side. A row has two sides on the join axis, so
  // no row is left zipped to more than two rows.
  let adj = adjacency();
  let paths = groupsOf(adj).map((g) => pathOf(g, adj));
  for (;;) {
    const rowAs = new Map(paths.flatMap((p) => [...p.rows]));
    const sideOf = (c: number, n: number) => (chainSides(socks, rowAs.get(c)!, rowAs.get(n)!, joinAxis).sA > 0 ? '+' : '-');
    const clash = [...adj].flatMap(([c, ns]) => (['+', '-'] as const)
      .map((s) => ({ c, s, on: ns.filter((n) => sideOf(c, n) === s) }))
      .filter((q) => q.on.length > 1)).at(0);
    if (!clash) break;
    const [web, ...kept] = [...clash.on].sort((u, v) => runs[u].length - runs[v].length || apart(clash.c, v) - apart(clash.c, u));
    dropped.add(web);
    toWeb(runs[web], `zips to the ${clash.s}${joinAxis} side of row [${ids(runs[clash.c])}] as ${kept.map((k) => `[${ids(runs[k])}]`).join(' ')} does; a row side takes one zipper, the shorter row (ties: the farther)`);
    adj = adjacency();
    paths = groupsOf(adj).map((g) => pathOf(g, adj));
  }
  // The block: the zipped group of rows with the most keys (ties to the first). A row not zipped to it is built as web.
  const keysIn = (g: number[]) => g.reduce((s, c) => s + runs[c].length, 0);
  const block = paths.reduce<(typeof paths)[number] | null>((best, p) => (!best || keysIn(p.g) > keysIn(best.g) ? p : best), null);
  for (const p of paths) {
    if (p === block) continue;
    for (const c of p.g) { dropped.add(c); toWeb(runs[c], 'not zipped to the block'); }
  }
  const chains: number[][] = [];
  const index = new Map<number, number>();
  if (block) runs.forEach((_, c) => { if (!dropped.has(c)) { index.set(c, chains.length); chains.push(block.rows.get(c)!); } });
  const joins: [number, number][] = (block?.joins ?? []).map(([x, y]): [number, number] => [index.get(x)!, index.get(y)!]);
  const startMm = block?.startMm ?? [];
  // Each zipper joins its rows where their keys face each other: a row's stretch runs from its first to its last key in
  // a passing join-axis pair with a key of the other row. A key of a longer row past that stretch faces nothing across
  // the join, so its side stays the block's outer side; zipped whole, the shorter row's end would fan across it.
  const facing = (i: number, j: number) => pairs.some((p) => ((p.a === i && p.b === j) || (p.a === j && p.b === i)) && p[joinAxis]?.pass === true);
  const stretchOf = (row: number[], other: number[]): number[] => {
    const at = row.flatMap((i, k) => (other.some((j) => facing(i, j)) ? [k] : []));
    return row.slice(at[0], at[at.length - 1] + 1);
  };
  const joinRuns = joins.map(([ca, cb]): [number[], number[]] => [stretchOf(chains[ca], chains[cb]), stretchOf(chains[cb], chains[ca])]);
  joins.forEach(([ca, cb], k) => {
    const [ra, rb] = joinRuns[k];
    const along = ra.length < chains[ca].length || rb.length < chains[cb].length ? `; joined along [${ids(ra)}] and [${ids(rb)}], where their keys face each other` : '';
    log.push(`thumb zipper ${k}: rows [${ids(chains[ca])}] and [${ids(chains[cb])}] start at their closest ends (${startMm[k].toFixed(1)} mm)${along}`);
  });
  const loftKeys = socks.map((_, i) => i).filter(isLoft);
  const webKeys = socks.map((_, i) => i).filter((i) => !isLoft(i));
  log.push(`thumb key map used: ${fmtMap(map)}; web keys ${webKeys.map((i) => socks[i].keyId).join(', ') || 'none'}`);
  log.push(`thumb rows: ${chains.map((c) => `[${ids(c)}]`).join(' ')}; ${joins.length} zipper(s) along ${joinAxis}`);
  return { map, loftKeys, webKeys, chainAxis, joinAxis, chains, joins, joinRuns, log };
}

// =============================================================================
// The perimeter notch walk and the per-notch map
// =============================================================================

/** A fill's skin across its step must be at least this, mm: the thin-wall check's fail tier, two line widths. */
const FILL_SKIN_MIN_MM = 2 * DEFAULT_LINE_WIDTH_MM;

/** Each fill mode's next step down, in the order the pick tries them; `keep` below the last. */
const NEXT_FILL_MODE: Partial<Record<NotchMode, NotchMode>> = { fill: 'fill-equal', 'fill-equal': 'fill-to-next-corner' };

/** A run's loop positions and lengths, as `Notch` holds them, which the pick reads. */
type FillRun = Pick<Notch, 'a' | 'first' | 'last' | 'b' | 'lenA' | 'lenB' | 'spanMm' | 'reachA' | 'reachB'>;

/** A fill mode's skin across its step and the numbers it is read from, mm. */
interface FillSkin { mode: NotchMode; skinMm: number; gapMm: number; stepMm: number; depthMm: number }

/**
 * The plan's boundary loop, CCW in plan: a corner is reflex when it turns right beyond 5 degrees,
 * convex when left, straight between. Two triggers make a notch, each seeded `keep` or a fill mode
 * (with the arm policy its rule names); `persisted` holds the user's verdicts, by notch name, which override the rule's:
 * - a notch: two consecutive reflex corners R1, R2 with no convex corner between, bounded by face A
 *   (the loop edge into R1) and face B (out of R2); span |R1 R2| under `notchPitchMm`, each face
 *   under it, the shorter at least `notchMinArmMm`, the arms meeting within `notchAngleDeg`;
 * - one fill rule for the whole loop: a notch or bay on any socket is
 *   filled only when its two end faces oppose each other within `notchAngleDeg` (the thumb cluster has no rule of
 *   its own); else it is kept and the walls follow the faces;
 * - the web test: a pair whose sockets the plate already joins by web (matrix neighbours a column
 *   apart or less, or two thumb keys) is kept, air between the faces makes a notch; and a pair whose faces do not
 *   overlap in height (the higher's bottom over the lower's top, a thin band) is kept, never filled across;
 * - a bay, only with `bayFillDepthMm` above 0: a run of the loop between two vertices of
 *   its convex hull in plan, at least a pitch deep (shallower is the notch rule's) and no deeper
 *   than `bayFillDepthMm` from the chord. A notch inside a filled
 *   bay is left to the bay.
 * A fill the rule makes takes its mode from the pick (`pickFill`): the fullest mode whose skin across the step holds
 * two line widths, else `keep`.
 */
export function perimeterNotches(
  plan: Plan,
  sockets: PlateSocket[],
  params: Pick<SculptedPlateParams, 'notchPitchMm' | 'notchAngleDeg' | 'notchMinArmMm' | 'notchArmPolicy' | 'bayFillDepthMm' | 'capSnapMm'>,
  persisted: NotchMap,
  /** Each matrix socket's column, its place in the matrix's column order (`matrixColumns`), by key id: the web test. */
  columnOf: ReadonlyMap<string, number>,
): NotchWalk {
  const L = plan.loop;
  const n = L.length;
  const w = (k: number) => ((k % n) + n) % n;
  const P = (k: number) => plan.pts[L[w(k)]];
  const T3 = (k: number) => plan.top[L[w(k)]];
  const B3 = (k: number) => plan.bot[L[w(k)]];
  const socketOf = (id: string) => sockets.find((s) => s.keyId === id);
  const turn = (k: number) => {
    const a = P(k - 1), b = P(k), c = P(k + 1);
    const e1 = [b[0] - a[0], b[1] - a[1]], e2 = [c[0] - b[0], c[1] - b[1]];
    return Math.atan2(e1[0] * e2[1] - e1[1] * e2[0], e1[0] * e2[0] + e1[1] * e2[1]) * 180 / Math.PI;
  };
  const kind = Array.from({ length: n }, (_, k) => {
    const t = turn(k);
    return t < -5 ? 'reflex' : t > 5 ? 'convex' : 'straight';
  });
  const keyAt = (k: number) => nearestKeyId(T3(k), sockets);
  const d2 = (i: number, j: number) => Math.hypot(P(j)[0] - P(i)[0], P(j)[1] - P(i)[1]);
  const reach = (k: number, step: 1 | -1) => {
    let r = k;
    for (let guard = 0; guard < n && kind[w(r)] === 'straight'; guard++) r += step;
    return r;
  };
  const armsAngle = (a: number, first: number, last: number, b: number) => {
    const vA = [P(a)[0] - P(first)[0], P(a)[1] - P(first)[1]], vB = [P(b)[0] - P(last)[0], P(b)[1] - P(last)[1]];
    return Math.acos(Math.max(-1, Math.min(1, (vA[0] * vB[0] + vA[1] * vB[1]) / ((Math.hypot(vA[0], vA[1]) * Math.hypot(vB[0], vB[1])) || 1)))) * 180 / Math.PI;
  };
  const log: string[] = [];
  const notches: Notch[] = [];
  const reflexIdx = kind.map((x, k) => (x === 'reflex' ? k : -1)).filter((k) => k >= 0);
  log.push(`perimeter walk: ${n} vertices, ${reflexIdx.length} reflex corners: ${reflexIdx.map((k) => `${keyAt(k)} at (${P(k)[0].toFixed(1)}, ${P(k)[1].toFixed(1)}) turning ${turn(k).toFixed(1)} deg`).join('; ')}`);
  const [angMin, angMax] = params.notchAngleDeg;
  const add = (kindOf: NotchKind, name: string, run: [number, number, number, number], why: string[], fillMode: NotchMode, note = '') => {
    const [a, first, last, b] = run;
    const lenA = d2(a, first), lenB = d2(last, b), spanMm = d2(first, last), angleDeg = armsAngle(a, first, last, b);
    // One fill rule for the whole loop: a notch or a hull pocket, on
    // any socket, is filled only when its two end faces oppose each other within the notch rule's angle window.
    if (angleDeg < angMin || angleDeg > angMax) why.push(`arms meet at ${angleDeg.toFixed(0)} deg`);
    // The web test: a pair of faces is a notch only when AIR lies between them. Two sockets the
    // plate already joins by web (matrix neighbours a column apart or less: the zipper or the loft; two thumb keys:
    // the block) are kept whatever their angle: the pair's corner is a reflex corner the walls follow.
    const sA = socketOf(keyAt(a)), sB = socketOf(keyAt(b));
    if (sA && sB && sA !== sB) {
      const cA = columnOf.get(sA.keyId), cB = columnOf.get(sB.keyId);
      const joined = (sA.isThumb && sB.isThumb) || (cA !== undefined && cB !== undefined && Math.abs(cA - cB) <= 1);
      if (joined) why.push(`${sA.keyId} and ${sB.keyId} are joined by web`);
    }
    // Faces that do not overlap in height are kept open: where along the
    // run the higher socket's bottom sits above the lower's top, a fill across is a fin on a thin band.
    for (let k = first; k < last; k++) {
      if (keyAt(k) === keyAt(k + 1)) continue;
      const [lo, hi] = T3(k)[2] <= T3(k + 1)[2] ? [k, k + 1] : [k + 1, k];
      const gapMm = B3(hi)[2] - T3(lo)[2];
      if (gapMm > 0) { why.push(`${keyAt(hi)}'s bottom ${gapMm.toFixed(2)} mm over ${keyAt(lo)}'s top`); break; }
    }
    const reachA = reach(a, -1), reachB = reach(b, 1);
    const picked = why.length ? null : pickFill(fillMode, { a, first, last, b, lenA, lenB, spanMm, reachA, reachB });
    if (picked && picked.mode !== fillMode) why.push(picked.why);
    const rule: NotchMode = picked ? picked.mode : why.length ? 'keep' : fillMode;
    const verdict = persisted[name] ?? rule;
    notches.push({ name, kind: kindOf, a, first, last, b, lenA, lenB, spanMm, reachA, reachB, rule, verdict, why: why.join(', ') });
    log.push(`  ${kindOf} ${name}: span ${spanMm.toFixed(1)} mm, face A ${keyAt(a)} -> R1 ${lenA.toFixed(1)} mm, face B R2 -> ${keyAt(b)} ${lenB.toFixed(1)} mm, arms meet at ${angleDeg.toFixed(0)} deg${note}: rule ${rule}${why.length ? ` (${why.join(', ')})` : ''}${persisted[name] ? `, persisted ${persisted[name]}` : ''} -> ${verdict}`);
    if (picked) log.push(`  ${kindOf} ${name}: the fill's skin across its step, by mode: ${picked.skins.map((s) => `${s.mode} ${s.skinMm.toFixed(2)} mm (gap ${s.gapMm.toFixed(2)}, step ${s.stepMm.toFixed(2)}, depth ${s.depthMm.toFixed(2)})`).join(', ')}; picked ${picked.mode}`);
  };
  /** A loop point of the top `t` of the way from loop position `from` toward `to` (both on one face). */
  const along = (from: number, to: number, t: number): Vec3 => {
    const p = T3(from), q = T3(to);
    return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
  };
  /** A fill's two outer verticals under each arm policy, as `fillNotches` lays them: `full-face` the run's far ends,
   * `to-next-corner` the corners beyond them, `equal` each arm cut at the shorter face's length (or the span) from its
   * reflex corner, unless the cut is within the cap snap of the far end. Each end with its loop position (the socket
   * whose depth it stands on). */
  const endsOf = (mode: NotchMode, r: FillRun): { top: Vec3; at: number }[] => {
    if (mode === 'fill-to-next-corner') return [{ top: T3(r.reachA), at: r.reachA }, { top: T3(r.reachB), at: r.reachB }];
    if (mode !== 'fill-equal') return [{ top: T3(r.a), at: r.a }, { top: T3(r.b), at: r.b }];
    const arm = Math.min(r.lenA, r.lenB, r.spanMm > 0 ? r.spanMm : Infinity);
    const cut = (corner: number, far: number, len: number) => ({ top: len - arm <= params.capSnapMm ? T3(far) : along(corner, far, arm / len), at: far });
    return [cut(r.first, r.a, r.lenA), cut(r.last, r.b, r.lenB)];
  };
  /**
   * The fill's mode, picked before the fill is built: the fill is one wall quad between two sockets at a step, and its
   * skin is the band's depth seen across that step, the lean rule's trigonometry (`depth x gap / hypot(gap, step)`,
   * `sculptedPlate.lean.ts`): the gap the two outer verticals' distance in plan, the step their tops' height apart, the
   * depth the shallower of the two sockets'. Of the fill modes from `start` down (`fill`, `fill-equal`,
   * `fill-to-next-corner`), the first whose skin is at least the thin-wall check's fail tier (two line widths);
   * `keep` when none is.
   */
  const pickFill = (start: NotchMode, r: FillRun): { mode: NotchMode; skins: FillSkin[]; why: string } => {
    const skins: FillSkin[] = [];
    for (let mode: NotchMode | undefined = start; mode; mode = NEXT_FILL_MODE[mode]) {
      const [ea, eb] = endsOf(mode, r);
      const gapMm = Math.hypot(eb.top[0] - ea.top[0], eb.top[1] - ea.top[1]), stepMm = Math.abs(eb.top[2] - ea.top[2]);
      const depthMm = Math.min(...[ea.at, eb.at].map((k) => socketOf(keyAt(k))?.tpl.depth ?? Infinity));
      const skinMm = (depthMm * gapMm) / (Math.hypot(gapMm, stepMm) || 1);
      skins.push({ mode, skinMm, gapMm, stepMm, depthMm });
      if (skinMm >= FILL_SKIN_MIN_MM) return { mode, skins, why: `${start}'s skin ${skins[0].skinMm.toFixed(2)} mm, under ${FILL_SKIN_MIN_MM.toFixed(2)} across its step` };
    }
    return { mode: 'keep', skins, why: `every fill's skin under ${FILL_SKIN_MIN_MM.toFixed(2)} mm across its step` };
  };

  // ---- two reflex corners
  for (let i = 0; i < reflexIdx.length; i++) {
    const first = reflexIdx[i];
    const last = reflexIdx[(i + 1) % reflexIdx.length] + (i + 1 < reflexIdx.length ? 0 : n);
    if (last === first) continue;
    let convexBetween = false;
    for (let k = first + 1; k < last; k++) if (kind[w(k)] === 'convex') convexBetween = true;
    if (convexBetween) continue;
    const a = first - 1, b = last + 1;
    const lenA = d2(a, first), lenB = d2(last, b), spanMm = d2(first, last);
    const why: string[] = [];
    if (spanMm >= params.notchPitchMm) why.push(`span ${spanMm.toFixed(1)} not under a pitch`);
    if (lenA >= params.notchPitchMm || lenB >= params.notchPitchMm) why.push(`a face ${Math.max(lenA, lenB).toFixed(1)} mm, not under a pitch`);
    if (Math.min(lenA, lenB) < params.notchMinArmMm) why.push(`the shorter face ${Math.min(lenA, lenB).toFixed(1)} mm, under ${params.notchMinArmMm}`);
    // Seeded with the arm policy's fill mode; any reason above keeps it.
    const name = `${keyAt(first)}/${keyAt(last)}`;
    add('notch', name, [a, first, last, b], why, notchModeOf(params.notchArmPolicy));
  }

  // ---- bays: pockets of the loop's convex hull, no deeper than the limit
  if (params.bayFillDepthMm > 0) {
    const hull = convexHullIndices(Array.from({ length: n }, (_, k) => P(k)));
    for (let h = 0; h < hull.length; h++) {
      const i = hull[h];
      const j = hull[(h + 1) % hull.length] + (h + 1 < hull.length ? 0 : n);
      if (j - i < 2) continue;
      const ci = P(i), cj = P(j);
      const lc = Math.hypot(cj[0] - ci[0], cj[1] - ci[1]) || 1;
      let depth = 0;
      for (let k = i + 1; k < j; k++) depth = Math.max(depth, Math.abs(((cj[0] - ci[0]) * (P(k)[1] - ci[1]) - (cj[1] - ci[1]) * (P(k)[0] - ci[0])) / lc));
      if (depth < params.notchPitchMm) continue; // under a pitch deep is the notch rule's
      const why = depth > params.bayFillDepthMm ? [`${depth.toFixed(1)} mm deep, over ${params.bayFillDepthMm}`] : [];
      const name = `bay ${keyAt(i)}/${keyAt(j)}`;
      add('bay', name, [i, i + 1, j - 1, j], why, 'fill', `, ${depth.toFixed(1)} mm deep`);
      if (notches[notches.length - 1].verdict === 'keep') continue;
      for (const x of notches) {
        if (x.kind === 'bay' || x.verdict === 'keep') continue;
        const inside = [x.a, x.b].every((q) => ((q - i) % n + n) % n <= j - i);
        if (inside) { x.verdict = 'keep'; x.why = [x.why, `inside ${name}`].filter(Boolean).join(', '); }
      }
    }
  }
  const verdictMap: NotchMap = {};
  for (const x of notches) verdictMap[x.name] = x.rule;
  return { notches, verdictMap, log };
}

/** The indices of the convex hull of `pts` in plan, in increasing index order. */
function convexHullIndices(pts: P2[]): number[] {
  const idx = pts.map((_, i) => i).sort((a, b) => pts[a][0] - pts[b][0] || pts[a][1] - pts[b][1]);
  const cr = (o: number, a: number, b: number) => (pts[a][0] - pts[o][0]) * (pts[b][1] - pts[o][1]) - (pts[a][1] - pts[o][1]) * (pts[b][0] - pts[o][0]);
  const chain = (order: number[]) => {
    const h: number[] = [];
    for (const i of order) {
      while (h.length >= 2 && cr(h[h.length - 2], h[h.length - 1], i) <= 0) h.pop();
      h.push(i);
    }
    return h.slice(0, -1);
  };
  return [...chain(idx), ...chain([...idx].reverse())].sort((a, b) => a - b);
}

/** The key id of the socket whose world position is nearest `p`. */
function nearestKeyId(p: Vec3, sockets: SocketCriticalPoints3D[]): string {
  let b = 0, bd = Infinity;
  sockets.forEach((s, i) => {
    const d = Math.hypot(p[0] - s.worldPosition.x, p[1] - s.worldPosition.y, p[2] - s.worldPosition.z);
    if (d < bd) { bd = d; b = i; }
  });
  return sockets[b].keyId;
}
