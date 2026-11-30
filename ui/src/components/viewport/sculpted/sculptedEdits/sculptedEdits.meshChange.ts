/**
 * sculptedEdits.meshChange.ts -- how far a mesh stands off another where a stage reads it, when no index of one means
 * anything in the other.
 *
 * A plate and a shell are a solid's own mesh as the kernel hands it out: one moved vertex reorders every vertex after
 * it, so two builds are never compared index for index. They are compared by place. A vertex of one is a vertex of
 * the other when its three coordinates are the same to the bit; a triangle of one is a triangle of the other when its
 * three vertices are, in the same turn (and, where the faces are named, under the same name). What is left on either
 * side is what changed (`meshDifference`), and it is exact: every other triangle of the two meshes is the same face.
 *
 * A stage does not read the whole mesh. It says which triangles it reads (`inReach`), and `movedWhereRead` answers for
 * those alone: 0 when no changed triangle is one of them; else every changed triangle it reads must be one triangle of
 * the kept mesh moved, each vertex by less than the tolerance, onto one triangle of the new mesh (the same triangle,
 * a little off), and the answer is the farthest such move; `Infinity` when any is not. A stage that reads, besides,
 * which edges run between certain vertices says which vertices (`edgeInReach`), and those edges must be the same
 * edges.
 *
 * Pure arithmetic on plain arrays: no kernel call. The kept mesh's index is made once and held with the mesh
 * (`meshPlaces`), plain data too.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

/** A mesh as the stages keep it: flat xyz and the triangles' vertex indices. */
export interface PlacedMesh {
  vertProperties: Float32Array;
  triVerts: Uint32Array;
}

/** A mesh's vertices and triangles by place (see the header). */
interface MeshPlaces {
  /** The positions' bits, three words a vertex. */
  bits: Uint32Array;
  /** Each vertex's first vertex at the same place. */
  first: Int32Array;
  /** The first vertices by the hash of their place: the head of each chain, and each one's next. */
  head: Map<number, number>;
  next: Int32Array;
  /** Each triangle (its three first vertices, the least leading, the turn kept) to its index. */
  tris: Map<number, number>;
  vertexCount: number;
  /** Each edge to the triangles on it (`edgesOf`); `null` until asked for. */
  edges: Map<number, number[]> | null;
}

const bitsOf = (v: Float32Array): Uint32Array => new Uint32Array(v.buffer, v.byteOffset, v.length);

const placeHash = (bits: Uint32Array, i: number): number =>
  (Math.imul(bits[3 * i], 73856093) ^ Math.imul(bits[3 * i + 1], 19349663) ^ Math.imul(bits[3 * i + 2], 83492791)) >>> 0;

/** A triangle's key from its three vertices of a mesh with `n`: the least first, the turn kept. Exact while `n` cubed
 * is under 2 to the 53 (`MAX_KEYED_VERTICES`). */
const triKey = (a: number, b: number, c: number, n: number): number =>
  (a <= b && a <= c ? (a * n + b) * n + c : b <= c ? (b * n + c) * n + a : (c * n + a) * n + b);

/** The most vertices a mesh may have for its triangles to be keyed as one number each. */
const MAX_KEYED_VERTICES = 200000;

const placesByMesh = new WeakMap<PlacedMesh, MeshPlaces | null>();

/** `mesh` by place, made once and held with the mesh; `null` for a mesh too large to key. */
function meshPlaces(mesh: PlacedMesh): MeshPlaces | null {
  const known = placesByMesh.get(mesh);
  if (known !== undefined) return known;
  const n = mesh.vertProperties.length / 3;
  let places: MeshPlaces | null = null;
  if (n <= MAX_KEYED_VERTICES) {
    const bits = bitsOf(mesh.vertProperties);
    const first = new Int32Array(n);
    const next = new Int32Array(n).fill(-1);
    const head = new Map<number, number>();
    for (let i = 0; i < n; i++) {
      const h = placeHash(bits, i);
      let j = head.get(h) ?? -1;
      while (j >= 0 && !(bits[3 * j] === bits[3 * i] && bits[3 * j + 1] === bits[3 * i + 1] && bits[3 * j + 2] === bits[3 * i + 2])) j = next[j];
      if (j >= 0) { first[i] = j; continue; }
      first[i] = i;
      next[i] = head.get(h) ?? -1;
      head.set(h, i);
    }
    // A triangle whose vertices stand where another's do is keyed once: the second reads as changed, the safe side.
    const tris = new Map<number, number>();
    const T = mesh.triVerts;
    for (let t = 0; t < T.length / 3; t++) {
      const key = triKey(first[T[3 * t]], first[T[3 * t + 1]], first[T[3 * t + 2]], n);
      if (!tris.has(key)) tris.set(key, t);
    }
    places = { bits, first, head, next, tris, vertexCount: n, edges: null };
  }
  placesByMesh.set(mesh, places);
  return places;
}

/** What changed from a kept mesh to a new one (see the header). */
export interface MeshDifference {
  kept: PlacedMesh;
  now: PlacedMesh;
  /** The kept mesh by place. */
  places: MeshPlaces;
  /** Each vertex of the new mesh as the kept mesh's first vertex at the same place, or -1. */
  keptVertex: Int32Array;
  /** Per triangle of the kept mesh: 1 when the new mesh has it. */
  inBoth: Uint8Array;
  /** The kept mesh's triangles the new one has not, and the new one's the kept has not. */
  gone: number[];
  added: number[];
  /** Per vertex of the kept mesh: 1 when the new mesh has a vertex at its place. */
  alive: Uint8Array;
  /** The faces' names, a triangle each, where the two meshes carry them. */
  keptKinds: readonly string[] | null;
  nowKinds: readonly string[] | null;
}

/**
 * The difference from `kept` to `now`; `null` when the kept mesh is too large to key (the two are then not compared).
 * `keptKinds` and `nowKinds`, where given, name each triangle's face: a triangle under another name counts as changed.
 */
export function meshDifference(
  kept: PlacedMesh,
  now: PlacedMesh,
  keptKinds: readonly string[] | null = null,
  nowKinds: readonly string[] | null = null,
): MeshDifference | null {
  const places = meshPlaces(kept);
  if (!places) return null;
  const { bits: kb, head, next, tris, vertexCount: n } = places;
  const nb = bitsOf(now.vertProperties);
  const count = now.vertProperties.length / 3;
  const keptVertex = new Int32Array(count);
  const alive = new Uint8Array(n);
  for (let i = 0; i < count; i++) {
    let j = head.get(placeHash(nb, i)) ?? -1;
    while (j >= 0 && !(kb[3 * j] === nb[3 * i] && kb[3 * j + 1] === nb[3 * i + 1] && kb[3 * j + 2] === nb[3 * i + 2])) j = next[j];
    keptVertex[i] = j;
    if (j >= 0) alive[j] = 1;
  }
  const keptTris = kept.triVerts.length / 3;
  const inBoth = new Uint8Array(keptTris);
  const added: number[] = [];
  const T = now.triVerts;
  for (let t = 0; t < T.length / 3; t++) {
    const a = keptVertex[T[3 * t]], b = keptVertex[T[3 * t + 1]], c = keptVertex[T[3 * t + 2]];
    const hit = a >= 0 && b >= 0 && c >= 0 ? tris.get(triKey(a, b, c, n)) : undefined;
    if (hit !== undefined && !inBoth[hit] && (!keptKinds || !nowKinds || keptKinds[hit] === nowKinds[t])) inBoth[hit] = 1;
    else added.push(t);
  }
  const gone: number[] = [];
  for (let t = 0; t < keptTris; t++) if (!inBoth[t]) gone.push(t);
  return { kept, now, places, keptVertex, inBoth, gone, added, alive, keptKinds, nowKinds };
}

/** Whether a stage reads the triangle of `v` (flat xyz) with the vertices `a`, `b`, `c`. */
export type TriangleInReach = (v: Float32Array, a: number, b: number, c: number) => boolean;

/** Whether a stage reads which edges run between the vertex `i` of `v` (flat xyz) and its like. */
export type VertexInReach = (v: Float32Array, i: number) => boolean;

/** The kept mesh's edges (its two first vertices, the lesser leading) to the triangles on each: made when first
 * asked for, and held with the mesh. */
function edgesOf(mesh: PlacedMesh, places: MeshPlaces): Map<number, number[]> {
  if (places.edges) return places.edges;
  const edges = new Map<number, number[]>();
  const T = mesh.triVerts, n = places.vertexCount;
  for (let t = 0; t < T.length / 3; t++) {
    for (let e = 0; e < 3; e++) {
      const a = places.first[T[3 * t + e]], b = places.first[T[3 * t + (e + 1) % 3]];
      const key = a < b ? a * n + b : b * n + a;
      const on = edges.get(key);
      if (on) on.push(t); else edges.set(key, [t]);
    }
  }
  places.edges = edges;
  return edges;
}

/**
 * How far the mesh moved where a stage reads it (see the header): 0, the farthest move of a vertex under
 * `toleranceMm`, or `Infinity`. `inReach` is asked of the kept mesh's changed triangles and of the new one's.
 *
 * `edgeInReach`, for a stage that also reads which edges run between certain vertices, whatever triangle carries
 * them: among the changed triangles, every edge of the new mesh between two such vertices must be an edge of the kept
 * mesh (each end the same vertex, or a little off), and every such edge of the kept mesh must still be there.
 */
export function movedWhereRead(diff: MeshDifference, inReach: TriangleInReach, toleranceMm: number, edgeInReach?: VertexInReach): number {
  if (diff.gone.length === 0 && diff.added.length === 0) return 0;
  const { kept, now, places, keptVertex, inBoth, alive } = diff;
  const KV = kept.vertProperties, KT = kept.triVerts, NV = now.vertProperties, NT = now.triVerts;
  const n = places.vertexCount;
  const first = places.first;
  // The kept mesh's vertices the new one has none at, of its changed triangles, in cells of the tolerance: made when
  // the first vertex is looked for.
  const cell = (x: number): number => Math.floor(x / toleranceMm) + 32768;
  const cellKey = (ix: number, iy: number, iz: number): number => (ix * 65536 + iy) * 65536 + iz;
  let cells: Map<number, number[]> | null = null;
  const goneVertices = (): Map<number, number[]> => {
    const made = new Map<number, number[]>();
    const placed = new Uint8Array(n);
    for (const t of diff.gone) {
      for (let e = 0; e < 3; e++) {
        const v = first[KT[3 * t + e]];
        if (alive[v] || placed[v]) continue;
        placed[v] = 1;
        const key = cellKey(cell(KV[3 * v]), cell(KV[3 * v + 1]), cell(KV[3 * v + 2]));
        const list = made.get(key);
        if (list) list.push(v); else made.set(key, [v]);
      }
    }
    return made;
  };
  // Each vertex of the new mesh onto one of the kept mesh's: the one at its place, or a gone one within the tolerance
  // that no other vertex of the new mesh has. Where several stand that near (a hairline seam's), the one is settled by
  // the first triangle or edge that needs it: the one that makes that triangle, or that edge, the kept mesh's.
  interface Partner { v: number; mm: number }
  const settled = new Map<number, Partner>();
  const settledOn = new Set<number>();
  const nearby = new Map<number, Partner[]>();
  const partnersOf = (i: number): Partner[] => {
    const one = settled.get(i);
    if (one) return [one];
    if (keptVertex[i] >= 0) return [{ v: keptVertex[i], mm: 0 }];
    let list = nearby.get(i);
    if (!list) {
      cells ??= goneVertices();
      list = [];
      const x = NV[3 * i], y = NV[3 * i + 1], z = NV[3 * i + 2];
      const cx = cell(x), cy = cell(y), cz = cell(z);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
        for (const v of cells.get(cellKey(cx + dx, cy + dy, cz + dz)) ?? []) {
          const mm = Math.hypot(KV[3 * v] - x, KV[3 * v + 1] - y, KV[3 * v + 2] - z);
          if (mm < toleranceMm) list.push({ v, mm });
        }
      }
      list.sort((p, q) => p.mm - q.mm);
      nearby.set(i, list);
    }
    return list.filter((p) => !settledOn.has(p.v));
  };
  const settle = (i: number, p: Partner): void => {
    if (settled.has(i) || keptVertex[i] >= 0) return;
    settled.set(i, p);
    settledOn.add(p.v);
  };
  // Every changed triangle of the new mesh the stage reads is one changed triangle of the kept mesh, a little off; and
  // every changed triangle of the kept mesh the stage reads was taken by one.
  const taken = new Set<number>();
  let moved = 0;
  for (const t of diff.added) {
    const i = NT[3 * t], j = NT[3 * t + 1], k = NT[3 * t + 2];
    if (!inReach(NV, i, j, k)) continue;
    let found = false;
    search: for (const a of partnersOf(i)) for (const b of partnersOf(j)) for (const c of partnersOf(k)) {
      if (a.v === b.v || b.v === c.v || c.v === a.v) continue;
      const hit = places.tris.get(triKey(a.v, b.v, c.v, n));
      if (hit === undefined || inBoth[hit] || taken.has(hit)) continue;
      if (diff.keptKinds && diff.nowKinds && diff.keptKinds[hit] !== diff.nowKinds[t]) continue;
      settle(i, a); settle(j, b); settle(k, c);
      taken.add(hit);
      moved = Math.max(moved, a.mm, b.mm, c.mm);
      found = true;
      break search;
    }
    if (!found) return Infinity;
  }
  for (const t of diff.gone) if (!taken.has(t) && inReach(KV, KT[3 * t], KT[3 * t + 1], KT[3 * t + 2])) return Infinity;
  if (!edgeInReach) return moved;
  // The edges between the vertices the stage reads: the new mesh's are the kept mesh's, and the kept mesh's that its
  // changed triangles carry are still there (on a triangle both meshes have, or one of the new mesh's).
  const keptEdges = edgesOf(kept, places);
  const edgeKey = (a: number, b: number): number => (a < b ? a * n + b : b * n + a);
  const still = new Set<number>();
  for (const t of diff.added) {
    for (let e = 0; e < 3; e++) {
      const i = NT[3 * t + e], j = NT[3 * t + (e + 1) % 3];
      if (!edgeInReach(NV, i) || !edgeInReach(NV, j)) continue;
      let found = false;
      search: for (const a of partnersOf(i)) for (const b of partnersOf(j)) {
        if (a.v === b.v || !keptEdges.has(edgeKey(a.v, b.v))) continue;
        settle(i, a); settle(j, b);
        still.add(edgeKey(a.v, b.v));
        moved = Math.max(moved, a.mm, b.mm);
        found = true;
        break search;
      }
      if (!found) return Infinity;
    }
  }
  for (const t of diff.gone) {
    for (let e = 0; e < 3; e++) {
      const i = KT[3 * t + e], j = KT[3 * t + (e + 1) % 3];
      if (!edgeInReach(KV, i) || !edgeInReach(KV, j)) continue;
      const key = edgeKey(first[i], first[j]);
      if (still.has(key)) continue;
      if (!(keptEdges.get(key) ?? []).some((on) => inBoth[on])) return Infinity;
    }
  }
  return moved;
}
